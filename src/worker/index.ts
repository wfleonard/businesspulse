/**
 * AEO worker.
 *
 * Claims queued runs from Postgres, runs the PHP Visibility Panel on each, and
 * stores the results. One run at a time; request concurrency lives inside the
 * panel. Two lanes (AEO_WORKER_LANE): `snapshot` (default) takes free snapshots
 * and re-checks and runs the sweeps; `pulse` takes only Pulse runs, which take
 * most of an hour, so they never hold up a snapshot.
 *
 *   npm run worker                            # local; reads .env.local
 *   AEO_WORKER_LANE=pulse npm run worker      # the Pulse lane
 *   AEO_EXIT_WHEN_IDLE=true npm run worker    # drain the queue, then exit
 *
 * Crash safety: a claimed run carries a lease token and a heartbeat. If this
 * process dies, the heartbeat stops, and once the lease expires another worker
 * reclaims the run. Every write back to a run checks the token, so a worker
 * that lost its lease can never overwrite the one that took over.
 *
 * Emails: every pass first sweeps for verified requests on finished runs that
 * haven't been emailed, so a crash after storing results never loses one. A
 * run that fails for good (including a dead worker's last attempt) emails
 * AEO_ADMIN_EMAIL.
 */
import { closeDb } from '@/lib/db'
import { PULSE_RATE_LIMIT_PASSES, pulseEngineConcurrency, workerConfig, type WorkerConfig } from '@/lib/aeo/config'
import { buildJob, PanelAbortedError, PanelExitError, runPanelJob } from '@/lib/aeo/job'
import { notifyRunFailed, sendPendingReportEmails } from '@/lib/aeo/notify'
import { decideOutcome } from '@/lib/aeo/outcome'
import { PermanentRunError, planRun } from '@/lib/aeo/plan'
import { askPulseEngines, countAnswered } from '@/lib/aeo/pulse-run'
import { claimNextPulseReport, processPulseReport, queuePulseReport } from '@/lib/aeo/pulse-report-jobs'
import { briefSpentTodayUsd, claimNextBrief, processBrief, sweepAbandonedBriefs } from '@/lib/aeo/brief-jobs'
import {
  claimNextPanelDraft,
  panelDraftSpentTodayUsd,
  processPanelDraft,
  sweepAbandonedPanelDrafts,
} from '@/lib/aeo/business-panel-jobs'
import { monitorOverCeiling, notifyCeilingReached, sweepSchedules } from '@/lib/aeo/monitor-runs'
import { backfillRunAnalyses, claimNextRunAnalysis, processRunAnalysis, queueRunAnalysis } from '@/lib/aeo/run-analysis'
import { monitorMode } from '@/lib/aeo/monitor-schedule'
import { sendRecheckEmails, startDueRechecks } from '@/lib/aeo/recheck'
import { sweepExpiredContactDetails } from '@/lib/aeo/retention'
import { sweepExpiredScanRequests } from '@/lib/aeo/scan-requests'
import {
  answeredPairs,
  answeredQueries,
  claimNextRun,
  completeRun,
  failAttempt,
  heartbeat,
  LeaseLostError,
  releaseRun,
  saveProgress,
  spentTodayUsd,
  sweepAbandoned,
  type ClaimedRun,
  type PanelResultRow,
} from '@/lib/aeo/queue'

const SPEND_CAP_WAIT_MS = 10 * 60 * 1000

function log(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...fields }))
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/** Email problems are logged, never allowed to stop the worker or change a run. */
async function alertRunFailed(runId: string, error: string): Promise<void> {
  try {
    const result = await notifyRunFailed(runId, error)
    log('admin_alert', { run: runId, sent: result.sent, skipped: result.skipped, error: result.error })
  } catch (err) {
    log('admin_alert_error', { run: runId, error: errorMessage(err) })
  }
}

/**
 * Queue monitor runs for schedules that have come due (docs/bp2/bp2-build-plan.md, M1).
 * Off unless BP_MONITOR is admin or on. Problems are logged, never allowed to stop the worker.
 */
async function sweepMonitorSchedules(): Promise<void> {
  if (monitorMode() === 'off') return
  try {
    for (const event of await sweepSchedules()) {
      log('monitor_slot', {
        schedule: event.scheduleId,
        slot: event.slotAt.toISOString(),
        skippedSlots: event.skipped,
        ...(event.outcome.queued ? { queued: event.outcome.runId } : { skipped: event.outcome.reason }),
      })
      if (!event.outcome.queued && event.outcome.capped) {
        await notifyCeilingReached(event).catch((err) => log('monitor_ceiling_email_error', { error: errorMessage(err) }))
      }
    }
  } catch (err) {
    log('monitor_sweep_error', { error: errorMessage(err) })
  }
  try {
    // Finished monitor runs with no scores yet (from before M2, or a missed queue).
    const queued = await backfillRunAnalyses()
    if (queued) log('run_analysis_backfill', { queued })
  } catch (err) {
    log('run_analysis_backfill_error', { error: errorMessage(err) })
  }
}

