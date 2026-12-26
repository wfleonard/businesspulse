/**
 * What is waiting for the admin, for the home page. Pure:
 * `attention-data.ts` loads the facts with the same queries the linked pages
 * use, so a count here always matches the page it opens.
 */

import type { StatusFacts } from './business-status'

export type Business = { id: string; name: string }

export type AttentionFacts = {
  accessRequests: number
  scanRequests: number
  fixesToQuote: number
  fixesToStart: number
  businesses: StatusFacts[]
  /** Checks and reports that failed in the last week, canceled ones left out. */
  failedRuns: Business[]
}

export type AttentionItem = {
  key: string
  count: number
  label: string
  /** Where to act, when one page covers the whole row. */
  href?: string
  /** One link for each business, when each has its own page. */
  links?: { label: string; href: string }[]
}

const page = (b: Business, path: string) => ({ label: b.name, href: `/dashboard/pulse/${b.id}${path}` })

/** One link for each business, with a count when it has several. */
function grouped(rows: Business[], path: string) {
  const byId = new Map<string, { business: Business; n: number }>()
  for (const b of rows) byId.set(b.id, { business: b, n: (byId.get(b.id)?.n ?? 0) + 1 })
  return [...byId.values()].map(({ business, n }) => {
    const link = page(business, path)
    return n > 1 ? { ...link, label: `${link.label} (${n})` } : link
  })
}

/** Every row with something waiting, in the order to deal with them. */
export function attentionItems(f: AttentionFacts): AttentionItem[] {
  const one = (count: number, singular: string, plural: string) => (count === 1 ? singular : plural)
  const unconfirmed = f.businesses.filter((b) => b.briefStatus === 'ready')
  const drafts = f.businesses.filter((b) => b.draftWaiting)
  const unshared = f.businesses.filter((b) => b.monitoring && b.hasLogin && b.fixReport?.status === 'ready' && !b.fixReport.shared)

  const items: AttentionItem[] = [
    {
      key: 'fix-start',
      count: f.fixesToStart,
      label: one(f.fixesToStart, 'paid fix to start', 'paid fixes to start'),
      href: '/dashboard/pulse/fixes',
    },
    {
      key: 'fix-quote',
      count: f.fixesToQuote,
      label: one(f.fixesToQuote, 'fix request to quote', 'fix requests to quote'),
      href: '/dashboard/pulse/fixes',
    },
    {
      key: 'scan',
      count: f.scanRequests,
      label: one(f.scanRequests, 'scan request waiting for a snapshot', 'scan requests waiting for a snapshot'),
      href: '/dashboard/aeo',
    },
    {
      key: 'access',
      count: f.accessRequests,
      label: one(f.accessRequests, 'access request waiting', 'access requests waiting'),
      href: '/dashboard/users',
    },
    {
      key: 'failed',
      count: f.failedRuns.length,
      label: one(f.failedRuns.length, 'check or report failed in the last 7 days', 'checks or reports failed in the last 7 days'),
      links: grouped(f.failedRuns, '/checks'),
    },
    {
      key: 'profile',
      count: unconfirmed.length,
      label: one(unconfirmed.length, 'business profile not confirmed', 'business profiles not confirmed'),
      links: unconfirmed.map((b) => page(b, '/brief')),
    },
    {
      key: 'questions',
      count: drafts.length,
      label: one(drafts.length, 'question draft waiting for approval', 'question drafts waiting for approval'),
      links: drafts.map((b) => page(b, '/questions')),
    },
    {
      key: 'share',
      count: unshared.length,
      label: one(unshared.length, 'fix report not shared', 'fix reports not shared'),
      links: unshared.map((b) => ({ label: b.name, href: `/dashboard/pulse/report/${b.fixReport!.publicId}` })),
    },
  ]
  return items.filter((i) => i.count > 0)
}
