import Link from 'next/link'
import { requireAdmin } from '@/lib/session'
import { RememberAdmin } from '@/components/site/DashboardLink'
import { SignOutButton } from '@/components/auth/SignOutButton'
import { SectionNav } from '@/components/ui/SectionNav'

const MENU = [
  { href: '/dashboard', label: 'Home', exact: true },
  { href: '/dashboard/aeo', label: 'Prospects' },
  { href: '/dashboard/pulse', label: 'Clients' },
  { href: '/dashboard/panels', label: 'Question libraries' },
  { href: '/dashboard/email', label: 'Outreach' },
  { href: '/dashboard/users', label: 'Users' },
]

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { user } = await requireAdmin()

  return (
    <div className="min-h-screen">
      <RememberAdmin admin />
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href="/dashboard" className="font-bold text-dark">
              BusinessPulse
            </Link>
            <SectionNav label="Admin" items={MENU} variant="menu" />
          </div>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/account" className="whitespace-nowrap text-text-secondary hover:text-dark">
              Customer view
            </Link>
            <span className="hidden text-text-secondary lg:inline">{user.email}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  )
}