/** Erase contact details past the retention period, as the privacy page promises. */
async function sweepRetention(config: WorkerConfig): Promise<void> {
  try {
    const cleared = await sweepExpiredContactDetails(config.retentionDays)
    if (cleared > 0) log('contact_details_erased', { requests: cleared, afterDays: config.retentionDays })
    const scans = await sweepExpiredScanRequests(config.retentionDays)
    if (scans > 0) log('contact_details_erased', { scanRequests: scans, afterDays: config.retentionDays })
  } catch (err) {
    log('retention_error', { error: errorMessage(err) })
  }
}

/** 30-day re-checks: queue the runs that are due, and email the ones that finished. */
async function sweepRechecks(config: WorkerConfig): Promise<void> {
  try {
    const started = await startDueRechecks(config)
    if (started > 0) log('rechecks_started', { started })
    const emails = await sendRecheckEmails()
    if (emails.sent || emails.failed) log('recheck_emails', emails)
  } catch (err) {
    log('recheck_error', { error: errorMessage(err) })
  }
}

async function sweepReportEmails(): Promise<void> {
  try {
    const result = await sendPendingReportEmails()
    if (result.sent || result.failed) log('report_emails', result)
  } catch (err) {
    log('report_email_error', { error: errorMessage(err) })
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve()
    const done = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    signal.addEventListener('abort', done, { once: true })
  })
}

async function processRun(run: ClaimedRun, config: WorkerConfig, shutdown: AbortSignal): Promise<void> {
  const job = new AbortController()
  const onShutdown = () => job.abort()
  shutdown.addEventListener('abort', onShutdown, { once: true })

  const beat = setInterval(() => {
    heartbeat(run)
      .then((held) => {
        if (!held) job.abort()
      })
      .catch((err) => log('heartbeat_error', { run: run.id, error: errorMessage(err) }))
  }, config.heartbeatMs)

  let cost = 0
  try {
    if (run.tier === 'pulse' || run.tier === 'monitor') {
      await processPulseRun(run, config, job.signal)
      return
    }

    const questionCount =
      run.tier === 'full' ? Number.POSITIVE_INFINITY : config.snapshotQuestions
    const plan = await planRun(run, questionCount, { panelModel: config.panelModel })

    // A retried run asks only the questions earlier attempts didn't get answers for.
    const planQueries = plan.questions.map((q) => q.q)
    const alreadyAnswered = await answeredQueries(run.id)
    const toAsk = plan.questions.filter((q) => !alreadyAnswered.has(q.q))

    log('run_started', {
      run: run.id,
      attempt: run.attempts,
      domain: run.domain,
      questions: plan.questions.length,
      asking: toAsk.length,
      engines: run.engines,
    })

    let rows: PanelResultRow[] = []
    if (toAsk.length > 0) {
      const result = await runPanelJob({
        job: buildJob({ ...plan, questions: toAsk }, run.engines, config.concurrency),
        runId: run.id,
        phpBin: config.phpBin,
        panelScript: config.panelScript,
        workDir: config.workDir,
        timeoutMs: config.jobTimeoutSeconds * 1000,
        signal: job.signal,
      })
      rows = result.results
      cost = result.totals.cost_usd
    }

    const answered = new Set(planQueries.filter((q) => alreadyAnswered.has(q)))
    for (const row of rows) if (!row.error) answered.add(row.query)
    const outcome = decideOutcome({
      total: plan.questions.length,
      answered: answered.size,
      attempt: run.attempts,
      maxAttempts: config.maxAttempts,
    })

    if (outcome === 'complete') {
      const totals = await completeRun(run, rows, cost, { panelVersion: plan.panelVersion, planQueries })
      log('run_done', {
        run: run.id,
        questions: plan.questions.length,
        answered: totals.questionCount,
        cited: totals.citedCount,
        cost,
      })
      return
    }

    // Keep what was answered, so the next attempt only asks what's missing.
    await saveProgress(run, rows, cost, planQueries)
    cost = 0
    const missing = plan.questions.length - answered.size
    const firstError = rows.find((row) => row.error)?.error ?? 'no answer'
    const message = `${missing} of ${plan.questions.length} questions unanswered: ${firstError}`
    const status = await failAttempt(run, message, {
      permanent: outcome === 'fail',
      maxAttempts: config.maxAttempts,
    })
    log('run_attempt_failed', { run: run.id, status, answered: answered.size, missing, error: firstError })
    if (status === 'failed') await alertRunFailed(run.id, message)
  } catch (err) {
    if (err instanceof PanelAbortedError && shutdown.aborted) {
      await releaseRun(run)
      log('run_released', { run: run.id })
      return
    }
    if (err instanceof LeaseLostError || (err instanceof PanelAbortedError && job.signal.aborted)) {
      log('lease_lost', { run: run.id })
      return
    }

    // Exit 2 from the panel means an invalid job file — a bug, not a flaky provider.
    const permanent =
      err instanceof PermanentRunError || (err instanceof PanelExitError && err.code === 2)
    const status = await failAttempt(run, errorMessage(err), {
      permanent,
      costUsd: cost,
      maxAttempts: config.maxAttempts,
    })
    log('run_attempt_failed', { run: run.id, status, permanent, error: errorMessage(err) })
    if (status === 'failed') await alertRunFailed(run.id, errorMessage(err))
  } finally {
    clearInterval(beat)
    shutdown.removeEventListener('abort', onShutdown)
  }
}

