import { and, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm'
import { pulseReportReadyEmail } from '@/lib/access/emails'
import { db } from '@/lib/db'
import { aeoResult, aeoRun, business, businessBrief, businessPanel, pulseReport, user, visibilityScore } from '@/lib/db/schema'
import { sendEmail } from '@/lib/email/provider'
import { FixError, writeFixes, type FixCall } from './fixes'
import { buildPulseReport, buildTrend, comparablePrevious, type PulseResultInput } from './pulse-report'
import { SCORE_VERSION } from './visibility'
import { checkSite, type SiteCheck } from './site-checks'

/**
 * Loading a Pulse report, and writing its "What to fix" after a run. Callers
 * decide who may see it: the client's page checks the run belongs to the
 * signed-in user's business before calling loadPulseReport.
 */

const MAX_REPORT_ATTEMPTS = 2
const REPORT_LEASE_SECONDS = 900

async function resultsFor(runId: string): Promise<PulseResultInput[]> {
  const rows = await db
    .select({
      engine: aeoResult.engine,
      category: aeoResult.category,
      query: aeoResult.query,
      ownCited: aeoResult.ownCited,
      nameMentioned: aeoResult.nameMentioned,
      directoryOnly: aeoResult.directoryOnly,
      rivals: aeoResult.rivals,
      sources: aeoResult.sources,
      answer: aeoResult.answer,
      searches: aeoResult.searches,
      error: aeoResult.error,
    })
    .from(aeoResult)
    .where(eq(aeoResult.runId, runId))
  return rows
}

/** The same call from a business's stored brief, for pages that don't load a report. */
export function sellerFromBrief(brief: Pick<typeof businessBrief.$inferSelect, 'brief' | 'confirmed'> | null): boolean {
  const area = brief?.brief?.serviceArea
  return isSeller(brief?.confirmed?.scope ?? area?.scope, area?.sellsOnline ?? false, area?.visitsCustomers ?? false)
}

/** A seller ships to buyers; a service business goes to them. It changes how question types read. */
export function isSeller(scope: string | undefined, sellsOnline: boolean, visitsCustomers: boolean): boolean {
  return scope === 'national' || scope === 'international' || (sellsOnline && !visitsCustomers)
}

/** Runs that can have a report: Pulse runs always, monitor runs when an admin asks for one. */
const REPORT_TIERS = ['pulse', 'monitor'] as const

const sameQuestions = (a: string[] | null, b: string[] | null) =>
  JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort())

/** A finished Pulse or monitor run, with everything its report page shows. Null for any other run. */
export async function loadPulseReport(runId: string) {
  const [row] = await db
    .select({ run: aeoRun, business, brief: businessBrief, panel: businessPanel, report: pulseReport })
    .from(aeoRun)
    .innerJoin(business, eq(business.id, aeoRun.businessId))
    .leftJoin(businessBrief, eq(businessBrief.businessId, business.id))
    .leftJoin(businessPanel, eq(businessPanel.id, aeoRun.businessPanelId))
    .leftJoin(pulseReport, eq(pulseReport.runId, aeoRun.id))
    .where(and(eq(aeoRun.id, runId), inArray(aeoRun.tier, [...REPORT_TIERS])))
    .limit(1)
  if (!row || row.run.status !== 'done') return null

  const seller = sellerFromBrief(row.brief)
  const offerings = new Map((row.panel?.questions ?? []).map((q) => [q.q, q.offering]))
  const directoryDomains = row.panel?.directoryDomains ?? []
  const results = await resultsFor(runId)
  const summary = buildPulseReport(results, { offerings, directoryDomains, seller })

  const [score] = await db
    .select({ score: visibilityScore.score })
    .from(visibilityScore)
    .where(and(eq(visibilityScore.runId, runId), eq(visibilityScore.slice, 'overall'), eq(visibilityScore.scoreVersion, SCORE_VERSION)))
    .limit(1)

  // The business's previous finished run of the same kind, for the trend.
  const [previous] = await db
    .select({
      id: aeoRun.id,
      createdAt: aeoRun.createdAt,
      businessPanelId: aeoRun.businessPanelId,
      questionFilter: aeoRun.questionFilter,
      domain: aeoRun.domain,
      otherDomains: aeoRun.otherDomains,
    })
    .from(aeoRun)
    .where(
      and(
        eq(aeoRun.businessId, row.business.id),
        eq(aeoRun.tier, row.run.tier),
        eq(aeoRun.status, 'done'),
        lt(aeoRun.createdAt, row.run.createdAt)
      )
    )
    .orderBy(desc(aeoRun.createdAt))
    .limit(1)
  const before = previous
    ? comparablePrevious(
        { results, own: [row.run.domain, ...row.run.otherDomains] },
        { results: await resultsFor(previous.id), own: [previous.domain, ...previous.otherDomains] }
      )
    : []
  const trend = previous
    ? buildTrend(summary, buildPulseReport(before, { offerings, directoryDomains, seller }), {
        previousDate: previous.createdAt,
        samePanel:
          Boolean(previous.businessPanelId) &&
          previous.businessPanelId === row.run.businessPanelId &&
          sameQuestions(previous.questionFilter, row.run.questionFilter),
      })
    : null

  return {
    run: row.run,
    business: row.business,
    panelVersion: row.panel?.version ?? null,
    seller,
    summary,
    trend,
    checks: (row.report?.checks ?? []) as SiteCheck[],
    fixes: row.report?.fixes ?? [],
    reportStatus: row.report?.status ?? null,
    reportError: row.report?.error ?? null,
    sharedAt: row.report?.sharedAt ?? null,
    /** AI Visibility Index, for monitor runs that have been scored. */
    score: score?.score == null ? null : Number(score.score),
  }
}

