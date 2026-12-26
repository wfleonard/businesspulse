import { notFound } from 'next/navigation'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { PrintButton } from '@/components/pulse/PrintButton'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { Card } from '@/components/ui/Card'
import { Breadcrumbs } from '@/components/ui/Breadcrumbs'
import { PulseReportView } from '@/components/pulse/PulseReportView'
import { db } from '@/lib/db'
import { aeoRun, business } from '@/lib/db/schema'
import { loadPulseReport } from '@/lib/aeo/pulse-report-jobs'
import { requireAdmin } from '@/lib/session'
import { and, eq, inArray } from 'drizzle-orm'
import { requestFixForClient, rewriteFixes, shareReportAction } from '../../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Report | BusinessPulse' }

type Props = { params: Promise<{ publicId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

/** The client's Pulse report exactly as they see it, for the admin. */
export default async function AdminPulseReportPage({ params, searchParams }: Props) {
  await requireAdmin()
  const { publicId } = await params
  const { notice, error } = await searchParams
  const [run] = await db
    .select({ id: aeoRun.id, status: aeoRun.status, error: aeoRun.error, ownerId: business.userId, tier: aeoRun.tier, businessId: business.id, businessName: business.name })
    .from(aeoRun)
    .leftJoin(business, eq(business.id, aeoRun.businessId))
    .where(and(eq(aeoRun.publicId, publicId), inArray(aeoRun.tier, ['pulse', 'monitor'])))
    .limit(1)
  if (!run) notFound()
  const report = await loadPulseReport(run.id)
  const crumbs = [
    { label: 'Clients', href: '/dashboard/pulse' },
    ...(run.businessId && run.businessName ? [{ label: run.businessName, href: `/dashboard/pulse/${run.businessId}` }] : []),
    { label: run.tier === 'monitor' ? 'Fix report' : 'AI search report' },
  ]
  if (!report) {
    // Not finished yet (or failed): say so instead of a 404.
    return (
      <div className="mx-auto max-w-3xl">
        {(run.status === 'queued' || run.status === 'running') && <AutoRefresh seconds={20} />}
        <Breadcrumbs items={crumbs} />
        <Card className="mt-6">
          <h1 className="text-xl font-bold text-dark">
            {run.status === 'failed' ? 'This report failed' : 'This report is still running'}
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            {run.status === 'failed'
              ? (run.error ?? 'No error was recorded.') + ' The client was not sent a report.'
              : 'It usually takes 30 to 60 minutes. This page updates on its own, and the report and fix list appear here when it finishes.'}
          </p>
        </Card>
      </div>
    )
  }

  const monitor = run.tier === 'monitor'
  const visible = !monitor || report.sharedAt !== null
  const writing = report.reportStatus === 'queued' || report.reportStatus === 'writing'

  return (
    <div className="mx-auto max-w-3xl">
      {writing && <AutoRefresh seconds={15} />}
      <Breadcrumbs items={crumbs} />
      <div className="mt-4 mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-white px-3 py-2 text-xs text-text-secondary print:hidden">
        <span>
          {visible ? `The client sees this page at /account/reports/${publicId}` : 'Not shared: only admins can see this'} · fix list:{' '}
          {report.reportStatus ?? 'not written'}
          {report.reportStatus === 'failed' && report.reportError && ` (${report.reportError})`}
        </span>
        <div className="flex flex-wrap gap-2">
          {report.reportStatus === 'ready' && <PrintButton />}
          {monitor && run.ownerId && (visible || report.reportStatus === 'ready') && (
            <form action={shareReportAction}>
              <input type="hidden" name="runId" value={run.id} />
              <input type="hidden" name="publicId" value={publicId} />
              <input type="hidden" name="share" value={visible ? 'no' : 'yes'} />
              <ConfirmSubmit
                message={
                  visible
                    ? 'Stop sharing this report? It disappears from the client’s account.'
                    : 'Share this report with the client? It appears in their account, and they are emailed a link the first time.'
                }
                className="border border-border bg-white text-dark hover:bg-gray-50"
              >
                {visible ? 'Stop sharing' : 'Share with client'}
              </ConfirmSubmit>
            </form>
          )}
          {run.ownerId && visible && report.reportStatus === 'ready' && (
            <form action={requestFixForClient}>
              <input type="hidden" name="publicId" value={publicId} />
              <button type="submit" className="rounded-md border border-border bg-white px-3 py-1.5 text-sm font-medium text-dark hover:bg-gray-50">
                Request the fix for this client
              </button>
            </form>
          )}
          <form action={rewriteFixes}>
            <input type="hidden" name="runId" value={run.id} />
            <input type="hidden" name="publicId" value={publicId} />
            <ConfirmSubmit
              message={`Check the site again and rewrite the fix list? About $0.50 in AI spend.${visible ? ' The client is not emailed again.' : ''}`}
              className="border border-border bg-white text-dark hover:bg-gray-50"
            >
              Rewrite fix list
            </ConfirmSubmit>
          </form>
        </div>
      </div>
      {typeof notice === 'string' && <p className="mb-6 rounded-md bg-success/10 px-3 py-2 text-sm text-success print:hidden">{notice}</p>}
      {typeof error === 'string' && <p className="mb-6 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      <PulseReportView report={report} />
    </div>
  )
}
