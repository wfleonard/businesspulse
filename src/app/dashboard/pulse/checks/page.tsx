import Link from 'next/link'
import { ClientsHeader } from '@/components/admin/ClientsHeader'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { Card } from '@/components/ui/Card'
import { formatDate } from '@/lib/admin/format'
import { PULSE_ENGINES, workerConfig } from '@/lib/aeo/config'
import { listPulseRuns, type PulseRunRow } from '@/lib/aeo/pulse'
import { spentTodayUsd } from '@/lib/aeo/queue'
import { requireAdmin } from '@/lib/session'
import { cancelRun } from '../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Checks | BusinessPulse' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const ENGINE_LABEL: Record<string, string> = {
  perplexity: 'Perplexity',
  gemini: 'Gemini',
  openai: 'ChatGPT',
  claude: 'Claude',
}

const STATUS: Record<PulseRunRow['status'], { label: string; className: string }> = {
  queued: { label: 'Queued', className: 'bg-gray-100 text-text-secondary' },
  running: { label: 'Running', className: 'bg-amber-100 text-amber-800' },
  done: { label: 'Done', className: 'bg-success/10 text-success' },
  failed: { label: 'Failed', className: 'bg-danger/10 text-danger' },
}

/** Wall time from the first claim to the finish, or so far while running. */
function duration(run: PulseRunRow): string {
  if (!run.startedAt) return '-'
  const end = run.finishedAt ?? (run.status === 'running' ? new Date() : null)
  if (!end) return '-'
  const minutes = Math.round((end.getTime() - run.startedAt.getTime()) / 60000)
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

function openHref(run: PulseRunRow): string {
  return run.tier === 'monitor'
    ? `/dashboard/pulse/${run.businessId}/visibility/answers?run=${run.publicId}`
    : `/dashboard/pulse/report/${run.publicId}`
}

/** Scheduled checks and one-time reports for every client, newest first. */
export default async function ChecksPage({ searchParams }: Props) {
  await requireAdmin()
  const config = workerConfig()
  const [query, runs, spent] = await Promise.all([searchParams, listPulseRuns(50, undefined, ['pulse', 'monitor']), spentTodayUsd('pulse')])

  return (
    <div className="space-y-6">
      {runs.some((r) => r.status === 'queued' || r.status === 'running') && <AutoRefresh seconds={20} />}
      <ClientsHeader query={query}>
        Scheduled checks and one-time AI search reports. AI spend today: ${spent.toFixed(2)} of the ${config.pulseDailyCapUsd.toFixed(0)} daily cap.
      </ClientsHeader>
      <div>
      <Card className="relative overflow-x-auto p-0">
        {runs.length === 0 ? (
          <p className="p-4 text-sm text-text-secondary">No checks or reports yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-gray-50 text-xs text-text-secondary">
              <tr>
                <th className="px-4 py-2 font-medium">Business</th>
                  <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Answers by assistant</th>
                <th className="px-4 py-2 font-medium">Cited</th>
                <th className="px-4 py-2 font-medium">AI spend</th>
                <th className="px-4 py-2 font-medium">Time</th>
                <th className="px-4 py-2 font-medium">Started</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {runs.map((run) => (
                <tr key={run.id} className="align-top">
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/pulse/${run.businessId}/checks`} className="font-medium text-dark hover:underline">
                        {run.businessName}
                      </Link>
                    <p className="text-xs text-text-secondary">{run.domain}</p>
                  </td>
                    <td className="px-4 py-3 whitespace-nowrap text-text-secondary">{run.tier === 'monitor' ? 'Check' : 'AI search report'}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS[run.status].className}`}>
                      {STATUS[run.status].label}
                    </span>
                    {run.attempts > 1 && (
                      <p className="mt-1 text-xs text-text-secondary">Attempt {run.attempts}</p>
                    )}
                    {run.error && run.status !== 'done' && (
                      <p className="mt-1 max-w-xs text-xs text-danger">{run.error}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-text-secondary">
                    {PULSE_ENGINES.map((engine) => (
                      <p key={engine}>
                        {ENGINE_LABEL[engine]}: {run.answersByEngine[engine] ?? 0}
                      </p>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-text-secondary">
                    {run.status === 'done' ? `${run.citedCount} of ${run.questionCount}` : '-'}
                  </td>
                  <td className={`px-4 py-3 ${run.costUsd > 40 ? 'font-medium text-danger' : 'text-text-secondary'}`}>
                    ${run.costUsd.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-text-secondary">{duration(run)}</td>
                  <td className="px-4 py-3 text-text-secondary">{formatDate(run.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    {run.status === 'done' && (
                      <Link
                        href={openHref(run)}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Open
                      </Link>
                    )}
                    {run.status === 'queued' && (
                      <form action={cancelRun}>
                        <input type="hidden" name="runId" value={run.id} />
                        <ConfirmSubmit message="Cancel this check or report? It hasn’t started, so it costs nothing more." className="p-0 text-danger hover:underline">
                          Cancel
                        </ConfirmSubmit>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <p className="mt-2 text-xs text-text-secondary">
        Spend over $40 on one row shows in red. Open shows a check’s answers, or a report as the client sees it.
      </p>
      </div>
    </div>
  )
}
