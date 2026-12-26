import 'server-only'
import { and, desc, eq, inArray, notExists, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { aeoRun, business, businessBrief, businessPanel, pulseOrder, user } from '@/lib/db/schema'
import { PULSE_ENGINES } from './config'
import { newPublicId } from './tokens'

/**
 * Pulse runs from the admin side (docs/pulse-plan.md §4.3, §4.7): start a free
 * run for any client business, and see each run's progress, cost, and time.
 * Paid runs from Stripe arrive in P6 and use the same startPulseRun.
 */

export type StartResult = { ok: true; publicId: string; runId: string } | { ok: false; error: string }

/** Queue a Pulse run for a business. Refused while one is already queued or running. */
export async function startPulseRun(businessId: string): Promise<StartResult> {
  return db.transaction(async (tx) => {
    const [owner] = await tx.select().from(business).where(eq(business.id, businessId)).for('update').limit(1)
    if (!owner) return { ok: false, error: 'That business no longer exists.' }
    // Runs ask only the business's own approved panel (docs/business-panel-plan.md).
    const [panel] = await tx
      .select({ id: businessPanel.id, questions: businessPanel.questions })
      .from(businessPanel)
      .where(and(eq(businessPanel.businessId, owner.id), eq(businessPanel.status, 'approved')))
      .limit(1)
    if (!panel) return { ok: false, error: `${owner.name} has no approved questions yet.` }

    const [active] = await tx
      .select({ id: aeoRun.id })
      .from(aeoRun)
      .where(and(eq(aeoRun.businessId, owner.id), eq(aeoRun.tier, 'pulse'), inArray(aeoRun.status, ['queued', 'running'])))
      .limit(1)
    if (active) return { ok: false, error: `${owner.name} already has an AI search report running.` }

    const [run] = await tx
      .insert(aeoRun)
      .values({
        publicId: newPublicId(),
        domain: owner.domain,
        otherDomains: owner.otherDomains,
        tier: 'pulse',
        engines: [...PULSE_ENGINES],
        panelSource: 'business',
        panelSlug: null,
        businessId: owner.id,
        businessPanelId: panel.id,
      })
      .returning({ publicId: aeoRun.publicId, id: aeoRun.id })
    return { ok: true, publicId: run.publicId, runId: run.id }
  })
}

export type PulseBusiness = {
  id: string
  name: string
  domain: string
  panelSlug: string | null
  customIndustry: string
  /** Null when the admin set the business up with no login. */
  ownerEmail: string | null
  runs: number
  activeRun: boolean
  briefStatus: (typeof businessBrief.$inferSelect)['status'] | null
  /** Approved panel version and size, if any; and whether a draft waits for review. */
  approvedVersion: number | null
  approvedQuestions: number | null
  draftWaiting: boolean
}

export async function listPulseBusinesses(): Promise<PulseBusiness[]> {
  return db
    .select({
      id: business.id,
      name: business.name,
      domain: business.domain,
      panelSlug: business.panelSlug,
      customIndustry: business.customIndustry,
      ownerEmail: user.email,
      runs: sql<number>`(select count(*) from aeo_run r where r.business_id = ${business.id} and r.tier = 'pulse')::int`,
      activeRun: sql<boolean>`exists (select 1 from aeo_run r where r.business_id = ${business.id} and r.tier = 'pulse' and r.status in ('queued', 'running'))`,
      briefStatus: businessBrief.status,
      approvedVersion: sql<number | null>`(select p.version from business_panel p where p.business_id = ${business.id} and p.status = 'approved')`,
      approvedQuestions: sql<number | null>`(select jsonb_array_length(p.questions) from business_panel p where p.business_id = ${business.id} and p.status = 'approved')`,
      draftWaiting: sql<boolean>`exists (select 1 from business_panel p where p.business_id = ${business.id} and p.status = 'draft')`,
    })
    .from(business)
    .leftJoin(user, eq(user.id, business.userId))
    .leftJoin(businessBrief, eq(businessBrief.businessId, business.id))
    .orderBy(business.name)
}

export function cancelQueuedRunQuery(runId: string) {
  return db
    .update(aeoRun)
    .set({ status: 'failed', error: 'Canceled by an admin', finishedAt: new Date(), leaseToken: null, lockedAt: null })
    .where(
      and(
        eq(aeoRun.id, runId),
        eq(aeoRun.status, 'queued'),
        inArray(aeoRun.tier, ['pulse', 'monitor']),
        notExists(db.select({ id: pulseOrder.id }).from(pulseOrder).where(eq(pulseOrder.runId, aeoRun.id)))
      )
    )
    .returning({ id: aeoRun.id })
}

/**
 * Cancel a run still waiting in the queue. One the worker has started is left
 * to finish, and a run a customer paid for is never canceled here: it would
 * strand their payment.
 */
export async function cancelQueuedRun(runId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const canceled = await cancelQueuedRunQuery(runId)
  if (canceled.length > 0) return { ok: true }
  const [paid] = await db.select({ id: pulseOrder.id }).from(pulseOrder).where(eq(pulseOrder.runId, runId)).limit(1)
  return { ok: false, error: paid ? 'A customer paid for this report, so it can’t be canceled here.' : 'Not canceled: it has already started or finished.' }
}

export type PulseRunRow = {
  id: string
  publicId: string
  businessName: string
  domain: string
  status: 'queued' | 'running' | 'done' | 'failed'
  attempts: number
  questionCount: number
  citedCount: number
  costUsd: number
  error: string | null
  createdAt: Date
  startedAt: Date | null
  finishedAt: Date | null
  /** Answers saved so far, per assistant. */
  answersByEngine: Record<string, number>
}

export async function listPulseRuns(limit = 25, businessId?: string): Promise<PulseRunRow[]> {
  const runs = await db
    .select({
      id: aeoRun.id,
      publicId: aeoRun.publicId,
      businessName: business.name,
      domain: aeoRun.domain,
      status: aeoRun.status,
      attempts: aeoRun.attempts,
      questionCount: aeoRun.questionCount,
      citedCount: aeoRun.citedCount,
      costUsd: aeoRun.costUsd,
      error: aeoRun.error,
      createdAt: aeoRun.createdAt,
      startedAt: aeoRun.startedAt,
      finishedAt: aeoRun.finishedAt,
    })
    .from(aeoRun)
    .innerJoin(business, eq(business.id, aeoRun.businessId))
    .where(and(eq(aeoRun.tier, 'pulse'), businessId ? eq(aeoRun.businessId, businessId) : undefined))
    .orderBy(desc(aeoRun.createdAt))
    .limit(limit)
  if (runs.length === 0) return []

  const counts = await db.execute<{ run_id: string; engine: string; answers: number }>(sql`
    select run_id, engine, count(*)::int as answers
    from aeo_result
    where error is null and run_id in (${sql.join(runs.map((r) => sql`${r.id}::uuid`), sql`, `)})
    group by run_id, engine
  `)
  const byRun = new Map<string, Record<string, number>>()
  for (const row of counts.rows) {
    const entry = byRun.get(row.run_id) ?? {}
    entry[row.engine] = Number(row.answers)
    byRun.set(row.run_id, entry)
  }

  return runs.map((run) => ({ ...run, costUsd: Number(run.costUsd), answersByEngine: byRun.get(run.id) ?? {} }))
}

/** One business with its brief, for the admin review page. */
export async function getPulseBusiness(businessId: string) {
  const [row] = await db
    .select({ business, ownerEmail: user.email, ownerName: user.name, brief: businessBrief })
    .from(business)
    .leftJoin(user, eq(user.id, business.userId))
    .leftJoin(businessBrief, eq(businessBrief.businessId, business.id))
    .where(eq(business.id, businessId))
    .limit(1)
  return row ?? null
}
