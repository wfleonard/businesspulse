import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { aeoRun, business, businessPanel, monitorSchedule, pulseReport, runAnalysis, visibilityScore } from '@/lib/db/schema'
import { sendEmail } from '@/lib/email/provider'
import { PULSE_ENGINES } from './config'
import { appUrl } from './emails'
import {
  baselineQueries,
  decideDue,
  estimateMonitorRunUsd,
  MONITOR_PLANS,
  nextSlotAfter,
  validSpec,
  type MonitorCadence,
  type MonitorPlan,
  type ScheduleSpec,
} from './monitor-schedule'
import { newPublicId } from './tokens'
import { SCORE_VERSION } from './visibility'

/**
 * Monitoring runs (docs/bp2/bp2-build-plan.md, M1): the scheduler, the
 * per-business monthly spend ceiling, and the admin's schedule settings.
 * The Pulse worker claims `monitor` runs and asks them like Pulse runs.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Schedule = typeof monitorSchedule.$inferSelect

function specOf(s: Pick<Schedule, 'cadence' | 'timezone' | 'weekday' | 'monthDay' | 'localTime'>): ScheduleSpec {
  return { cadence: s.cadence, timezone: s.timezone, weekday: s.weekday, monthDay: s.monthDay, localTime: s.localTime }
}

/** Monitor-run AI spend for a business since the start of this calendar month (UTC). */
export async function monitorSpentThisMonthUsd(businessId: string, executor: Pick<Tx, 'execute'> = db): Promise<number> {
  const result = await executor.execute(sql`
    select (coalesce(sum(r.cost_usd), 0) + coalesce(sum(a.cost_usd), 0))::float8 as spent
    from aeo_run r
    left join run_analysis a on a.run_id = r.id
    where r.business_id = ${businessId} and r.tier = 'monitor' and r.created_at >= date_trunc('month', now())
  `)
  return Number((result.rows[0] as { spent?: number } | undefined)?.spent ?? 0)
}

/** True once a business's monitor spend has reached its schedule's ceiling. Checked again when a run is claimed. */
export async function monitorOverCeiling(businessId: string): Promise<{ over: boolean; spent: number; cap: number }> {
  const [schedule] = await db
    .select({ cap: monitorSchedule.monthlyCapUsd })
    .from(monitorSchedule)
    .where(eq(monitorSchedule.businessId, businessId))
    .limit(1)
  const cap = Number(schedule?.cap ?? 0)
  const spent = await monitorSpentThisMonthUsd(businessId)
  return { over: !schedule || spent >= cap, spent, cap }
}

export type QueueOutcome =
  | { queued: true; runId: string; publicId: string }
  | { queued: false; reason: string; capped?: boolean }

/**
 * Queue one monitor run for a schedule's slot. Skipped, with a reason, when
 * there are no baseline questions, a monitor run is still in progress, or the
 * run would go over the monthly ceiling. A second call for the same slot does
 * nothing: aeo_run's unique (schedule_id, slot_at) refuses it.
 */
async function queueForSlot(tx: Tx, schedule: Schedule, slotAt: Date): Promise<QueueOutcome> {
  const [owner] = await tx.select().from(business).where(eq(business.id, schedule.businessId)).limit(1)
  if (!owner) return { queued: false, reason: 'the business no longer exists' }

  const [panel] = await tx
    .select({ id: businessPanel.id, questions: businessPanel.questions })
    .from(businessPanel)
    .where(and(eq(businessPanel.businessId, owner.id), eq(businessPanel.status, 'approved')))
    .limit(1)
  if (!panel) return { queued: false, reason: 'no approved questions' }
  const queries = baselineQueries(panel.questions)
  if (queries.length === 0) return { queued: false, reason: 'none of the approved questions are marked to monitor' }

  const [active] = await tx
    .select({ id: aeoRun.id })
    .from(aeoRun)
    .where(and(eq(aeoRun.businessId, owner.id), eq(aeoRun.tier, 'monitor'), inArray(aeoRun.status, ['queued', 'running'])))
    .limit(1)
  if (active) return { queued: false, reason: 'the previous check is still in progress' }

  const engines = [...PULSE_ENGINES]
  const estimate = estimateMonitorRunUsd(queries.length, engines.length)
  const spent = await monitorSpentThisMonthUsd(owner.id, tx)
  const cap = Number(schedule.monthlyCapUsd)
  if (spent + estimate > cap) {
    return {
      queued: false,
      capped: true,
      reason: `monthly ceiling: $${spent.toFixed(2)} spent of $${cap.toFixed(2)}, and this check is about $${estimate.toFixed(2)}`,
    }
  }

  const [run] = await tx
    .insert(aeoRun)
    .values({
      publicId: newPublicId(),
      domain: owner.domain,
      otherDomains: owner.otherDomains,
      tier: 'monitor',
      engines,
      panelSource: 'business',
      panelSlug: null,
      businessId: owner.id,
      businessPanelId: panel.id,
      scheduleId: schedule.id,
      slotAt,
      questionFilter: queries,
    })
    .onConflictDoNothing({ target: [aeoRun.scheduleId, aeoRun.slotAt] })
    .returning({ id: aeoRun.id, publicId: aeoRun.publicId })
  if (!run) return { queued: false, reason: 'this time already has a check' }
  return { queued: true, runId: run.id, publicId: run.publicId }
}

