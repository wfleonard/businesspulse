import type { AeoSource } from '@/lib/db/schema'

/** Which sites an answer links to. */

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return null
  }
}

export function inDomains(host: string, domains: readonly string[]): boolean {
  return domains.some((d) => host === d || host.endsWith(`.${d}`))
}

/** Sites the answer links to. */
export function linkedHosts(r: { sources: AeoSource[] }): string[] {
  return [...new Set(r.sources.filter((s) => s.cited).map((s) => hostOf(s.url)).filter((h): h is string => Boolean(h)))]
}

/**
 * True when the answer links to one of the business's own sites. The panel's
 * own_cited means the same from December 23, 2026; before that it also counted
 * a site that only came up in the assistant's search.
 */
export function linksToOwn(r: { sources: AeoSource[] }, own: readonly string[]): boolean {
  return linkedHosts(r).some((h) => inDomains(h, own))
}
