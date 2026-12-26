import { notFound } from 'next/navigation'
import { z } from 'zod'
import { BusinessForm } from '@/components/account/BusinessForm'
import { Card } from '@/components/ui/Card'
import { businessFormValues } from '@/lib/account/forms'
import { getPulseBusiness } from '@/lib/aeo/pulse'
import { activePanels } from '@/lib/aeo/requests'
import { stateOptions } from '@/lib/aeo/states'
import { requireAdmin } from '@/lib/session'
import { editBusiness } from '../../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Edit details | BusinessPulse' }

/** Edit any business as the admin. Customers edit their own at /account/business. */
export default async function EditBusinessPage({ params }: { params: Promise<{ businessId: string }> }) {
  await requireAdmin()
  const { businessId } = await params
  if (!z.uuid().safeParse(businessId).success) notFound()
  const [row, panels] = await Promise.all([getPulseBusiness(businessId), activePanels()])
  if (!row) notFound()
  const back = `/dashboard/pulse/${businessId}/profile`
  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold text-dark">Edit details</h2>
      <p className="mt-1 text-sm text-text-secondary">
        Changing a website, the industry, or the main service reads the site again (about $1), and the business
        profile then needs confirming again.
        {row.ownerEmail && ` ${row.ownerEmail} sees these changes in their account, and is emailed when a new profile is ready.`}
      </p>
      <Card className="mt-6">
        <BusinessForm
          action={editBusiness.bind(null, businessId)}
          initial={businessFormValues(row.business, panels)}
          panels={panels}
          states={stateOptions()}
          isNew={false}
          cancelHref={back}
        />
      </Card>
    </div>
  )
}