/**
 * A Pulse run: every question in the business's set, on every assistant, one
 * assistant at a time. Answers are saved as each assistant finishes, so a
 * failed attempt is retried only for the pairs still missing.
 */
async function processPulseRun(run: ClaimedRun, config: WorkerConfig, signal: AbortSignal): Promise<void> {
  // Monitor runs check the business's monthly ceiling again, now that the run is about to spend.
  if (run.tier === 'monitor' && run.businessId) {
    const ceiling = await monitorOverCeiling(run.businessId)
    if (ceiling.over) {
      const message = `monthly monitoring ceiling reached ($${ceiling.spent.toFixed(2)} of $${ceiling.cap.toFixed(2)})`
      await failAttempt(run, message, { permanent: true, maxAttempts: config.maxAttempts })
      log('monitor_ceiling', { run: run.id, spent: ceiling.spent, cap: ceiling.cap })
      await alertRunFailed(run.id, message)
      return
    }
  }
  const plan = await planRun(run, config.pulseMaxQuestions, { panelModel: config.panelModel })
  const planQueries = plan.questions.map((q) => q.q)
  const answered = await answeredPairs(run.id)
  const total = plan.questions.length * run.engines.length

  log('run_started', {
    run: run.id,
    tier: run.tier,
    attempt: run.attempts,
    domain: run.domain,
    questions: plan.questions.length,
    engines: run.engines,
    answeredBefore: countAnswered(plan, run.engines, answered),
  })

  const { errors, costUsd } = await askPulseEngines({
    plan,
    engines: run.engines,
    answered,
    runEngine: async (engine, questions) => {
      const result = await runPanelJob({
        job: buildJob({ ...plan, questions }, [engine], pulseEngineConcurrency(engine, config)),
        runId: `${run.id}-${engine}`,
        phpBin: config.phpBin,
        panelScript: config.panelScript,
        workDir: config.workDir,
        timeoutMs: config.pulseJobTimeoutSeconds * 1000,
        signal,
      })
      return { rows: result.results, costUsd: result.totals.cost_usd }
    },
    save: (rows, engineCost) => saveProgress(run, rows.filter((row) => !row.error), engineCost, planQueries),
    rateLimitPasses: PULSE_RATE_LIMIT_PASSES,
    pause: () => sleep(config.pulseRateLimitPauseSeconds * 1000, signal),
    log: (event, fields) => log(event, { run: run.id, ...fields }),
  })

  const done = countAnswered(plan, run.engines, answered)
  const outcome = decideOutcome({ total, answered: done, attempt: run.attempts, maxAttempts: config.maxAttempts })

  if (outcome === 'complete') {
    // Answers and cost were saved per assistant; this only totals and closes the run.
    const totals = await completeRun(run, [], 0, { panelVersion: plan.panelVersion, planQueries })
    log('run_done', { run: run.id, tier: run.tier, answers: done, of: total, cited: totals.citedCount, costThisAttempt: costUsd })
    // What to fix is written next by this lane, before it claims another run. Monitor runs have none.
    if (run.tier === 'pulse') await queuePulseReport(run.id)
    // Monitor runs get the recommendation pass and their scores instead.
    if (run.tier === 'monitor') await queueRunAnalysis(run.id)
    return
  }

  const message = `${total - done} of ${total} answers missing: ${errors[0] ?? 'no answer'}`
  const status = await failAttempt(run, message, { permanent: outcome === 'fail', maxAttempts: config.maxAttempts })
  log('run_attempt_failed', { run: run.id, tier: run.tier, status, answers: done, of: total, errors })
  if (status === 'failed') await alertRunFailed(run.id, message)
}

/**
 * Site deep dives for client briefs. They run in the snapshot lane, after any
 * waiting snapshot: a read takes a minute or two, while a Pulse run would hold
 * a client's brief for most of an hour.
 */
