import Link from 'next/link'
import { ClientsHeader } from '@/components/admin/ClientsHeader'
import { Card } from '@/components/ui/Card'
import { formatDate, money } from '@/lib/admin/format'
import { listOrders, revenueSince, stripeConfigured } from '@/lib/aeo/payments'
import { requireAdmin } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Orders | BusinessPulse' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** Paid AI search reports. */
export default async function OrdersPage({ searchParams }: Props) {
  await requireAdmin()
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const [query, orders, month] = await Promise.all([searchParams, listOrders(), revenueSince(monthStart)])

  return (
    <div className="space-y-6">
      <ClientsHeader query={query}>
        {stripeConfigured()
          ? 'This month: ' + month.orders + ' paid, ' + money(month.netCents) + ' before tax, ' + money(month.taxCents) + ' NJ sales tax collected.'
          : 'Payments are off: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are not both set, so clients see "Payments open soon".'}
      </ClientsHeader>
    <Card className="relative overflow-x-auto p-0">
      {orders.length === 0 ? (
        <p className="p-4 text-sm text-text-secondary">No paid orders yet.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-gray-50 text-xs text-text-secondary">
            <tr>
              <th className="px-4 py-2 font-medium">Paid</th>
              <th className="px-4 py-2 font-medium">Business</th>
              <th className="px-4 py-2 font-medium">Amount</th>
              <th className="px-4 py-2 font-medium">Tax</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {orders.map(({ order, businessName, runPublicId }) => (
              <tr key={order.id} className="align-top">
                <td className="px-4 py-3 text-text-secondary">{formatDate(order.paidAt ?? order.createdAt)}</td>
                <td className="px-4 py-3">
                  <p className="text-dark">{businessName ?? '(deleted)'}</p>
                  <p className="text-xs text-text-secondary">{order.customerEmail}</p>
                </td>
                <td className="px-4 py-3 text-text-secondary">{money(order.amountTotal)}</td>
                <td className="px-4 py-3 text-text-secondary">{money(order.amountTax)}</td>
                <td className="px-4 py-3">
                  <span className={order.status === 'paid' ? 'text-success' : 'text-danger'}>{order.status}</span>
                  {order.note && <p className="max-w-xs text-xs text-text-secondary">{order.note}</p>}
                </td>
                <td className="px-4 py-3 text-right">
                  {runPublicId && (
                    <Link
                      href={'/dashboard/pulse/report/' + runPublicId}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Open
                    </Link>
                  )}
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
