import Link from 'next/link'
import { notFound } from 'next/navigation'
import { StatusLine } from '@/components/admin/StatusLine'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { Breadcrumbs } from '@/components/ui/Breadcrumbs'
import { SectionNav } from '@/components/ui/SectionNav'
import { getBusinessStatus, loadBusiness } from '@/lib/admin/business-status-data'
import { monitorMode } from '@/lib/aeo/monitor-schedule'
import { stateInfo } from '@/lib/aeo/states'
import { requireAdmin } from '@/lib/session'

/** The header, status line, and tabs on every page about one client. Each page checks for an admin itself too. */
export default async function BusinessLayout({ children, params }: { children: React.ReactNode; params: Promise<{ businessId: string }> }) {
  await requireAdmin()
  const { businessId } = await params
  const [row, status] = await Promise.all([loadBusiness(businessId), loadBusiness(businessId).then((r) => (r ? getBusinessStatus(businessId) : null))])
  if (!row || !status) notFound()
  const biz = row.business
  const base = `/dashboard/pulse/${biz.id}`
  const tabs = [
    { href: base, label: 'Overview', exact: true },
    ...(monitorMode() === 'off' ? [] : [{ href: `${base}/visibility`, label: 'Visibility' }]),
    { href: `${base}/checks`, label: 'Checks' },
    { href: `${base}/questions`, label: 'Questions' },
    { href: `${base}/profile`, label: 'Profile', also: [`${base}/edit`, `${base}/brief`] },
  ]

  return (
    <div>
      {status.steps.some((s) => s.state === 'waiting') && <AutoRefresh seconds={20} />}
      <Breadcrumbs items={[{ label: 'Clients', href: '/dashboard/pulse' }, { label: biz.name }]} />
      <div className="mt-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <h1 className="text-2xl font-bold text-dark">{biz.name}</h1>
        <Link href={`${base}/edit`} className="rounded-md border border-border bg-white px-3 py-1.5 text-sm font-medium text-dark hover:bg-gray-50">
          Edit details
        </Link>
      </div>
      <p className="mt-1 mb-3 text-sm break-words text-text-secondary">
        {[
          [biz.domain, ...biz.otherDomains].join(', '),
          biz.aliases.length > 0 && `also known as ${biz.aliases.join(', ')}`,
          row.ownerEmail ? `${row.ownerName} (${row.ownerEmail})` : 'No customer login',
          biz.panelSlug ?? `Custom: ${biz.customIndustry}`,
          biz.service,
          `${biz.city}, ${stateInfo(biz.state)?.name ?? biz.state}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <StatusLine steps={status.steps} />
      <div className="mt-5 mb-6">
        <SectionNav label={`${biz.name} pages`} items={tabs} />
      </div>
      {children}
    </div>
  )
}
