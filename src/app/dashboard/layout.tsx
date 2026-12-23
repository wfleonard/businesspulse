import Link from 'next/link'
import { requireAdmin } from '@/lib/session'
import { RememberAdmin } from '@/components/site/DashboardLink'
import { SignOutButton } from '@/components/auth/SignOutButton'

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
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="font-bold text-dark">
              BusinessPulse
            </Link>
            <nav className="flex items-center gap-4 text-sm text-text-secondary">
              <Link href="/dashboard" className="hover:text-dark">
                Dashboard
              </Link>
              <Link href="/dashboard/aeo" className="hover:text-dark">
                Leads
              </Link>
              <Link href="/dashboard/pulse" className="hover:text-dark">
                Pulse
              </Link>
              <Link href="/dashboard/panels" className="hover:text-dark">
                Panels
              </Link>
              <Link href="/dashboard/email" className="hover:text-dark">
                Email
              </Link>
              <Link href="/dashboard/users" className="hover:text-dark">
                Users
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/account" className="text-text-secondary hover:text-dark">
              Your account
            </Link>
            <span className="text-text-secondary">{user.email}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  )
}
