import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { PublicHeader } from '@/components/site/PublicHeader'
import { VisibilityView } from '@/components/visibility/VisibilityView'
import { getBusiness } from '@/lib/account/business'
import { getBrief } from '@/lib/account/brief'
import { canSeeVisibility } from '@/lib/aeo/monitor-schedule'
import { sellerFromBrief } from '@/lib/aeo/pulse-report-jobs'
import { isAdmin, requireSession } from '@/lib/session'
import { updateCompetitor } from './actions'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Your AI visibility | BusinessPulse', robots: { index: false } }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** The signed-in business's visibility dashboard (docs/bp2/bp2-build-plan.md, M3). Admins only until BP_MONITOR=on. */
export default async function AccountVisibilityPage({ searchParams }: Props) {
  const session = await requireSession()
  const { user } = session
  const admin = isAdmin(session)
  if (!canSeeVisibility(admin)) notFound()
  const owned = await getBusiness(user.id)
  if (!owned) redirect('/account')
  const brief = await getBrief(user.id)

  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader signedIn admin={admin} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:py-14">
        <Link href="/account" className="text-sm text-primary hover:underline">
          Your account
        </Link>
        <div className="mt-4">
          <VisibilityView
            business={{ id: owned.id, name: owned.name, seller: sellerFromBrief(brief) }}
            base="/account/visibility"
            params={await searchParams}
            competitorAction={updateCompetitor}
          />
        </div>
      </main>
    </div>
  )
}
