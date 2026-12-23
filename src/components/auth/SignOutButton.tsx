'use client'

import { useRouter } from 'next/navigation'
import { signOut } from '@/lib/auth-client'
import { rememberAdmin } from '@/components/site/DashboardLink'
import { Button } from '@/components/ui/Button'

export function SignOutButton() {
  const router = useRouter()
  return (
    <Button
      variant="ghost"
      className="px-2 py-1"
      onClick={async () => {
        await signOut()
        rememberAdmin(false)
        router.push('/login')
        router.refresh()
      }}
    >
      Sign out
    </Button>
  )
}
