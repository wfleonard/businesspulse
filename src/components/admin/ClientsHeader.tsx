import Link from 'next/link'
import { SectionNav } from '@/components/ui/SectionNav'
import { QueryNotice } from '@/components/ui/Notice'
import { countFixesWaiting } from '@/lib/aeo/fix-requests'
import { waitlistRecipients } from '@/lib/aeo/monitor'

/** The heading and tabs on every page of the Clients section. */
export async function ClientsHeader({ query, children }: { query: Record<string, string | string[] | undefined>; children?: React.ReactNode }) {
  const [fixes, waitlist] = await Promise.all([countFixesWaiting(), waitlistRecipients()])
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-dark">Clients</h1>
        <Link href="/dashboard/pulse/new" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90">
          Add a client
        </Link>
      </div>
      <div className="mt-4">
        <SectionNav
          label="Clients pages"
          items={[
            { href: '/dashboard/pulse', label: 'Businesses', exact: true },
            { href: '/dashboard/pulse/checks', label: 'Checks' },
            { href: '/dashboard/pulse/fixes', label: 'Fix requests', count: fixes.toQuote + fixes.toStart },
            { href: '/dashboard/pulse/orders', label: 'Orders' },
            { href: '/dashboard/pulse/waitlist', label: 'Waitlist', count: waitlist.pending.length },
          ]}
        />
      </div>
      <QueryNotice query={query} className="mt-4" />
      {children && <p className="mt-4 text-sm text-text-secondary">{children}</p>}
    </div>
  )
}
