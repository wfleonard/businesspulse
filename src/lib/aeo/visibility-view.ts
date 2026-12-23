import type { AeoRival, AeoSource } from '@/lib/db/schema'
import { ENGINE_LABELS } from './pulse-report'
import { compareCategories } from './report'
import { compareToPrevious, isUsable, mentions } from './visibility'

/**
 * The visibility dashboard's numbers (docs/bp2/bp2-build-plan.md, M3). Pure,
 * so every count is unit-tested, and every count is the length of the same
 * filtered list its link opens: countable means traceable.
 */

export const ENGINE_ORDER = ['openai', 'claude', 'perplexity', 'gemini']

export type AnswerRow = {
  id: string
  engine: string
  category: string
  query: string
  model: string | null
  answer: string | null
  error: string | null
  /** The answer links to the business's site (linksToOwn). */
  ownCited: boolean
  nameMentioned: boolean
  recommended: boolean | null
  recStance: string | null
  recPosition: number | null
  recExcerpt: string | null
  recRivals: string[]
  rivals: AeoRival[]
  sources: AeoSource[]
}

/** One row per question on each assistant, as scoreRun counts them, in reading order. */
export function orderAnswers(rows: AnswerRow[]): AnswerRow[] {
  const seen = new Set<string>()
  return rows
    .filter((r) => {
      const key = `${r.engine}\u0000${r.query}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort(
      (a, b) =>
        compareCategories(a.category, b.category) ||
        a.query.localeCompare(b.query) ||
        ENGINE_ORDER.indexOf(a.engine) - ENGINE_ORDER.indexOf(b.engine)
    )
}

/* ------------------------------ Filters ------------------------------ */

export const SHOWS = ['all', 'mentioned', 'recommended', 'top', 'cited', 'missed', 'unusable'] as const
export type Show = (typeof SHOWS)[number]
export type HostRole = 'cited' | 'recommended' | 'instead'

export type AnswerFilter = {
  show: Show
  engine: string | null
  category: string | null
  host: string | null
  /** How the host appears: linked, recommended, or recommended where the business wasn't. */
  as: HostRole
}

export const NO_FILTER: AnswerFilter = { show: 'all', engine: null, category: null, host: null, as: 'cited' }

type Params = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (typeof v === 'string' && v.length <= 200 ? v : null)

export function engineParam(params: Params): string | null {
  const engine = one(params.engine)
  return engine && ENGINE_ORDER.includes(engine) ? engine : null
}

export function readAnswerFilter(params: Params): AnswerFilter {
  const show = one(params.show)
  const as = one(params.as)
  return {
    show: SHOWS.includes(show as Show) ? (show as Show) : 'all',
    engine: engineParam(params),
    category: one(params.category),
    host: one(params.host)?.toLowerCase() || null,
    as: as === 'recommended' || as === 'instead' ? as : 'cited',
  }
}

export function answersHref(base: string, run: string, filter: Partial<AnswerFilter>): string {
  const q = new URLSearchParams({ run })
  if (filter.show && filter.show !== 'all') q.set('show', filter.show)
  if (filter.engine) q.set('engine', filter.engine)
  if (filter.category) q.set('category', filter.category)
  if (filter.host) {
    q.set('host', filter.host)
    if (filter.as && filter.as !== 'cited') q.set('as', filter.as)
  }
  return `${base}/answers?${q}`
}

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
export function linkedHosts(r: Pick<AnswerRow, 'sources'>): string[] {
  return [...new Set(r.sources.filter((s) => s.cited).map((s) => hostOf(s.url)).filter((h): h is string => Boolean(h)))]
}

/**
 * True when the answer links to one of the business's own sites. Stricter than
 * the panel's own_cited, which also counts a site that only came up in the
 * assistant's search (nearly always the case for Claude, which rarely links).
 */
export function linksToOwn(r: Pick<AnswerRow, 'sources'>, own: readonly string[]): boolean {
  return linkedHosts(r).some((h) => inDomains(h, own))
}

function matchesShow(r: AnswerRow, show: Show): boolean {
  if (show === 'all') return true
  if (show === 'unusable') return !isUsable(r)
  if (!isUsable(r)) return false
  switch (show) {
    case 'mentioned':
      return mentions(r)
    case 'recommended':
      return r.recommended === true
    case 'top':
      return r.recommended === true && r.recPosition !== null && r.recPosition <= 3
    case 'cited':
      return r.ownCited
    case 'missed':
      return !mentions(r) && !r.ownCited
  }
}

function matchesHost(r: AnswerRow, host: string, as: HostRole): boolean {
  if (!isUsable(r)) return false
  if (as === 'cited') return linkedHosts(r).includes(host)
  return r.recRivals.includes(host) && (as === 'recommended' || r.recommended !== true)
}

export function filterAnswers(rows: AnswerRow[], f: AnswerFilter): AnswerRow[] {
  return rows.filter(
    (r) =>
      (!f.engine || r.engine === f.engine) &&
      (!f.category || r.category === f.category) &&
      matchesShow(r, f.show) &&
      (!f.host || matchesHost(r, f.host, f.as))
  )
}

/* ------------------------------ Numbers ------------------------------ */

export type Counts = { usable: number; mentioned: number; recommended: number; top: number; cited: number }

export function countAnswers(rows: AnswerRow[]): Counts {
  const n = (show: Show) => rows.filter((r) => matchesShow(r, show)).length
  return {
    usable: rows.filter(isUsable).length,
    mentioned: n('mentioned'),
    recommended: n('recommended'),
    top: n('top'),
    cited: n('cited'),
  }
}

export function categoryCounts(rows: AnswerRow[]): ({ category: string } & Counts)[] {
  return [...new Set(rows.map((r) => r.category))]
    .sort(compareCategories)
    .map((category) => ({ category, ...countAnswers(rows.filter((r) => r.category === category)) }))
}

export type CompetitorRow = {
  host: string
  /** Usable answers that link to it. */
  cited: number
  /** Usable answers that recommend it. */
  recommended: number
  /** Of those, the ones that don't recommend the business. */
  instead: number
}

const PUBLIC_SECTOR = /\.(gov|mil)$/

/** Other businesses' sites, most recommended first. Directories and reference sites are already left out of rivals. */
export function competitors(rows: AnswerRow[], dismissed: ReadonlySet<string> = new Set()): CompetitorRow[] {
  const usable = rows.filter(isUsable)
  const hosts = new Set(
    usable.flatMap((r) => {
      const linked = new Set(linkedHosts(r))
      return [...r.rivals.map((x) => x.host).filter((h) => linked.has(h)), ...r.recRivals]
    })
  )
  return [...hosts]
    .filter((h) => !dismissed.has(h) && !PUBLIC_SECTOR.test(h))
    .map((host) => ({
      host,
      cited: usable.filter((r) => matchesHost(r, host, 'cited')).length,
      recommended: usable.filter((r) => matchesHost(r, host, 'recommended')).length,
      instead: usable.filter((r) => matchesHost(r, host, 'instead')).length,
    }))
    .sort((a, b) => b.recommended - a.recommended || b.cited - a.cited || a.host.localeCompare(b.host))
}

export type SourceKind = 'yours' | 'directory' | 'reference' | 'other'
export type SourceRow = { host: string; kind: SourceKind; answers: number }

/** Every site the answers link to, most linked first. */
export function citedSources(
  rows: AnswerRow[],
  lists: { own: string[]; directories: string[]; references: string[] }
): SourceRow[] {
  const counts = new Map<string, number>()
  for (const r of rows.filter(isUsable)) for (const h of linkedHosts(r)) counts.set(h, (counts.get(h) ?? 0) + 1)
  const kind = (h: string): SourceKind =>
    inDomains(h, lists.own)
      ? 'yours'
      : inDomains(h, lists.directories)
        ? 'directory'
        : inDomains(h, lists.references) || PUBLIC_SECTOR.test(h)
          ? 'reference'
          : 'other'
  return [...counts.entries()]
    .map(([host, answers]) => ({ host, kind: kind(host), answers }))
    .sort((a, b) => b.answers - a.answers || a.host.localeCompare(b.host))
}

/* ------------------------------- Trend ------------------------------- */

export const RANGES = { '90d': 'Last 90 days', '6m': 'Last 6 months', '12m': 'Last 12 months', all: 'All time' } as const
export type Range = keyof typeof RANGES
const RANGE_DAYS: Record<Range, number> = { '90d': 90, '6m': 183, '12m': 365, all: Number.POSITIVE_INFINITY }

export function rangeParam(params: Params): Range {
  const r = one(params.range)
  return r && Object.hasOwn(RANGES, r) ? (r as Range) : '12m'
}

export type RunRow = {
  id: string
  publicId: string
  status: 'queued' | 'running' | 'done' | 'failed'
  at: Date
  analysisStatus: 'queued' | 'running' | 'done' | 'failed' | null
  cohortKey: string | null
  score: number | null
  usable: number | null
  planned: number | null
}

export type TrendRow = RunRow & { newBaseline: boolean; change: number | null; segment: number }

/**
 * Scored runs, newest first, each compared with the one before it. Segments
 * number the baselines from the oldest, so the chart never joins two that
 * can't be compared. Comparisons use every run; the range only hides rows.
 */
export function trendRows(runs: RunRow[], range: Range, now: Date = new Date()): TrendRow[] {
  const scored = runs.filter((r) => r.cohortKey)
  const compared = compareToPrevious(scored)
  let segment = 0
  const rows: TrendRow[] = new Array(scored.length)
  for (let i = scored.length - 1; i >= 0; i--) {
    if (compared[i].newBaseline) segment++
    rows[i] = { ...scored[i], ...compared[i], segment }
  }
  const since = now.getTime() - RANGE_DAYS[range] * 86_400_000
  return rows.filter((r) => r.at.getTime() >= since)
}

/** Where the newest check stands, when it isn't finished and scored. */
export type LatestState = 'none' | 'running' | 'scoring' | 'failed' | 'ready'

export function latestState(runs: RunRow[]): LatestState {
  const latest = runs[0]
  if (!latest) return 'none'
  if (latest.status === 'queued' || latest.status === 'running') return 'running'
  if (latest.status === 'failed' || latest.analysisStatus === 'failed') return 'failed'
  return latest.cohortKey ? 'ready' : 'scoring'
}

/** "ChatGPT and Gemini": assistants that gave no usable answer at all. */
export function silentEngines(rows: AnswerRow[], engines: string[]): string[] {
  return engines
    .filter((e) => !rows.some((r) => r.engine === e && isUsable(r)))
    .sort((a, b) => ENGINE_ORDER.indexOf(a) - ENGINE_ORDER.indexOf(b))
    .map((e) => ENGINE_LABELS[e] ?? e)
}
