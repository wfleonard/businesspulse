import Link from 'next/link'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { Card } from '@/components/ui/Card'
import { PULSE_ENGINES } from '@/lib/aeo/config'
import { defaultSchedule, getMonitorSchedule, listMonitorRuns, monitorSpentThisMonthUsd } from '@/lib/aeo/monitor-runs'
import { estimateMonitorRunUsd, MONITOR_PLANS } from '@/lib/aeo/monitor-schedule'
import { compareToPrevious } from '@/lib/aeo/visibility'
import { cancelRun, rescoreRunAction, runMonitorNowAction, saveMonitorScheduleAction, writeFixReport } from '../actions'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const field = 'mt-1 w-full rounded-md border border-border px-2 py-1 text-sm'

function when(date: Date | null, tz: string): string {
  return date ? date.toLocaleString('en-US', { timeZone: tz, dateStyle: 'medium', timeStyle: 'short' }) : '-'
}

/**
 * Scheduled monitoring for one business (docs/bp2/bp2-build-plan.md, M1): the
 * schedule, this month's spend against the ceiling, and recent monitor runs
 * with their AVI scores (M2).
 * Admin-run during the beta; subscriptions turn schedules on in M4.
 */
export async function MonitoringCard({ businessId, monitored }: { businessId: string; monitored: number }) {
  const [saved, runs, spent] = await Promise.all([
    getMonitorSchedule(businessId),
    listMonitorRuns(businessId),
    monitorSpentThisMonthUsd(businessId),
  ])
  const s = saved
    ? { ...saved, monthlyCapUsd: Number(saved.monthlyCapUsd) }
    : { ...defaultSchedule(), nextDueAt: null, lastSlotAt: null, lastNote: null }
  const estimate = estimateMonitorRunUsd(monitored, PULSE_ENGINES.length)
  const trend = compareToPrevious(runs.map((r) => ({ cohortKey: r.cohortKey, score: r.score === null ? null : Number(r.score) })))

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-dark">Monitoring</h2>
          <p className="mt-1 text-sm text-text-secondary">
            {s.enabled ? `On · next check ${when(s.nextDueAt, s.timezone)}` : 'Off'} · {monitored} monitored questions × {PULSE_ENGINES.length}{' '}
            assistants, about ${estimate.toFixed(2)} a check · ${spent.toFixed(2)} of ${s.monthlyCapUsd.toFixed(2)} spent this month
          </p>
          {s.lastNote && (
            <p className="mt-1 text-xs text-text-secondary">
              Last scheduled check {when(s.lastSlotAt, s.timezone)}: {s.lastNote}
            </p>
          )}
          {monitored === 0 && (
            <p className="mt-1 text-sm text-amber-700">Mark the questions to monitor with the Monitor boxes in the question list.</p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          {runs.length > 0 && (
            <Link
              href={`/dashboard/pulse/${businessId}/visibility`}
              className="rounded-md border border-border bg-white px-4 py-2 text-sm font-medium text-dark hover:bg-gray-50"
            >
              Visibility
            </Link>
          )}
          <form action={runMonitorNowAction}>
            <input type="hidden" name="businessId" value={businessId} />
            <button
              type="submit"
              disabled={monitored === 0}
              className="rounded-md border border-border bg-white px-4 py-2 text-sm font-medium text-dark hover:bg-gray-50 disabled:opacity-50"
            >
              Check now
            </button>
          </form>
        </div>
      </div>

      <form action={saveMonitorScheduleAction} className="mt-6 grid gap-4 text-sm sm:grid-cols-4">
        <input type="hidden" name="businessId" value={businessId} />
        <label className="flex items-center gap-2 sm:col-span-4">
          <input type="checkbox" name="enabled" defaultChecked={s.enabled} />
          <span className="font-medium text-dark">Check on a schedule</span>
        </label>
        <label>
          <span className="font-medium text-dark">Plan</span>
          <select name="plan" defaultValue={s.plan} className={field}>
            {Object.entries(MONITOR_PLANS).map(([value, p]) => (
              <option key={value} value={value}>
                {p.label} (${p.priceCents / 100}/mo, {p.cadence})
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="font-medium text-dark">How often</span>
          <select name="cadence" defaultValue={s.cadence} className={field}>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
        <label>
          <span className="font-medium text-dark">Weekday (weekly)</span>
          <select name="weekday" defaultValue={s.weekday} className={field}>
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="font-medium text-dark">Day of month (monthly)</span>
          <input type="number" name="monthDay" min={1} max={28} defaultValue={s.monthDay} className={field} />
        </label>
        <label>
          <span className="font-medium text-dark">Time</span>
          <input type="time" name="localTime" defaultValue={s.localTime} className={field} />
        </label>
        <label>
          <span className="font-medium text-dark">Time zone</span>
          <input name="timezone" defaultValue={s.timezone} className={field} />
        </label>
        <label>
          <span className="font-medium text-dark">Monthly ceiling ($)</span>
          <input type="number" name="monthlyCapUsd" min={1} max={500} step="1" defaultValue={s.monthlyCapUsd} className={field} />
        </label>
        <div className="flex items-end">
          <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90">
            Save schedule
          </button>
        </div>
      </form>

      {runs.length > 0 && (
        <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-2xl text-left text-sm">
          <thead className="text-xs text-text-secondary">
            <tr>
              <th className="py-1 font-medium">Date</th>
              <th className="py-1 font-medium">Status</th>
              <th className="py-1 font-medium" title="Questions where at least one assistant linked to the business's site">
                Cited
              </th>
              <th className="py-1 font-medium" title="AI Visibility Index v1: 0.33 mentions + 0.28 recommendations + 0.22 citations + 0.17 prominence">
                AVI
              </th>
              <th className="py-1 font-medium" title="Mentions, recommendations, citations (answers that link to the site), prominence (each 0–100)">
                M · R · C · P
              </th>
              <th className="py-1 font-medium">Usable</th>
              <th className="py-1 font-medium">Cost</th>
              <th className="py-1 font-medium" />
            </tr>
          </thead>
          <tbody>
            {runs.map((r, i) => (
              <tr key={r.id} className="border-t border-border align-top">
                <td className="py-1">{when(r.slotAt ?? r.createdAt, s.timezone)}</td>
                <td className="py-1">
                  {r.status}
                  {r.error && <span className="block text-xs text-danger">{r.error}</span>}
                </td>
                <td className="py-1">{r.status === 'done' ? `${r.citedCount} of ${r.questionCount}` : `- of ${r.planned}`}</td>
                <td className="py-1">
                  {r.cohortKey ? (
                    r.score === null ? (
                      <span className="text-text-secondary">Not enough data</span>
                    ) : (
                      <>
                        <span className="font-medium text-dark">{Number(r.score).toFixed(1)}</span>
                        {trend[i].change !== null && (
                          <span className="ml-1 text-xs text-text-secondary">
                            ({trend[i].change! > 0 ? '+' : ''}
                            {trend[i].change!.toFixed(1)})
                          </span>
                        )}
                      </>
                    )
                  ) : r.analysisStatus ? (
                    <span className="text-text-secondary">{r.analysisStatus === 'failed' ? 'Scoring failed' : 'Scoring…'}</span>
                  ) : (
                    '-'
                  )}
                  {trend[i].newBaseline && <span className="block text-xs text-amber-700">New baseline</span>}
                  {r.analysisError && <span className="block text-xs text-danger">{r.analysisError}</span>}
                </td>
                <td className="py-1 text-text-secondary">
                  {r.components ? `${r.components.m.toFixed(0)} · ${r.components.r.toFixed(0)} · ${r.components.c.toFixed(0)} · ${r.components.p.toFixed(0)}` : '-'}
                </td>
                <td className="py-1">{r.cohortKey ? `${r.usable} of ${r.plannedAnswers}` : '-'}</td>
                <td className="py-1">${(Number(r.costUsd) + Number(r.analysisCostUsd ?? 0)).toFixed(2)}</td>
                <td className="py-1 text-right">
                  {r.status === 'done' && (
                    <Link href={`/dashboard/pulse/${businessId}/visibility/answers?run=${r.publicId}`} className="text-primary hover:underline">
                      Answers
                    </Link>
                  )}
                  {r.reportStatus && (
                    <Link href={`/dashboard/pulse/report/${r.publicId}`} className="block text-primary hover:underline">
                      Fix report
                    </Link>
                  )}
                  {r.status === 'done' && !r.reportStatus && (
                    <form action={writeFixReport}>
                      <input type="hidden" name="runId" value={r.id} />
                      <input type="hidden" name="businessId" value={businessId} />
                      <ConfirmSubmit
                        message="Check the site and write a fix report from this check's saved answers? No questions are asked again. About $0.50 in AI spend. The client sees nothing until you share it."
                        className="p-0 text-primary hover:underline"
                      >
                        Write fix report
                      </ConfirmSubmit>
                    </form>
                  )}
                  {r.status === 'done' && (
                    <form action={rescoreRunAction}>
                      <input type="hidden" name="runId" value={r.id} />
                      <input type="hidden" name="businessId" value={businessId} />
                      <ConfirmSubmit
                        message="Score this check again from its saved answers, using the business's current names? No questions are asked again. It costs a few cents in AI spend."
                        className="p-0 text-primary hover:underline"
                      >
                        Rescore
                      </ConfirmSubmit>
                    </form>
                  )}
                  {r.status === 'queued' && (
                    <form action={cancelRun}>
                      <input type="hidden" name="runId" value={r.id} />
                      <input type="hidden" name="businessId" value={businessId} />
                      <ConfirmSubmit message="Cancel this check? It hasn’t started, so it costs nothing more." className="p-0 text-danger hover:underline">
                        Cancel
                      </ConfirmSubmit>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Card>
  )
}