function noteFor(outcome: QueueOutcome, skipped: number): string {
  const base = outcome.queued ? `queued ${outcome.publicId}` : `skipped: ${outcome.reason}`
  return skipped ? `${base} (${skipped} earlier missed check${skipped === 1 ? '' : 's'} not run)` : base
}

export type SweepEvent = { scheduleId: string; businessId: string; slotAt: Date; skipped: number; outcome: QueueOutcome }

/**
 * Queue a run for every enabled schedule that has come due, then move each to
 * its next slot. Safe to run from several workers at once, and again after a
 * crash: schedules are locked one at a time, and a slot can hold one run.
 */
export async function sweepSchedules(now: Date = new Date(), limit = 20): Promise<SweepEvent[]> {
  const events: SweepEvent[] = []
  for (let i = 0; i < limit; i++) {
    const event = await db.transaction(async (tx) => {
      const [schedule] = await tx
        .select()
        .from(monitorSchedule)
        .where(and(eq(monitorSchedule.enabled, true), lte(monitorSchedule.nextDueAt, now)))
        .orderBy(monitorSchedule.nextDueAt)
        .limit(1)
        .for('update', { skipLocked: true })
      if (!schedule?.nextDueAt) return null

      const due = decideDue(specOf(schedule), schedule.nextDueAt, now)
      const outcome = await queueForSlot(tx, schedule, due.slotAt)
      await tx
        .update(monitorSchedule)
        .set({ nextDueAt: due.nextDueAt, lastSlotAt: due.slotAt, lastNote: noteFor(outcome, due.skipped), updatedAt: new Date() })
        .where(eq(monitorSchedule.id, schedule.id))
      return { scheduleId: schedule.id, businessId: schedule.businessId, slotAt: due.slotAt, skipped: due.skipped, outcome }
    })
    if (!event) break
    events.push(event)
  }
  return events
}

