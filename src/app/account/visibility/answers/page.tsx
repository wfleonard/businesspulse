import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { PublicHeader } from '@/components/site/PublicHeader'
import { AnswersView } from '@/components/visibility/AnswersView'
import { getBrief } from '@/lib/account/brief'
import { getBusiness } from '@/lib/account/business'
import { canSeeVisibility } from '@/lib/aeo/monitor-schedule'
import { sellerFromBrief } from '@/lib/aeo/pulse-report-jobs'
import { loadMonitorRun } from '@/lib/aeo/visibility-data'
import { isAdmin, requireSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Answers | AI visibility | BusinessPulse', robots: { index: false } }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** The answers behind a dashboard number. The run in the URL is only looked up within the signed-in business. */
export default async function AccountAnswersPage({ searchParams }: Props) {
  const session = await requireSession()
  const { user } = session
  const admin = isAdmin(session)
  if (!canSeeVisibility(admin)) notFound()
  const owned = await getBusiness(user.id)
  if (!owned) redirect('/account')
  const query = await searchParams
  const [brief, run] = await Promise.all([
    getBrief(user.id),
    typeof query.run === 'string' ? loadMonitorRun(owned.id, query.run) : null,
  ])
  if (!run) notFound()

  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader signedIn admin={admin} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:py-14">
        <AnswersView
          business={{ id: owned.id, seller: sellerFromBrief(brief) }}
          run={run}
          base="/account/visibility"
          params={query}
        />
      </main>
    </div>
  )
}
