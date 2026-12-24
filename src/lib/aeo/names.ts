/**
 * Whether an answer names the business. The panel does this as answers come in
 * (panel/src/Job.php analyzerProfile, Analyzer.php namedIn); this is the same
 * rule for scoring saved answers again after the business's names change.
 */

const LEGAL_SUFFIX =
  /[\s,]+(l\.?l\.?c\.?|inc\.?|incorporated|corp\.?|corporation|ltd\.?|limited|p\.?l\.?l\.?c\.?|l\.?l\.?p\.?|l\.?p\.?|p\.?c\.?)$/i

/** The business's names: the ones it gave, its full name, and that name without "LLC" or "Inc." */
export function businessNames(name: string, aliases: readonly string[]): string[] {
  const full = name.trim()
  const base = full.replace(LEGAL_SUFFIX, '').trim()
  return [...new Set([...aliases.map((a) => a.trim()), full, ...(base !== full && base.length >= 4 ? [base] : [])])].filter(Boolean)
}

/**
 * A name of three characters or fewer means many things ("CTI" is also cyber
 * threat intelligence), so it counts only when the answer links to the business.
 */
export function namedIn(answer: string, names: readonly string[], linked: boolean): boolean {
  return names.some((name) => {
    if (name.length <= 3 && !linked) return false
    const pattern = name.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&').replace(/\s+/g, '\\s+')
    return new RegExp(`\\b${pattern}\\b`, 'i').test(answer)
  })
}
