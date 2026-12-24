import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { aeoResult, aeoRun, business, businessPanel, runAnalysis, visibilityScore } from '@/lib/db/schema'
import { DEFAULT_RECOMMEND_MODEL, EXTRACTOR_VERSION, extractRecommendation, RecommendError, type RecommendCall } from './recommend'
import { cohortKey, SCORE_VERSION, scoreRun, type ScoredResult } from './visibility'
import { linksToOwn } from './links'
import { businessNames, namedIn } from './names'

/**
 * After a monitor run finishes: the recommendation pass over each answer, then
 * AVI scores per slice (docs/bp2/bp2-build-plan.md, M2). The Pulse worker
 * runs these jobs. Answers already read by this extractor version are skipped,
 * so a retry or a re-run only pays for what's missing.
 */

const MAX_ATTEMPTS = 3
const LEASE_SECONDS = 900
const CONCURRENCY = 6

/** Queue (or re-queue) the analysis of a finished monitor run. */
export async function queueRunAnalysis(runId: string, tx: Pick<typeof db, 'insert'> = db): Promise<void> {
  await tx
    .insert(runAnalysis)
    .values({ runId })
    .onConflictDoUpdate({
      target: runAnalysis.runId,
      set: { status: 'queued', attempts: 0, error: null, lockedAt: null, leaseToken: null, updatedAt: new Date() },
    })
}

/** Finished monitor runs with no analysis yet, such as those from before M2. */
export async function backfillRunAnalyses(limit = 20): Promise<number> {
  const result = await db.execute(sql`
    insert into run_analysis (run_id)
    select r.id from aeo_run r
    where r.tier = 'monitor' and r.status = 'done'
      and not exists (select 1 from run_analysis a where a.run_id = r.id)
    order by r.created_at
    limit ${limit}::int
    on conflict (run_id) do nothing
  `)
  return result.rowCount ?? 0
}

/** Score a finished monitor run again from its saved answers, after the business's names changed. No question is asked again. */
export async function rescoreRun(runId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  return db.transaction(async (tx) => {
    const [run] = await tx.select({ tier: aeoRun.tier, status: aeoRun.status }).from(aeoRun).where(eq(aeoRun.id, runId)).limit(1)
    if (!run || run.tier !== 'monitor' || run.status !== 'done') return { ok: false, error: 'Only a finished monitor run can be rescored.' }
    const [analysis] = await tx.select({ status: runAnalysis.status }).from(runAnalysis).where(eq(runAnalysis.runId, runId)).for('update')
    if (analysis?.status === 'queued' || analysis?.status === 'running') return { ok: false, error: 'This run is already being scored.' }
    // Every answer is read again, since the reading depends on the names.
    await tx.update(aeoResult).set({ extractorVersion: null }).where(eq(aeoResult.runId, runId))
    await queueRunAnalysis(runId, tx)
    return { ok: true }
  })
}

export type ClaimedAnalysis = { id: string; runId: string; attempts: number; leaseToken: string }

export async function claimNextRunAnalysis(): Promise<ClaimedAnalysis | null> {
  const result = await db.execute<{ id: string; run_id: string; attempts: number; lease_token: string }>(sql`
    update run_analysis
    set status = 'running', attempts = attempts + 1, locked_at = now(), lease_token = gen_random_uuid(), updated_at = now()
    where id = (
      select id from run_analysis
      where attempts < ${MAX_ATTEMPTS}::int
        and (status = 'queued'
          or (status = 'running' and locked_at < now() - ${LEASE_SECONDS}::int * interval '1 second'))
      order by created_at
      for update skip locked
      limit 1
    )
    returning id, run_id, attempts, lease_token
  `)
  const row = result.rows[0]
  return row ? { id: row.id, runId: row.run_id, attempts: Number(row.attempts), leaseToken: row.lease_token } : null
}

export type AnalysisOutcome = {
  status: 'done' | 'queued' | 'failed' | 'lost'
  analyzed: number
  failed: number
  costUsd: number
  overall: number | null
  error?: string
}

async function runPool<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await work(items[next++])
  })
  await Promise.all(lanes)
}

async function release(
  job: ClaimedAnalysis,
  status: 'queued' | 'failed',
  error: string,
  costUsd: number,
  counts: { analyzed: number; failed: number }
): Promise<AnalysisOutcome> {
  const updated = await db
    .update(runAnalysis)
    .set({
      status,
      error: error.slice(0, 1000),
      analyzed: counts.analyzed,
      failed: counts.failed,
      costUsd: sql`${runAnalysis.costUsd} + ${costUsd}::numeric`,
      lockedAt: null,
      leaseToken: null,
      updatedAt: new Date(),
    })
    .where(and(eq(runAnalysis.id, job.id), eq(runAnalysis.leaseToken, job.leaseToken)))
    .returning({ id: runAnalysis.id })
  return { status: updated.length ? status : 'lost', ...counts, costUsd, overall: null, error }
}

