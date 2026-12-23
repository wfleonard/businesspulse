'use client'

import { useEffect, useSyncExternalStore } from 'react'
import Link from 'next/link'

/**
 * Public pages are cached and don't look up the session, so the browser
 * remembers that an admin signed in here. It only decides whether the link
 * shows: every dashboard page checks the role on the server.
 */
const KEY = 'bp-admin'

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function rememberAdmin(admin: boolean): void {
  try {
    if (admin) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // Storage is off: the link just doesn't show on public pages.
  }
}

/** For signed-in pages, which know the role. Renders nothing. */
export function RememberAdmin({ admin }: { admin: boolean }) {
  useEffect(() => rememberAdmin(admin), [admin])
  return null
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange)
  return () => window.removeEventListener('storage', onChange)
}

/** The Dashboard link for admins. Pass `admin` where the page knows the role. */
export function DashboardLink({ admin, className }: { admin?: boolean; className?: string }) {
  const remembered = useSyncExternalStore(subscribe, read, () => false)
  return (
    <>
      {admin !== undefined && <RememberAdmin admin={admin} />}
      {(admin ?? remembered) && (
        <Link href="/dashboard" className={className}>
          Dashboard
        </Link>
      )}
    </>
  )
}
