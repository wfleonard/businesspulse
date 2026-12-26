export type NavItem = {
  href: string
  label: string
  /** Match this page only, not the pages below it. */
  exact?: boolean
  /** Other sections that belong to this item. */
  also?: string[]
  /** Shown beside the label when above zero. */
  count?: number
}

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`)

/** The item for the page being shown: the most specific match, or null. */
export function currentItem<T extends NavItem>(items: T[], path: string): T | null {
  let best: { item: T; length: number } | null = null
  for (const item of items) {
    const matches = [item.exact ? (path === item.href ? item.href : null) : under(path, item.href) ? item.href : null]
    for (const other of item.also ?? []) if (under(path, other)) matches.push(other)
    for (const match of matches) if (match && match.length > (best?.length ?? 0)) best = { item, length: match.length }
  }
  return best?.item ?? null
}