export type LoadedPulseReport = NonNullable<Awaited<ReturnType<typeof loadPulseReport>>>

/* ----------------------------- Jobs ------------------------------- */

/** Queue (or re-queue) the "What to fix" write-up for a finished run. */
export async function queuePulseReport(runId: string): Promise<void> {
  await db
    .insert(pulseReport)
    .values({ runId })
    .onConflictDoUpdate({
      target: pulseReport.runId,
      set: { status: 'queued', attempts: 0, error: null, lockedAt: null, leaseToken: null, updatedAt: new Date() },
    })
}

export type ClaimedReport = { id: string; runId: string; attempts: number; leaseToken: string }

export async function claimNextPulseReport(): Promise<ClaimedReport | null> {
  const result = await db.execute<{ id: string; run_id: string; attempts: number; lease_token: string }>(sql`
    update pulse_report
    set status = 'writing', attempts = attempts + 1, locked_at = now(), lease_token = gen_random_uuid(), updated_at = now()
    where id = (
      select id from pulse_report
      where attempts < ${MAX_REPORT_ATTEMPTS}::int
        and (status = 'queued'
          or (status = 'writing' and locked_at < now() - ${REPORT_LEASE_SECONDS}::int * interval '1 second'))
      order by created_at
      for update skip locked
      limit 1
    )
    returning id, run_id, attempts, lease_token
  `)
  const row = result.rows[0]
  return row ? { id: row.id, runId: row.run_id, attempts: Number(row.attempts), leaseToken: row.lease_token } : null
}

export type ReportJobOutcome = { status: 'ready' | 'queued' | 'failed' | 'lost'; costUsd: number; fixes: number; checks: number; error?: string }

/** Check the live site, write the fixes, store them, and tell the client their report is ready. */
export async function processPulseReport(
  job: ClaimedReport,
  options: { model: string; call?: FixCall; checkSite?: typeof checkSite; send?: typeof sendEmail }
): Promise<ReportJobOutcome> {
  const loaded = await loadPulseReport(job.runId)
  if (!loaded) return finish(job, { status: 'failed', error: 'the run is not a finished Pulse or monitor run' })
  const [extra] = await db
    .select({ brief: businessBrief })
    .from(business)
    .leftJoin(businessBrief, eq(businessBrief.businessId, business.id))
    .where(eq(business.id, loaded.business.id))
    .limit(1)
  const brief = extra?.brief?.brief
  const confirmed = extra?.brief?.confirmed

  let checks: SiteCheck[] = []
  try {
    checks = await (options.checkSite ?? checkSite)({
      domain: loaded.business.domain,
      otherDomains: loaded.business.otherDomains,
      pageUrls: (extra?.brief?.pages ?? []).map((p) => p.url),
      places: confirmed?.places ?? brief?.serviceArea.places ?? [],
      scope: confirmed?.scope ?? brief?.serviceArea.scope ?? 'local',
      sellsProducts: loaded.seller,
    })
  } catch {
    // An unreachable site still gets fixes from the answers alone.
  }

  try {
    const written = await writeFixes(
      {
        businessName: loaded.business.name,
        aliases: loaded.business.aliases,
        domain: loaded.business.domain,
        summary: brief?.summary ?? '',
        offerings: confirmed?.offerings ?? [],
        scope: confirmed?.scope ?? brief?.serviceArea.scope ?? 'unknown',
        report: loaded.summary,
        checks,
        pages: extra?.brief?.pages ?? [],
      },
      { model: options.model, call: options.call }
    )
    const stored = await db
      .update(pulseReport)
      .set({
        status: 'ready',
        checks,
        fixes: written.fixes,
        model: written.model,
        costUsd: sql`${pulseReport.costUsd} + ${written.costUsd}::numeric`,
        error: null,
        lockedAt: null,
        leaseToken: null,
        updatedAt: new Date(),
      })
      .where(and(eq(pulseReport.id, job.id), eq(pulseReport.leaseToken, job.leaseToken)))
      .returning({ emailedAt: pulseReport.emailedAt })
    if (stored.length === 0) return { status: 'lost', costUsd: written.costUsd, fixes: written.fixes.length, checks: checks.length }

    // A monitor run's report stays private until an admin shares it, which sends this email.
    if (loaded.run.tier === 'pulse' && !stored[0].emailedAt) await tellClient(loaded, options.send)
    return { status: 'ready', costUsd: written.costUsd, fixes: written.fixes.length, checks: checks.length }
  } catch (err) {
    const costUsd = err instanceof FixError ? err.costUsd : 0
    const final = job.attempts >= MAX_REPORT_ATTEMPTS
    return finish(job, { status: final ? 'failed' : 'queued', error: err instanceof Error ? err.message : String(err), costUsd, checks })
  }
}