/** Read every unread answer, then store the run's scores. */
export async function processRunAnalysis(
  job: ClaimedAnalysis,
  options: { model?: string; call?: RecommendCall } = {}
): Promise<AnalysisOutcome> {
  const none = { analyzed: 0, failed: 0 }
  const [row] = await db
    .select({ run: aeoRun, business, panel: businessPanel })
    .from(aeoRun)
    .innerJoin(business, eq(business.id, aeoRun.businessId))
    .leftJoin(businessPanel, eq(businessPanel.id, aeoRun.businessPanelId))
    .where(eq(aeoRun.id, job.runId))
    .limit(1)
  if (!row || row.run.tier !== 'monitor') return release(job, 'failed', 'not a monitor run', 0, none)
  if (row.run.status !== 'done') return release(job, 'failed', `the run is ${row.run.status}, not done`, 0, none)

  const results = await db.select().from(aeoResult).where(eq(aeoResult.runId, job.runId))
  const todo = results.filter((r) => !r.error && r.answer?.trim() && r.extractorVersion !== EXTRACTOR_VERSION)
  const domains = [row.business.domain, ...row.business.otherDomains]
  let costUsd = 0
  let failed = 0
  let model = options.model ?? DEFAULT_RECOMMEND_MODEL
  let lastError = ''

  await runPool(todo, CONCURRENCY, async (r) => {
    try {
      const out = await extractRecommendation(
        { businessName: row.business.name, aliases: row.business.aliases, domains, question: r.query, answer: r.answer ?? '', rivals: r.rivals },
        { model: options.model, call: options.call }
      )
      costUsd += out.costUsd
      model = out.model
      await db
        .update(aeoResult)
        .set({
          recommended: out.extraction.recommended,
          recStance: out.extraction.stance,
          recPosition: out.extraction.position,
          recExcerpt: out.extraction.excerpt,
          recRivals: out.extraction.rivals,
          extractorVersion: EXTRACTOR_VERSION,
        })
        .where(eq(aeoResult.id, r.id))
    } catch (err) {
      failed++
      if (err instanceof RecommendError) costUsd += err.costUsd
      lastError = err instanceof Error ? err.message : String(err)
    }
  })

  const analyzed = todo.length - failed
  // Some answers weren't read: try those again later, then score with what there is.
  if (failed > 0 && job.attempts < MAX_ATTEMPTS) {
    return release(job, 'queued', `${failed} of ${todo.length} answers not read: ${lastError}`, costUsd, { analyzed, failed })
  }

  // The names can change after a run, so count them as they are now.
  const names = businessNames(row.business.name, row.business.aliases)
  for (const r of results) {
    const named = !r.error && namedIn(r.answer ?? '', names, linksToOwn(r, [row.run.domain, ...row.run.otherDomains]))
    if (named !== r.nameMentioned) await db.update(aeoResult).set({ nameMentioned: named }).where(eq(aeoResult.id, r.id))
  }

  const fresh = await db.select().from(aeoResult).where(eq(aeoResult.runId, job.runId))
  const only = row.run.questionFilter ? new Set(row.run.questionFilter) : null
  const questions = (row.panel?.questions ?? []).filter((q) => !only || only.has(q.q)).map(({ q, c }) => ({ q, c }))
  const scored: ScoredResult[] = fresh.map((r) => ({
    engine: r.engine,
    category: r.category,
    query: r.query,
    model: r.model,
    error: r.error,
    answer: r.answer,
    nameMentioned: r.nameMentioned,
    // Linked in the answer, not just found in the assistant's search.
    ownCited: linksToOwn(r, [row.run.domain, ...row.run.otherDomains]),
    recommended: r.recommended,
    recStance: r.recStance,
    recPosition: r.recPosition,
  }))
  const slices = scoreRun({ results: scored, questions, engines: row.run.engines })
  const key = cohortKey({
    panelId: row.run.businessPanelId,
    questions: questions.map((q) => q.q),
    results: scored,
    engines: row.run.engines,
    extractorVersion: EXTRACTOR_VERSION,
  })

  const stored = await db.transaction(async (tx) => {
    const [held] = await tx
      .select({ id: runAnalysis.id })
      .from(runAnalysis)
      .where(and(eq(runAnalysis.id, job.id), eq(runAnalysis.leaseToken, job.leaseToken)))
      .for('update')
    if (!held) return false
    await tx.delete(visibilityScore).where(and(eq(visibilityScore.runId, job.runId), eq(visibilityScore.scoreVersion, SCORE_VERSION)))
    await tx.insert(visibilityScore).values(
      slices.map((s) => ({
        runId: job.runId,
        businessId: row.business.id,
        slice: s.slice,
        scoreVersion: SCORE_VERSION,
        cohortKey: key,
        components: s.components,
        score: s.score === null ? null : String(s.score),
        usable: s.usable,
        planned: s.planned,
        createdAt: row.run.createdAt,
      }))
    )
    await tx
      .update(runAnalysis)
      .set({
        status: 'done',
        model,
        extractorVersion: EXTRACTOR_VERSION,
        analyzed,
        failed,
        costUsd: sql`${runAnalysis.costUsd} + ${costUsd}::numeric`,
        error: failed ? `${failed} answers not read: ${lastError}`.slice(0, 1000) : null,
        lockedAt: null,
        leaseToken: null,
        updatedAt: new Date(),
      })
      .where(eq(runAnalysis.id, job.id))
    return true
  })
  if (!stored) return { status: 'lost', analyzed, failed, costUsd, overall: null }
  const overall = slices.find((s) => s.slice === 'overall')?.score ?? null
  return { status: 'done', analyzed, failed, costUsd, overall }
}
