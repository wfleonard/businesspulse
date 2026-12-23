import { notFound } from 'next/navigation'
import { AnswersView } from '@/components/visibility/AnswersView'
import { monitorMode } from '@/lib/aeo/monitor-schedule'
import { getPulseBusiness } from '@/lib/aeo/pulse'
import { sellerFromBrief } from '@/lib/aeo/pulse-report-jobs'
import { loadMonitorRun } from '@/lib/aeo/visibility-data'
import { requireAdmin } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Answers | Visibility | BusinessPulse' }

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
  const [row, run] = await Promise.all([
    getPulseBusiness(businessId),
    typeof query.run === 'string' ? loadMonitorRun(businessId, query.run) : null,
  ])
  if (!row || !run) notFound()

  return (
    <div className="mx-auto max-w-4xl">
      <AnswersView
        business={{ id: row.business.id, seller: sellerFromBrief(row.brief) }}
        run={run}
        base={`/dashboard/pulse/${row.business.id}/visibility`}
        params={query}
      />
    </div>
  )
}
