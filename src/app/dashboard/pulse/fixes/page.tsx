import Link from 'next/link'
import { ClientsHeader } from '@/components/admin/ClientsHeader'
import { Card } from '@/components/ui/Card'
import { formatDate, money } from '@/lib/admin/format'
import { listFixRequests, OPEN_FIX_STATUSES } from '@/lib/aeo/fix-requests'
import { requireAdmin } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Fix requests | BusinessPulse' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** Every request to fix what a report found. */
export default async function FixRequestsPage({ searchParams }: Props) {
  await requireAdmin()
  const [query, fixes] = await Promise.all([searchParams, listFixRequests()])
  const openFixes = fixes.filter((f) => OPEN_FIX_STATUSES.includes(f.request.status))

  return (
    <div className="space-y-6">
      <ClientsHeader query={query}>
        {openFixes.length
          ? openFixes.length + ' open. A new request waits for you to confirm the scope and send it to the client.'
          : 'None open.'}
      </ClientsHeader>
    <Card className="relative overflow-x-auto p-0">
      {fixes.length === 0 ? (
        <p className="p-4 text-sm text-text-secondary">No fix requests yet.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-gray-50 text-xs text-text-secondary">
            <tr>
              <th className="px-4 py-2 font-medium">Requested</th>
              <th className="px-4 py-2 font-medium">Business</th>
              <th className="px-4 py-2 font-medium">Issues</th>
              <th className="px-4 py-2 font-medium">Amount</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {fixes.map(({ request, businessName, domain }) => (
              <tr key={request.id}>
                <td className="px-4 py-3 text-text-secondary">{formatDate(request.createdAt)}</td>
                <td className="px-4 py-3">
                  <p className="text-dark">{businessName ?? '(deleted)'}</p>
                  <p className="text-xs text-text-secondary">{domain}</p>
                </td>
                <td className="px-4 py-3 text-text-secondary">{request.issues.length}</td>
                <td className="px-4 py-3 text-text-secondary">{money(request.amountTotal || request.amountCents)}</td>
                <td className="px-4 py-3">
                  <span className={OPEN_FIX_STATUSES.includes(request.status) ? 'font-medium text-amber-800' : 'text-text-secondary'}>
                    {request.status.replace('_', ' ')}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={'/dashboard/pulse/fix/' + request.id} className="text-sm font-medium text-primary hover:underline">
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
    </div>
  )
}
