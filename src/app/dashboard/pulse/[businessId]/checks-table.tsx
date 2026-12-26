import Link from 'next/link'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import type { listMonitorRuns } from '@/lib/aeo/monitor-runs'
import { compareToPrevious } from '@/lib/aeo/visibility'
import { cancelRun } from '../actions'

export function when(date: Date | null, tz: string): string {
  return date ? date.toLocaleString('en-US', { timeZone: tz, dateStyle: 'medium', timeStyle: 'short' }) : '-'
}

/** A business's scheduled checks with their scores. `full` lists them all and can cancel; otherwise the last three. */
export function ChecksTable({
  businessId,
  runs,
  timezone,
  full = false,
}: {
  businessId: string
  runs: Awaited<ReturnType<typeof listMonitorRuns>>
  timezone: string
  full?: boolean
}) {
  const trend = compareToPrevious(runs.map((r) => ({ cohortKey: r.cohortKey, score: r.score === null ? null : Number(r.score) })))
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-2xl text-left text-sm">
        <thead className="text-xs text-text-secondary">
          <tr>
            <th className="py-1 pr-4 font-medium">Date</th>
            <th className="py-1 pr-4 font-medium">Status</th>
            <th className="py-1 pr-4 font-medium" title="Questions where at least one assistant linked to the business's site">
              Cited
            </th>
            <th className="py-1 pr-4 font-medium" title="AI Visibility Index v1: 0.33 mentions + 0.28 recommendations + 0.22 citations + 0.17 prominence">
              AVI
            </th>
            <th className="py-1 pr-4 font-medium" title="Mentions, recommendations, citations (answers that link to the site), prominence (each 0–100)">
              M · R · C · P
            </th>
            <th className="py-1 pr-4 font-medium">Usable</th>
            <th className="py-1 pr-4 font-medium">Cost</th>
            <th className="py-1">
                <span className="sr-only">Actions</span>
              </th>
          </tr>
        </thead>
        <tbody>
          {runs.slice(0, full ? undefined : 3).map((r, i) => (
            <tr key={r.id} className="border-t border-border align-top">
              <td className="py-1.5 pr-4">{when(r.slotAt ?? r.createdAt, timezone)}</td>
              <td className="py-1.5 pr-4">
                {r.status}
                {r.error && <span className="block text-xs text-danger">{r.error}</span>}
              </td>
              <td className="py-1.5 pr-4">{r.status === 'done' ? `${r.citedCount} of ${r.questionCount}` : `- of ${r.planned}`}</td>
              <td className="py-1.5 pr-4">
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
              <td className="py-1.5 pr-4 text-text-secondary">
                {r.components ? `${r.components.m.toFixed(0)} · ${r.components.r.toFixed(0)} · ${r.components.c.toFixed(0)} · ${r.components.p.toFixed(0)}` : '-'}
              </td>
              <td className="py-1.5 pr-4">{r.cohortKey ? `${r.usable} of ${r.plannedAnswers}` : '-'}</td>
              <td className="py-1.5 pr-4">${(Number(r.costUsd) + Number(r.analysisCostUsd ?? 0)).toFixed(2)}</td>
              <td className="py-1.5 text-right">
                {r.status === 'done' && (
                  <Link href={`/dashboard/pulse/${businessId}/visibility/answers?run=${r.publicId}`} className="font-medium text-primary hover:underline">
                    Open
                  </Link>
                )}
                {r.status === 'queued' && full && (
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
  )
}
