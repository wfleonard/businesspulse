import type { Metadata } from 'next'
import Link from 'next/link'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { PulseCard } from '@/components/account/PulseCard'
import { ReportList } from '@/components/account/ReportList'
import { Card } from '@/components/ui/Card'
import { Notice } from '@/components/ui/Notice'
import { getBusiness, linkSnapshots, listReports } from '@/lib/account/business'
import { accountNotices } from '@/lib/account/notices'
import { loadPulseFacts, pulsePriceCents, pulseState, stripeConfigured } from '@/lib/aeo/payments'
import { requireSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Your reports | BusinessPulse' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** Every report the customer's business owns, and ordering a new one. */
export default async function ReportsPage({ searchParams }: Props) {
  const { user } = await requireSession()
  const params = await searchParams
  const owned = await getBusiness(user.id)
  // Picks up snapshots verified since the profile was saved.
  if (owned) await linkSnapshots(owned.id, user.email)
  const reports = await listReports(user.id)
  const pulse = owned ? pulseState(await loadPulseFacts(owned.id)) : null
  const running = pulse?.kind === 'running' || reports.some((r) => r.status === 'queued' || r.status === 'running')

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:py-14">
      {running && <AutoRefresh seconds={20} />}
      <h1 className="text-3xl font-bold tracking-tight text-dark">Your reports</h1>
      {accountNotices(params, pulse?.kind === 'running').map((n) => (
        <Notice key={n.text} tone={n.tone} className="mt-6">
          {n.text}
        </Notice>
      ))}

      <Card className="mt-6">
        {reports.length > 0 ? (
          <div className="-mt-4">
            <ReportList reports={reports} />
          </div>
        ) : (
          <>
            <p className="text-sm text-text-secondary">
              {owned
                ? `No reports yet. Free snapshots you run with ${user.email} will show up here.`
                : 'Your reports will show up here once your business is set up.'}
            </p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-md border border-border px-4 py-2 text-sm font-medium text-dark hover:bg-gray-50"
            >
              Get a free snapshot
            </Link>
          </>
        )}
      </Card>

      {pulse && <PulseCard state={pulse} priceCents={pulsePriceCents()} paymentsReady={stripeConfigured()} />}
    </main>
  )
}
