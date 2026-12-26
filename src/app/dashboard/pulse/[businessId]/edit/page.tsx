import Link from 'next/link'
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
  const back = `/dashboard/pulse/${businessId}`
  return (
    <div className="max-w-2xl">
      <Link href={back} className="text-sm text-primary hover:underline">
        {row.business.name}
      </Link>
      <h1 className="mt-2 text-2xl font-bold text-dark">Edit details</h1>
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
