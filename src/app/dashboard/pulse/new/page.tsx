import { BusinessForm } from '@/components/account/BusinessForm'
import { Breadcrumbs } from '@/components/ui/Breadcrumbs'
import { Card } from '@/components/ui/Card'
import { prospectProfile } from '@/lib/aeo/admin'
import { businessFormValues } from '@/lib/account/forms'
import { activePanels } from '@/lib/aeo/requests'
import { stateOptions } from '@/lib/aeo/states'
import { requireAdmin } from '@/lib/session'
import { addManagedBusiness } from '../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Add a client | BusinessPulse' }

type Props = { searchParams: Promise<{ from?: string | string[] }> }

/** Set up a business with no customer login. `from` is a prospect's snapshot to fill the form in from. */
export default async function NewBusinessPage({ searchParams }: Props) {
  await requireAdmin()
  const { from } = await searchParams
  const [panels, prospect] = await Promise.all([activePanels(), typeof from === 'string' ? prospectProfile(from) : null])
  const blank = businessFormValues(null, panels)
  const initial = prospect
    ? {
        ...blank,
        name: prospect.name ?? '',
        website: prospect.domain,
        otherDomains: prospect.otherDomains.join('\n'),
        industry: panels.some((p) => p.slug === prospect.panelSlug) ? (prospect.panelSlug ?? '') : '',
        service: prospect.service ?? '',
        city: prospect.city ?? '',
        state: prospect.state ?? '',
      }
    : blank
  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: 'Clients', href: '/dashboard/pulse' }, { label: 'Add a client' }]} />
      <h1 className="mt-2 text-2xl font-bold text-dark">Add a client</h1>
      <p className="mt-1 text-sm text-text-secondary">
        No customer login needed. Saving reads the website and writes its business profile (about $1 in AI spend). You
        confirm the profile, then its questions are drafted for you to approve.
      </p>
      {prospect && (
        <p className="mt-3 text-sm text-text-secondary">
          Filled in from their free snapshot.{prospect.email && ` Their email is ${prospect.email}.`}
        </p>
      )}
      <Card className="mt-6">
        <BusinessForm
          action={addManagedBusiness}
          initial={initial}
          panels={panels}
          states={stateOptions()}
          isNew
          submitLabel="Add client"
          cancelHref={prospect ? `/dashboard/aeo/${from}` : '/dashboard/pulse'}
        />
      </Card>
    </div>
  )
}
