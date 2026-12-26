import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card } from '@/components/ui/Card'
import { QueryNotice } from '@/components/ui/Notice'
import { getBusinessStatus, loadBusiness } from '@/lib/admin/business-status-data'
import { approvedBusinessPanel } from '@/lib/aeo/business-panel-jobs'
import { openFixForBusiness } from '@/lib/aeo/fix-requests'
import { listMonitorRuns } from '@/lib/aeo/monitor-runs'
import { monitorMode } from '@/lib/aeo/monitor-schedule'
import { requireAdmin } from '@/lib/session'
import { ChecksTable } from './checks-table'
import { loadSchedule, ScheduleSummary } from './schedule-summary'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Client | BusinessPulse' }

type Props = {
  params: Promise<{ businessId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** One client at a glance: what to do next, the schedule, and the latest checks. */
export default async function BusinessOverviewPage({ params, searchParams }: Props) {
  await requireAdmin()
  const { businessId } = await params
  const row = await loadBusiness(businessId)
  if (!row) notFound()
  const biz = row.business
  const monitoring = monitorMode() !== 'off'
  const [status, approved, schedule, checks, fix] = await Promise.all([
    getBusinessStatus(biz.id),
    approvedBusinessPanel(biz.id),
    loadSchedule(biz.id),
    // One more than shown, so the last row's change is right.
    monitoring ? listMonitorRuns(biz.id, 4) : [],
    openFixForBusiness(biz.id),
  ])
  const next = status?.next

  return (
    <div className="space-y-8">
      <QueryNotice query={await searchParams} />

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-dark">Next step</h2>
          <p className="mt-1 text-sm text-text-secondary">{next?.detail ?? status?.waitingFor ?? 'Nothing needs you right now.'}</p>
        </div>
        {next && (
          <Link href={next.href} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90">
            {next.label}
          </Link>
        )}
      </Card>

      {fix && (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-dark">Fix request</h2>
            <p className="mt-1 text-sm text-text-secondary">
              {fix.status.replace('_', ' ')} · {fix.issues.length} issues · asked for {fix.createdAt.toLocaleDateString('en-US', { timeZone: 'America/New_York' })}
            </p>
          </div>
          <Link
            href={`/dashboard/pulse/fix/${fix.id}`}
            className="rounded-md border border-border bg-white px-4 py-2 text-sm font-medium text-dark hover:bg-gray-50"
          >
            Open the fix request
          </Link>
        </Card>
      )}

      {monitoring && (
        <Card>
          <ScheduleSummary
            businessId={biz.id}
            monitored={approved?.questions.filter((q) => q.baseline).length ?? 0}
            data={schedule}
            heading="Monitoring"
            tab=""
          />
          {checks.length > 0 && (
            <div className="mt-6">
              <ChecksTable businessId={biz.id} runs={checks} timezone={schedule.schedule.timezone} />
            </div>
          )}
          <p className="mt-4 text-sm">
            <Link href={`/dashboard/pulse/${biz.id}/checks`} className="text-primary hover:underline">
              Schedule and all checks
            </Link>
          </p>
        </Card>
      )}
    </div>
  )
}
