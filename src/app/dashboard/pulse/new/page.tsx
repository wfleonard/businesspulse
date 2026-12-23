import Link from 'next/link'
import { BusinessForm } from '@/components/account/BusinessForm'
import { Card } from '@/components/ui/Card'
import { businessFormValues } from '@/lib/account/forms'
import { activePanels } from '@/lib/aeo/requests'
import { stateOptions } from '@/lib/aeo/states'
import { requireAdmin } from '@/lib/session'
import { addManagedBusiness } from '../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Add a business | Pulse | BusinessPulse' }

/** Set up a business with no customer login. */
export default async function NewBusinessPage() {
  await requireAdmin()
  const panels = await activePanels()
  return (
    <div className="max-w-2xl">
      <Link href="/dashboard/pulse" className="text-sm text-primary hover:underline">
        Pulse
      </Link>
      <h1 className="mt-2 text-2xl font-bold text-dark">Add a business</h1>
      <p className="mt-1 text-sm text-text-secondary">
        No customer login needed. Saving reads the website and writes a brief (about $1 in AI spend). You confirm the
        brief, then its question panel is drafted for you to approve.
      </p>
      <Card className="mt-6">
        <BusinessForm
          action={addManagedBusiness}
          initial={businessFormValues(null, panels)}
          panels={panels}
          states={stateOptions()}
          isNew
          submitLabel="Add business"
          cancelHref="/dashboard/pulse"
        />
      </Card>
    </div>
  )
}
