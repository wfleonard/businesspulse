import { AccountHeader } from '@/components/account/AccountHeader'
import { getBusiness } from '@/lib/account/business'
import { canSeeVisibility } from '@/lib/aeo/monitor-schedule'
import { hasMonitoring } from '@/lib/aeo/visibility-data'
import { isAdmin, requireSession } from '@/lib/session'

/** The customer's own header on every account page. Each page checks the session and what it owns itself too. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession()
  const { user } = session
  const admin = isAdmin(session)
  const owned = canSeeVisibility(admin) ? await getBusiness(user.id) : null
  const visibility = owned ? await hasMonitoring(owned.id) : false

  return (
    <div className="flex min-h-screen flex-col">
      <AccountHeader admin={admin} visibility={visibility} />
      {children}
    </div>
  )
}
