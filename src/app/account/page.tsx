import type { Metadata } from 'next'
import Link from 'next/link'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { FixCard } from '@/components/account/FixCard'
import { ReportList } from '@/components/account/ReportList'
import { Card } from '@/components/ui/Card'
import { Notice } from '@/components/ui/Notice'
import { getBrief } from '@/lib/account/brief'
import { getBusiness, linkSnapshots, listReports } from '@/lib/account/business'
import { nextStep } from '@/lib/account/next-step'
import { accountNotices } from '@/lib/account/notices'
import { currentFixRequest } from '@/lib/aeo/fix-requests'
import { canSeeVisibility } from '@/lib/aeo/monitor-schedule'
import { loadPulseFacts, pulseState, stripeConfigured } from '@/lib/aeo/payments'
import { hasMonitoring, listScoredRuns } from '@/lib/aeo/visibility-data'
import { trendRows } from '@/lib/aeo/visibility-view'
import { isAdmin, requireSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Your account | BusinessPulse' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * A customer's Overview: what to do next, then the latest score, fix request,
 * and reports (docs/navigation-plan.md). Everything is loaded from the
 * session user's id.
 */
export default async function AccountPage({ searchParams }: Props) {
  const session = await requireSession()
  const params = await searchParams
  const { user } = session

  const owned = await getBusiness(user.id)
  // Picks up snapshots verified since the profile was saved.
  if (owned) await linkSnapshots(owned.id, user.email)
  const [reports, brief] = await Promise.all([listReports(user.id), owned ? getBrief(user.id) : null])
  const pulse = owned ? pulseState(await loadPulseFacts(owned.id)) : null
  const monitored = owned && canSeeVisibility(isAdmin(session)) ? await hasMonitoring(owned.id) : false
  const score = owned && monitored ? trendRows(await listScoredRuns(owned.id, 'overall'), 'all')[0] : undefined
  const fix = owned ? await currentFixRequest(user.id) : null
  const reading = brief?.status === 'queued' || brief?.status === 'reading'
  const running = pulse?.kind === 'running' || reports.some((r) => r.status === 'queued' || r.status === 'running')
  // Just back from Stripe: the webhook may still be on its way, so keep checking.
  const justPaid = params.paid === '1' && pulse?.kind !== 'running'
  const next = nextStep({
    hasBusiness: Boolean(owned),
    briefStatus: brief?.status ?? null,
    reports,
    order: pulse?.kind ?? null,
    paymentsReady: stripeConfigured(),
    monitored,
  })

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:py-14">
      {(reading || justPaid || running) && <AutoRefresh seconds={15} />}
      <h1 className="text-3xl font-bold tracking-tight text-dark">{owned?.name ?? 'Your account'}</h1>
      <p className="mt-1 text-sm text-text-secondary">
        {user.name} · {user.email}
      </p>

      {accountNotices(params, pulse?.kind === 'running').map((n) => (
        <Notice key={n.text} tone={n.tone} className="mt-6">
          {n.text}
        </Notice>
      ))}

      <Card className="mt-8">
        <p className="text-sm font-medium text-primary">Next step</p>
        <h2 className="mt-1 text-xl font-semibold text-dark">{next.title}</h2>
        <p className="mt-2 text-sm text-text-secondary">{next.detail}</p>
        {next.action && (
          <Link
            href={next.action.href}
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
          >
            {next.action.label}
          </Link>
        )}
      </Card>

      {score && (
        <Card className="mt-6">
          <h2 className="text-lg font-semibold text-dark">AI visibility score</h2>
          {score.score === null ? (
            <p className="mt-2 text-sm text-text-secondary">The latest check didn&apos;t have enough data for a score.</p>
          ) : (
            <p className="mt-1 text-4xl font-bold text-dark">
              {score.score.toFixed(1)} <span className="text-base font-normal text-text-secondary">out of 100</span>
            </p>
          )}
          <p className="mt-2 text-sm text-text-secondary">
            Check of {score.at.toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' })}
            {score.score !== null && score.change !== null && score.change !== 0 && ` · ${score.change > 0 ? 'up' : 'down'} ${Math.abs(score.change).toFixed(1)}`}
          </p>
          <Link href="/account/visibility" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
            See your visibility
          </Link>
        </Card>
      )}

      {fix && <FixCard request={fix} paymentsReady={stripeConfigured()} />}

      {reports.length > 0 && (
        <Card className="mt-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-dark">Recent reports</h2>
            <Link href="/account/reports" className="text-sm font-medium text-primary hover:underline">
              All reports
            </Link>
          </div>
          <ReportList reports={reports.slice(0, 2)} />
        </Card>
      )}
    </main>
  )
}
