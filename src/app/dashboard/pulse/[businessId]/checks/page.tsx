import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { Card } from '@/components/ui/Card'
import { QueryNotice } from '@/components/ui/Notice'
import { loadBusiness } from '@/lib/admin/business-status-data'
import { estimateRunCostUsd } from '@/lib/aeo/business-panel'
import { approvedBusinessPanel } from '@/lib/aeo/business-panel-jobs'
import { listMonitorRuns } from '@/lib/aeo/monitor-runs'
import { MONITOR_PLANS, monitorMode } from '@/lib/aeo/monitor-schedule'
import { listPulseRuns } from '@/lib/aeo/pulse'
import { requireAdmin } from '@/lib/session'
import { cancelRun, saveMonitorScheduleAction, startFreePulseRun } from '../../actions'
import { ChecksTable, when } from '../checks-table'
import { loadSchedule, ScheduleSummary } from '../schedule-summary'
import { ScheduleForm } from './schedule-form'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Checks | BusinessPulse' }

type Props = {
  params: Promise<{ businessId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const PLANS = Object.entries(MONITOR_PLANS).map(([value, p]) => ({ value, label: `${p.label} ($${p.priceCents / 100}/mo, ${p.cadence})` }))

/** The schedule, every scheduled check, and the full reports run for this business. */
export default async function BusinessChecksPage({ params, searchParams }: Props) {
  await requireAdmin()
  const { businessId } = await params
  const row = await loadBusiness(businessId)
  if (!row) notFound()
  const biz = row.business
  const monitoring = monitorMode() !== 'off'
  const [approved, schedule, checks, reports] = await Promise.all([
    approvedBusinessPanel(biz.id),
    loadSchedule(biz.id),
    monitoring ? listMonitorRuns(biz.id, 52) : [],
    listPulseRuns(25, biz.id),
  ])
  const questions = approved?.questions.length ?? 0
  const monitored = approved?.questions.filter((q) => q.baseline).length ?? 0
  const running = reports.some((r) => r.status === 'queued' || r.status === 'running')

  return (
    <div className="space-y-8">
      <QueryNotice query={await searchParams} />

      {monitoring && (
        <>
          <Card>
            <ScheduleSummary businessId={biz.id} monitored={monitored} data={schedule} heading="Schedule" tab="checks" />
            <ScheduleForm
              key={`${schedule.schedule.cadence}-${schedule.schedule.enabled}-${schedule.schedule.nextDueAt?.getTime()}`}
              businessId={biz.id}
              schedule={{
                enabled: schedule.schedule.enabled,
                plan: schedule.schedule.plan,
                cadence: schedule.schedule.cadence,
                weekday: schedule.schedule.weekday,
                monthDay: schedule.schedule.monthDay,
                localTime: schedule.schedule.localTime,
                timezone: schedule.schedule.timezone,
                monthlyCapUsd: schedule.schedule.monthlyCapUsd,
              }}
              plans={PLANS}
              action={saveMonitorScheduleAction}
            />
          </Card>
          <Card>
            <h2 className="text-lg font-semibold text-dark">Checks</h2>
            <p className="mt-1 mb-4 text-sm text-text-secondary">
              {checks.length ? 'Open a check to read its answers, rescore it, or write its fix report.' : 'No checks yet.'}
            </p>
            {checks.length > 0 && <ChecksTable businessId={biz.id} runs={checks} timezone={schedule.schedule.timezone} full />}
          </Card>
        </>
      )}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-dark">AI search reports</h2>
            <p className="mt-1 text-sm text-text-secondary">
              The one-time $100 report: every approved question on all four assistants, with a fix list.
            </p>
          </div>
          {running ? (
            <span className="text-sm text-text-secondary">Report running</span>
          ) : approved ? (
            <form action={startFreePulseRun}>
              <input type="hidden" name="businessId" value={biz.id} />
              <ConfirmSubmit
                message={`Start a free AI search report for ${biz.name}? It asks the ${questions} approved questions on all four assistants, about $${estimateRunCostUsd(questions).toFixed(0)} in AI spend.`}
                className="border border-border bg-white text-dark hover:bg-gray-50"
              >
                Start a report
              </ConfirmSubmit>
            </form>
          ) : (
            <Link href={`/dashboard/pulse/${biz.id}/questions`} className="text-sm text-primary hover:underline">
              Needs approved questions
            </Link>
          )}
        </div>
        {reports.length === 0 ? (
          <p className="mt-4 text-sm text-text-secondary">None yet.</p>
        ) : (
          <div className="relative mt-4 overflow-x-auto">
            <table className="w-full min-w-lg text-left text-sm">
              <thead className="text-xs text-text-secondary">
                <tr>
                  <th className="py-1 pr-4 font-medium">Date</th>
                  <th className="py-1 pr-4 font-medium">Status</th>
                  <th className="py-1 pr-4 font-medium">Cited</th>
                  <th className="py-1 pr-4 font-medium">Cost</th>
                  <th className="py-1">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id} className="border-t border-border align-top">
                    <td className="py-1.5 pr-4">{when(r.createdAt, 'America/New_York')}</td>
                    <td className="py-1.5 pr-4">
                      {r.status}
                      {r.error && r.status !== 'done' && <span className="block text-xs text-danger">{r.error}</span>}
                    </td>
                    <td className="py-1.5 pr-4">{r.status === 'done' ? `${r.citedCount} of ${r.questionCount}` : '-'}</td>
                    <td className="py-1.5 pr-4">${r.costUsd.toFixed(2)}</td>
                    <td className="py-1.5 text-right">
                      {r.status === 'done' && (
                        <Link href={`/dashboard/pulse/report/${r.publicId}`} className="font-medium text-primary hover:underline">
                          Open
                        </Link>
                      )}
                      {r.status === 'queued' && (
                        <form action={cancelRun}>
                          <input type="hidden" name="runId" value={r.id} />
                          <input type="hidden" name="businessId" value={biz.id} />
                          <ConfirmSubmit message="Cancel this report? It hasn’t started, so it costs nothing more." className="p-0 text-danger hover:underline">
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
    </div>
  )
}
