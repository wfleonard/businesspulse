import { notFound } from 'next/navigation'
import { VisibilityView } from '@/components/visibility/VisibilityView'
import { monitorMode } from '@/lib/aeo/monitor-schedule'
import { getPulseBusiness } from '@/lib/aeo/pulse'
import { sellerFromBrief } from '@/lib/aeo/pulse-report-jobs'
import { requireAdmin } from '@/lib/session'
import { updateCompetitorAction } from '../../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Visibility | BusinessPulse' }

type Props = {
  params: Promise<{ businessId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The customer's visibility dashboard for any business, as they see it (or will). */
export default async function BusinessVisibilityPage({ params, searchParams }: Props) {
  await requireAdmin()
  const { businessId } = await params
  if (monitorMode() === 'off' || !UUID.test(businessId)) notFound()
  const row = await getPulseBusiness(businessId)
  if (!row) notFound()

  return (
    <div className="mx-auto max-w-4xl">
      <p className="rounded-md bg-gray-100 px-3 py-2 text-sm text-text-secondary">This is the customer’s view.</p>
      <div className="mt-6">
        <VisibilityView
          business={{ id: row.business.id, name: row.business.name, seller: sellerFromBrief(row.brief) }}
          base={`/dashboard/pulse/${row.business.id}/visibility`}
          params={await searchParams}
          competitorAction={updateCompetitorAction.bind(null, row.business.id)}
        />
      </div>
    </div>
  )
}
