import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { QueryNotice } from '@/components/ui/Notice'
import { AnswersView } from '@/components/visibility/AnswersView'
import { listMonitorRuns } from '@/lib/aeo/monitor-runs'
import { monitorMode } from '@/lib/aeo/monitor-schedule'
import { getPulseBusiness } from '@/lib/aeo/pulse'
import { sellerFromBrief } from '@/lib/aeo/pulse-report-jobs'
import { loadMonitorRun } from '@/lib/aeo/visibility-data'
import { requireAdmin } from '@/lib/session'
import { rescoreRunAction, writeFixReport } from '../../../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Answers | BusinessPulse' }

type Props = {
  params: Promise<{ businessId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The answers behind a number on a business's visibility dashboard. */
export default async function BusinessAnswersPage({ params, searchParams }: Props) {
  await requireAdmin()
  const { businessId } = await params
  if (monitorMode() === 'off' || !UUID.test(businessId)) notFound()
  const query = await searchParams
  const [row, run, [check]] = await Promise.all([
    getPulseBusiness(businessId),
    typeof query.run === 'string' ? loadMonitorRun(businessId, query.run) : null,
    typeof query.run === 'string' ? listMonitorRuns(businessId, 1, query.run) : [],
  ])
  if (!row || !run || !check) notFound()

  const target = (
    <>
      <input type="hidden" name="runId" value={check.id} />
      <input type="hidden" name="businessId" value={businessId} />
      <input type="hidden" name="publicId" value={check.publicId} />
    </>
  )

  return (
    <div className="mx-auto max-w-4xl">
      <QueryNotice query={query} className="mb-4" />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-white px-3 py-2 text-sm text-text-secondary">
        <span>
          This check cost ${(Number(check.costUsd) + Number(check.analysisCostUsd ?? 0)).toFixed(2)}
          {(check.analysisStatus === 'queued' || check.analysisStatus === 'running') && ' · scoring now'}
        </span>
        <div className="flex flex-wrap gap-2">
          <form action={rescoreRunAction}>
            {target}
            <ConfirmSubmit
              message="Score this check again from its saved answers, using the business's current names? No questions are asked again. It costs a few cents in AI spend."
              className="border border-border bg-white text-dark hover:bg-gray-50"
            >
              Rescore
            </ConfirmSubmit>
          </form>
          {check.reportStatus ? (
            <Link
              href={`/dashboard/pulse/report/${check.publicId}`}
              className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary/90"
            >
              Open fix report
            </Link>
          ) : (
            <form action={writeFixReport}>
              {target}
              <ConfirmSubmit
                message="Check the site and write a fix report from this check's saved answers? No questions are asked again. About $0.50 in AI spend. The client sees nothing until you share it."
                className="bg-primary text-white hover:bg-primary/90"
              >
                Write fix report
              </ConfirmSubmit>
            </form>
          )}
        </div>
      </div>
      <AnswersView
        business={{ id: row.business.id, seller: sellerFromBrief(row.brief) }}
        run={run}
        base={`/dashboard/pulse/${row.business.id}/visibility`}
        params={query}
      />
    </div>
  )
}