/** Email the client that their report is ready. True when it was sent. */
async function tellClient(loaded: LoadedPulseReport, send: typeof sendEmail = sendEmail): Promise<boolean> {
  if (!loaded.business.userId) return false
  try {
    const [owner] = await db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, loaded.business.userId)).limit(1)
    if (!owner) return false
    const result = await send({
      to: owner.email,
      ...pulseReportReadyEmail({
        name: owner.name ?? '',
        businessName: loaded.business.name,
        publicId: loaded.run.publicId,
        cited: loaded.summary.citedCount,
        questions: loaded.summary.answeredCount,
      }),
    })
    if (result.sent) await db.update(pulseReport).set({ emailedAt: new Date() }).where(eq(pulseReport.runId, loaded.run.id))
    return result.sent
  } catch {
    // The report is in their account either way.
    return false
  }
}

/** Put a finished monitor run's fix report in the client's account and email them. Callers must be behind requireAdmin(). */
export async function shareReport(
  runId: string,
  send?: typeof sendEmail
): Promise<{ ok: true; emailed: boolean } | { ok: false; error: string }> {
  const loaded = await loadPulseReport(runId)
  if (!loaded || loaded.run.tier !== 'monitor') return { ok: false, error: 'Only a monitoring report can be shared.' }
  if (loaded.reportStatus !== 'ready' || loaded.fixes.length === 0) return { ok: false, error: 'The fix list isn’t ready yet.' }
  if (!loaded.business.userId) return { ok: false, error: 'This business has no customer login to share it with.' }
  const [shared] = await db
    .update(pulseReport)
    .set({ sharedAt: new Date() })
    .where(and(eq(pulseReport.runId, runId), isNull(pulseReport.sharedAt)))
    .returning({ emailedAt: pulseReport.emailedAt })
  if (!shared) return { ok: false, error: 'This report is already shared.' }
  return { ok: true, emailed: shared.emailedAt ? false : await tellClient(loaded, send) }
}

/** Take a monitor run's report back out of the client's account. */
export async function unshareReport(runId: string): Promise<void> {
  await db.update(pulseReport).set({ sharedAt: null }).where(eq(pulseReport.runId, runId))
}

/** Queue a fix report for a finished monitor run, from its saved answers. */
export async function requestMonitorReport(runId: string): Promise<{ ok: true; publicId: string } | { ok: false; error: string }> {
  const [run] = await db
    .select({ tier: aeoRun.tier, status: aeoRun.status, publicId: aeoRun.publicId })
    .from(aeoRun)
    .where(eq(aeoRun.id, runId))
    .limit(1)
  if (!run || run.tier !== 'monitor' || run.status !== 'done') return { ok: false, error: 'Only a finished monitor run can have a fix report.' }
  // Pressing it twice must not write (and pay for) it twice.
  await db.insert(pulseReport).values({ runId }).onConflictDoNothing()
  return { ok: true, publicId: run.publicId }
}

async function finish(
  job: ClaimedReport,
  outcome: { status: 'failed' | 'queued'; error: string; costUsd?: number; checks?: SiteCheck[] }
): Promise<ReportJobOutcome> {
  await db
    .update(pulseReport)
    .set({
      status: outcome.status,
      error: outcome.error.slice(0, 1000),
      ...(outcome.checks?.length ? { checks: outcome.checks } : {}),
      costUsd: sql`${pulseReport.costUsd} + ${outcome.costUsd ?? 0}::numeric`,
      lockedAt: null,
      leaseToken: null,
      updatedAt: new Date(),
    })
    .where(and(eq(pulseReport.id, job.id), eq(pulseReport.leaseToken, job.leaseToken)))
  return { status: outcome.status, costUsd: outcome.costUsd ?? 0, fixes: 0, checks: outcome.checks?.length ?? 0, error: outcome.error }
}
