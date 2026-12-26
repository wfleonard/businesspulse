import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { BriefForm } from '@/components/account/BriefForm'
import { Card } from '@/components/ui/Card'
import { briefFormProps } from '@/lib/account/forms'
import { SCOPE_LABEL, SERVICE_SCOPES } from '@/lib/aeo/brief'
import { getBriefForAdmin } from '@/lib/aeo/managed-business'
import { requireAdmin } from '@/lib/session'
import { confirmBriefForBusiness } from '../../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Confirm the business profile | BusinessPulse' }

/** The admin checks a business's brief for it, before its questions are drafted. */
export default async function AdminBriefPage({ params }: { params: Promise<{ businessId: string }> }) {
  await requireAdmin()
  const { businessId } = await params
  if (!z.uuid().safeParse(businessId).success) notFound()
  const current = await getBriefForAdmin(businessId)
  const back = `/dashboard/pulse/${businessId}/profile`
  if (!current || !current.brief || (current.status !== 'ready' && current.status !== 'confirmed')) redirect(back)
  const { brief, confirmed } = current
  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold text-dark">Confirm the business profile</h2>
      <p className="mt-1 text-sm text-text-secondary">
        Answer as {current.businessName}. The questions are drafted from this (about $0.50 in AI spend).
        {current.status === 'confirmed' && ' It was confirmed before; saving a change drafts a new version of the questions.'}
      </p>
      <Card className="mt-6">
        <p className="text-sm text-dark">{brief.summary}</p>
      </Card>
      <Card className="mt-6">
        <BriefForm
          action={confirmBriefForBusiness.bind(null, businessId)}
          scopes={SERVICE_SCOPES.map((value) => ({ value, label: SCOPE_LABEL[value] }))}
          {...briefFormProps(brief, confirmed, current.status === 'confirmed')}
        />
      </Card>
    </div>
  )
}
