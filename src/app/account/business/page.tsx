import type { Metadata } from 'next'
import { saveBusinessProfile } from '@/app/account/actions'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { BusinessForm } from '@/components/account/BusinessForm'
import { ProfileCard } from '@/components/account/ProfileCard'
import { Card } from '@/components/ui/Card'
import { getBrief } from '@/lib/account/brief'
import { getBusiness } from '@/lib/account/business'
import { businessFormValues } from '@/lib/account/forms'
import { approvedBusinessPanel } from '@/lib/aeo/business-panel-jobs'
import { activePanels } from '@/lib/aeo/requests'
import { stateOptions } from '@/lib/aeo/states'
import { requireSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Your business | BusinessPulse' }

/** Set up or edit the signed-in customer's one business, and see the profile we read from its website. */
export default async function BusinessPage() {
  const { user } = await requireSession()
  const [owned, panels, brief] = await Promise.all([getBusiness(user.id), activePanels(), getBrief(user.id)])
  const questionSet = owned ? await approvedBusinessPanel(owned.id) : null

  const initial = businessFormValues(owned, panels)

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:py-14">
      {(brief?.status === 'queued' || brief?.status === 'reading') && <AutoRefresh seconds={15} />}
      <h1 className="text-3xl font-bold tracking-tight text-dark">
        {owned ? 'Your business' : 'Set up your business'}
      </h1>
      <p className="mt-2 text-sm text-text-secondary">
        Your reports ask AI assistants the questions buyers in your industry ask, about your service and your area.
        One business per account.
      </p>
      <Card className="mt-8">
        <BusinessForm action={saveBusinessProfile} initial={initial} panels={panels} states={stateOptions()} isNew={!owned} />
      </Card>
      {owned && brief && <ProfileCard brief={brief} questions={questionSet?.questions.length ?? null} />}
    </main>
  )
}
