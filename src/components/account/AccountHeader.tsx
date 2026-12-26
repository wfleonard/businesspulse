import Image from 'next/image'
import Link from 'next/link'
import { SignOutButton } from '@/components/auth/SignOutButton'
import { DashboardLink } from '@/components/site/DashboardLink'
import { SectionNav } from '@/components/ui/SectionNav'

/** The header on every page of a customer's account. Visibility shows only when there are checks to see. */
export function AccountHeader({ admin, visibility }: { admin: boolean; visibility: boolean }) {
  return (
    <header className="border-b border-border bg-white print:hidden">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" aria-label="BusinessPulse home" className="inline-block">
          <Image src="/business-pulse-logo.webp" alt="BusinessPulse" width={1135} height={853} className="h-auto w-20" />
        </Link>
        {/* On a phone the menu gets its own row, under the logo and Sign out. */}
        <div className="order-last w-full sm:order-none sm:w-auto">
          <SectionNav
            label="Your account"
            variant="menu"
            items={[
              { href: '/account', label: 'Overview', exact: true },
              ...(visibility ? [{ href: '/account/visibility', label: 'Visibility' }] : []),
              { href: '/account/reports', label: 'Reports' },
              { href: '/account/business', label: 'Business', also: ['/account/brief'] },
            ]}
          />
        </div>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <DashboardLink admin={admin} className="text-text-secondary hover:text-dark" />
          <SignOutButton />
        </div>
      </div>
    </header>
  )
}