/** Queue a monitor run now, outside the schedule. Admins only; the ceiling still applies. */
export async function runMonitorNow(businessId: string, now: Date = new Date()): Promise<QueueOutcome> {
  return db.transaction(async (tx) => {
    const [schedule] = await tx
      .select()
      .from(monitorSchedule)
      .where(eq(monitorSchedule.businessId, businessId))
      .for('update')
      .limit(1)
    if (!schedule) return { queued: false, reason: 'Save a monitoring schedule first.' }
    // The second is the slot: a double click in the same second can't queue two.
    return queueForSlot(tx, schedule, new Date(Math.floor(now.getTime() / 1000) * 1000))
  })
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Tell the admin a scheduled run was held back by the monthly ceiling. Best effort. */
export async function notifyCeilingReached(event: SweepEvent): Promise<void> {
  const admin = process.env.AEO_ADMIN_EMAIL
  if (!admin || event.outcome.queued) return
  const [owner] = await db.select({ name: business.name }).from(business).where(eq(business.id, event.businessId)).limit(1)
  const name = owner?.name ?? 'A business'
  const link = appUrl(`/dashboard/pulse/${event.businessId}`)
  const text = `${name}'s scheduled monitor run did not start: ${event.outcome.reason}.\n\nRaise the ceiling or run it by hand: ${link}`
  await sendEmail({
    to: admin,
    subject: `Monitoring held at the spend ceiling: ${name}`,
    text,
    html: `<p>${escapeHtml(name)}'s scheduled monitor run did not start: ${escapeHtml(event.outcome.reason)}.</p><p><a href="${link}">Raise the ceiling or run it by hand</a></p>`,
  })
}

/* ------------------------------ Admin ------------------------------ */

export type ScheduleInput = ScheduleSpec & { plan: MonitorPlan; enabled: boolean; monthlyCapUsd: number }

export type SaveResult = { ok: true; nextDueAt: Date | null } | { ok: false; error: string }

/** Create or replace a business's schedule. Turning it on sets the next slot from now. */
export async function saveMonitorSchedule(businessId: string, input: ScheduleInput, now: Date = new Date()): Promise<SaveResult> {
  const problem = validSpec(input)
  if (problem) return { ok: false, error: problem }
  if (!(input.monthlyCapUsd > 0 && input.monthlyCapUsd <= 500)) return { ok: false, error: 'Set a monthly ceiling between $1 and $500.' }

  const [owner] = await db.select({ id: business.id }).from(business).where(eq(business.id, businessId)).limit(1)
  if (!owner) return { ok: false, error: 'That business no longer exists.' }

  const nextDueAt = input.enabled ? nextSlotAfter(input, now) : null
  const values = {
    plan: input.plan,
    cadence: input.cadence,
    enabled: input.enabled,
    timezone: input.timezone,
    weekday: input.weekday,
    monthDay: input.monthDay,
    localTime: input.localTime,
    monthlyCapUsd: input.monthlyCapUsd.toFixed(2),
    nextDueAt,
    updatedAt: new Date(),
  }
  await db
    .insert(monitorSchedule)
    .values({ businessId, ...values })
    .onConflictDoUpdate({ target: monitorSchedule.businessId, set: values })
  return { ok: true, nextDueAt }
}

/** The defaults a new schedule starts from, for a plan. */
export function defaultSchedule(plan: MonitorPlan = 'professional'): ScheduleInput {
  const config = MONITOR_PLANS[plan]
  return {
    plan,
    enabled: false,
    cadence: config.cadence as MonitorCadence,
    timezone: 'America/New_York',
    weekday: 1,
    monthDay: 1,
    localTime: '06:00',
    monthlyCapUsd: config.monthlyCapUsd,
  }
}

export async function getMonitorSchedule(businessId: string): Promise<Schedule | null> {
  const [row] = await db.select().from(monitorSchedule).where(eq(monitorSchedule.businessId, businessId)).limit(1)
  return row ?? null
}

/** A business's recent monitor runs, newest first; or only the one with this public id. */
export async function listMonitorRuns(businessId: string, limit = 12, publicId?: string) {
  return db
    .select({
      id: aeoRun.id,
      publicId: aeoRun.publicId,
      status: aeoRun.status,
      slotAt: aeoRun.slotAt,
      createdAt: aeoRun.createdAt,
      finishedAt: aeoRun.finishedAt,
      questionCount: aeoRun.questionCount,
      citedCount: aeoRun.citedCount,
      costUsd: aeoRun.costUsd,
      error: aeoRun.error,
      planned: sql<number>`coalesce(jsonb_array_length(${aeoRun.questionFilter}), 0)::int`,
      analysisStatus: runAnalysis.status,
      analysisError: runAnalysis.error,
      analysisCostUsd: runAnalysis.costUsd,
      score: visibilityScore.score,
      components: visibilityScore.components,
      usable: visibilityScore.usable,
      plannedAnswers: visibilityScore.planned,
      cohortKey: visibilityScore.cohortKey,
      reportStatus: pulseReport.status,
    })
    .from(aeoRun)
    .leftJoin(pulseReport, eq(pulseReport.runId, aeoRun.id))
    .leftJoin(runAnalysis, eq(runAnalysis.runId, aeoRun.id))
    .leftJoin(
      visibilityScore,
      and(eq(visibilityScore.runId, aeoRun.id), eq(visibilityScore.slice, 'overall'), eq(visibilityScore.scoreVersion, SCORE_VERSION))
    )
    .where(and(eq(aeoRun.businessId, businessId), eq(aeoRun.tier, 'monitor'), publicId ? eq(aeoRun.publicId, publicId) : undefined))
    .orderBy(desc(aeoRun.createdAt))
    .limit(limit)
}