async function workOneBrief(config: WorkerConfig): Promise<boolean> {
  try {
    const abandoned = await sweepAbandonedBriefs()
    if (abandoned > 0) log('briefs_abandoned', { briefs: abandoned })
    const abandonedPanels = await sweepAbandonedPanelDrafts()
    if (abandonedPanels > 0) log('panel_drafts_abandoned', { panels: abandonedPanels })
    // Briefs and panel drafts share one daily cap.
    const spent = (await briefSpentTodayUsd()) + (await panelDraftSpentTodayUsd())
    if (spent >= config.briefDailyCapUsd) return false

    const job = await claimNextBrief()
    if (job) {
      log('brief_started', { brief: job.id, business: job.businessId, attempt: job.attempts })
      const outcome = await processBrief(job, { model: config.briefModel })
      log('brief_done', { brief: job.id, ...outcome })
      return true
    }
    const panel = await claimNextPanelDraft()
    if (!panel) return false
    log('panel_draft_started', { panel: panel.id, business: panel.businessId, version: panel.version, attempt: panel.attempts })
    const outcome = await processPanelDraft(panel, { model: config.briefModel })
    log('panel_draft_done', { panel: panel.id, ...outcome })
    return true
  } catch (err) {
    log('brief_error', { error: errorMessage(err) })
    return false
  }
}

/** "What to fix" for a finished Pulse run: site checks plus Claude's prioritized fixes. */
async function workOnePulseReport(config: WorkerConfig): Promise<boolean> {
  try {
    const job = await claimNextPulseReport()
    if (!job) return false
    log('pulse_report_started', { report: job.id, run: job.runId, attempt: job.attempts })
    const outcome = await processPulseReport(job, { model: config.briefModel })
    log('pulse_report_done', { report: job.id, run: job.runId, ...outcome })
    return true
  } catch (err) {
    log('pulse_report_error', { error: errorMessage(err) })
    return false
  }
}

/** The recommendation pass and AVI scores for a finished monitor run. */
async function workOneRunAnalysis(): Promise<boolean> {
  try {
    const job = await claimNextRunAnalysis()
    if (!job) return false
    log('run_analysis_started', { analysis: job.id, run: job.runId, attempt: job.attempts })
    const outcome = await processRunAnalysis(job)
    log('run_analysis_done', { analysis: job.id, run: job.runId, ...outcome })
    return true
  } catch (err) {
    log('run_analysis_error', { error: errorMessage(err) })
    return false
  }
}

/** One pass: sweep, check spend, claim and process at most one run. */
async function tick(config: WorkerConfig, shutdown: AbortSignal): Promise<'worked' | 'idle'> {
  const { lane } = config
  if (lane === 'snapshot') {
    await sweepReportEmails()
    await sweepRechecks(config)
    await sweepRetention(config)
    await sweepMonitorSchedules()

    for (const id of await sweepAbandoned(config)) {
      log('run_abandoned', { run: id })
      await alertRunFailed(id, 'worker stopped responding on its final attempt')
    }
  }

  if (lane === 'pulse' && (await workOnePulseReport(config))) return 'worked'
  if (lane === 'pulse' && (await workOneRunAnalysis())) return 'worked'

  const cap = lane === 'pulse' ? config.pulseDailyCapUsd : config.dailySpendCapUsd
  const spent = await spentTodayUsd(lane)
  const overCap = spent >= cap

  // Over the cap, only admin re-runs (which bypass it) are claimed; everything else waits.
  const run = await claimNextRun({ ...config, lane, onlyBypassSpendCap: overCap })
  if (!run) {
    if (lane === 'snapshot' && (await workOneBrief(config))) return 'worked'
    if (!overCap) return 'idle'
    log('spend_cap_reached', { lane, spent, cap })
    if (config.exitWhenIdle) return 'idle'
    await sleep(SPEND_CAP_WAIT_MS, shutdown)
    return 'worked'
  }

  await processRun(run, config, shutdown)
  return 'worked'
}

async function main(): Promise<void> {
  const config = workerConfig()
  const shutdown = new AbortController()

  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      log('shutdown_requested', { signal })
      shutdown.abort()
    })
  }

  log('worker_started', { ...config })

  while (!shutdown.signal.aborted) {
    try {
      const outcome = await tick(config, shutdown.signal)
      if (outcome === 'idle') {
        if (config.exitWhenIdle) break
        await sleep(config.pollMs, shutdown.signal)
      }
    } catch (err) {
      // Usually the database is unreachable. Back off and keep going.
      log('worker_error', { error: errorMessage(err) })
      await sleep(Math.max(config.pollMs, 5000), shutdown.signal)
    }
  }

  await closeDb()
  log('worker_stopped')
}

main().catch((err) => {
  log('worker_crashed', { error: errorMessage(err) })
  process.exit(1)
})
