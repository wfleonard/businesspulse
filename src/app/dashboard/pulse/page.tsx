import Link from 'next/link'
import { ClientsHeader } from '@/components/admin/ClientsHeader'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { Card } from '@/components/ui/Card'
import type { BusinessStatus } from '@/lib/admin/business-status'
import { listBusinessStatuses } from '@/lib/admin/business-status-data'
import { listPulseBusinesses, type PulseBusiness } from '@/lib/aeo/pulse'
import { requireAdmin } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Clients | BusinessPulse' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

function counts(b: PulseBusiness): string {
  const n = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
  return `${n(b.checks, 'check')}, ${n(b.reports, 'report')}`
}

/** What to do next for a business, or what it is waiting for, over a line on how far along it is. */
function StatusCell({ status, business }: { status: BusinessStatus; business: PulseBusiness }) {
  const waiting = status.steps.find((s) => s.state === 'waiting')
  const done = status.steps.filter((s) => s.state === 'done' && s.key !== 'profile').map((s) => s.label)
  return (
    <>
      {status.next ? (
        <Link href={status.next.href} className="font-medium text-primary hover:underline">
          {status.next.label}
        </Link>
      ) : (
        <span className="text-text-secondary">{waiting?.label ?? 'Nothing needed'}</span>
      )}
      <p className="mt-0.5 text-xs text-text-secondary">{[...done, counts(business)].join(' · ')}</p>
    </>
  )
}

/** Every client business and what each one needs next. */
export default async function ClientsPage({ searchParams }: Props) {
  await requireAdmin()
  const [query, businesses, statuses] = await Promise.all([searchParams, listPulseBusinesses(), listBusinessStatuses()])
  const statusOf = new Map(statuses.map((s) => [s.facts.id, s.status]))

  return (
    <div className="space-y-6">
      {statuses.some(({ status }) => status.steps.some((s) => s.state === 'waiting')) && <AutoRefresh seconds={20} />}
      <ClientsHeader query={query}>Businesses you report on, each with its own approved questions.</ClientsHeader>
      <Card className="relative overflow-x-auto p-0">
        {businesses.length === 0 ? (
          <p className="p-4 text-sm text-text-secondary">
            No businesses yet. Add one here, or a customer can set theirs up at /account/business.
          </p>
        ) : (
          <table className="w-full min-w-2xl text-left text-sm">
            <thead className="border-b border-border bg-gray-50 text-xs text-text-secondary">
              <tr>
                <th className="px-4 py-2 font-medium">Business</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Account</th>
                <th className="px-4 py-2 font-medium">Industry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {businesses.map((b) => {
                const status = statusOf.get(b.id)
                return (
                  <tr key={b.id} className="align-top">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/pulse/${b.id}`} className="font-medium text-dark hover:underline">
                        {b.name}
                      </Link>
                      <p className="text-xs text-text-secondary">{b.domain}</p>
                    </td>
                    <td className="px-4 py-3">{status && <StatusCell status={status} business={b} />}</td>
                    <td className="px-4 py-3 text-text-secondary">{b.ownerEmail ?? 'No login'}</td>
                    <td className="px-4 py-3 text-text-secondary">
                      {b.panelSlug ?? <span className="text-amber-800">Custom: {b.customIndustry}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
