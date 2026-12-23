import type { Metadata } from 'next'
import { saveBusinessProfile } from '@/app/account/actions'
import { BusinessForm } from '@/components/account/BusinessForm'
import { PublicHeader } from '@/components/site/PublicHeader'
import { Card } from '@/components/ui/Card'
import { getBusiness } from '@/lib/account/business'
import { businessFormValues } from '@/lib/account/forms'
import { activePanels } from '@/lib/aeo/requests'
import { stateOptions } from '@/lib/aeo/states'
import { isAdmin, requireSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Your business | BusinessPulse' }

/** Set up or edit the signed-in customer's one business. */
export default async function BusinessPage() {
  const session = await requireSession()
  const { user } = session
  const [owned, panels] = await Promise.all([getBusiness(user.id), activePanels()])

  const initial = businessFormValues(owned, panels)

  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader signedIn admin={isAdmin(session)} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:py-14">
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
      </main>
    </div>
  )
}
