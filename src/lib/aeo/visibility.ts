import { createHash } from 'crypto'

/**
 * AVI v1 (docs/bp2/bp2-build-plan.md D4): 0.33 Mentions + 0.28 Recommendations
 * + 0.22 Citations + 0.17 Prominence, each 0–100. Pure, so a run can be
 * re-scored from its stored answers at any time.
 */

export const SCORE_VERSION = 'avi-v1'
export const WEIGHTS = { m: 0.33, r: 0.28, c: 0.22, p: 0.17 } as const
/** A slice is scored only with at least this many usable answers... */
export const MIN_USABLE = 10
/** ...and at least this share of the answers it planned. */
export const MIN_COVERAGE = 0.7

export type ScoredResult = {
  engine: string
  category: string
  query: string
  model: string | null
  error: string | null
  answer: string | null
  nameMentioned: boolean
  ownCited: boolean
  recommended: boolean | null
  recStance: string | null
  recPosition: number | null
}

export type Components = { m: number; r: number; c: number; p: number }

export type SliceScore = {
  slice: string
  components: Components | null
  /** Null when the slice has too little usable data. */
  score: number | null
  usable: number
  planned: number
}

/** An answer counts once it came back and the recommendation pass has read it. */
export function isUsable(r: ScoredResult): boolean {
  return !r.error && Boolean(r.answer?.trim()) && r.recommended !== null
}

export function mentions(r: ScoredResult): boolean {
  return r.nameMentioned || r.recommended === true || (r.recStance !== null && r.recStance !== 'absent')
}

/** 100 for first place, 60 for second or third, 30 for a later or unplaced recommendation or a positive mention. */
export function prominence(r: ScoredResult): number {
  if (r.recommended) {
    if (r.recPosition === 1) return 100
    if (r.recPosition === 2 || r.recPosition === 3) return 60
    return 30
  }
  return r.recStance === 'positive' ? 30 : 0
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** Each assistant counts equally, however many of its answers were usable. */
export function components(usable: ScoredResult[]): Components | null {
  if (usable.length === 0) return null
  const byEngine = new Map<string, ScoredResult[]>()
  for (const r of usable) byEngine.set(r.engine, [...(byEngine.get(r.engine) ?? []), r])
  const per = [...byEngine.values()].map((rows) => ({
    m: mean(rows.map((r) => (mentions(r) ? 100 : 0))),
    r: mean(rows.map((r) => (r.recommended ? 100 : 0))),
    c: mean(rows.map((r) => (r.ownCited ? 100 : 0))),
    p: mean(rows.map(prominence)),
  }))
  return {
    m: round1(mean(per.map((x) => x.m))),
    r: round1(mean(per.map((x) => x.r))),
    c: round1(mean(per.map((x) => x.c))),
    p: round1(mean(per.map((x) => x.p))),
  }
}

export function avi(c: Components): number {
  return round1(WEIGHTS.m * c.m + WEIGHTS.r * c.r + WEIGHTS.c * c.c + WEIGHTS.p * c.p)
}

export function enoughData(usable: number, planned: number): boolean {
  return planned > 0 && usable >= MIN_USABLE && usable / planned >= MIN_COVERAGE
}

function scoreSlice(slice: string, rows: ScoredResult[], planned: number): SliceScore {
  const usable = rows.filter(isUsable)
  const c = components(usable)
  return {
    slice,
    components: c,
    score: c && enoughData(usable.length, planned) ? avi(c) : null,
    usable: usable.length,
    planned,
  }
}

/**
 * Scores for one run: overall, each assistant, and each question type.
 * planned is what the run set out to ask: the baseline questions on every
 * assistant. A repeated (engine, question) pair counts once.
 */
export function scoreRun(input: {
  results: ScoredResult[]
  questions: { q: string; c: string }[]
  engines: string[]
}): SliceScore[] {
  const seen = new Set<string>()
  const results = input.results.filter((r) => {
    const key = `${r.engine}\u0000${r.query}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const engines = [...new Set(input.engines)].sort()
  const n = input.questions.length
  const out: SliceScore[] = [scoreSlice('overall', results, n * engines.length)]
  for (const engine of engines) {
    out.push(scoreSlice(`engine:${engine}`, results.filter((r) => r.engine === engine), n))
  }
  const categories = [...new Set(input.questions.map((q) => q.c))].sort()
  for (const category of categories) {
    const count = input.questions.filter((q) => q.c === category).length
    out.push(scoreSlice(`category:${category}`, results.filter((r) => r.category === category), count * engines.length))
  }
  return out
}

/**
 * What makes two runs comparable: the panel version, the questions asked,
 * the assistants and their models, and the extractor and score versions. A
 * change starts a new baseline instead of showing as a jump.
 */
export function cohortKey(input: {
  panelId: string | null
  questions: string[]
  results: Pick<ScoredResult, 'engine' | 'model'>[]
  engines: string[]
  extractorVersion: string
}): string {
  const models = [...new Set(input.engines)].sort().map((engine) => {
    const counts = new Map<string, number>()
    for (const r of input.results) if (r.engine === engine && r.model) counts.set(r.model, (counts.get(r.model) ?? 0) + 1)
    const model = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? '?'
    return `${engine}=${model}`
  })
  const basis = JSON.stringify({
    panel: input.panelId ?? '',
    questions: [...input.questions].sort(),
    models,
    extractor: input.extractorVersion,
    score: SCORE_VERSION,
  })
  return createHash('sha256').update(basis).digest('hex').slice(0, 16)
}

/**
 * For runs listed newest first: whether each starts a new baseline (its cohort
 * differs from the run before it), and its change from the latest earlier run
 * in the same cohort. Runs without scores are passed over.
 */
export function compareToPrevious(
  runs: { cohortKey: string | null; score: number | null }[]
): { newBaseline: boolean; change: number | null }[] {
  return runs.map((run, i) => {
    if (!run.cohortKey) return { newBaseline: false, change: null }
    const older = runs.slice(i + 1).filter((r) => r.cohortKey)
    const newBaseline = older.length > 0 && older[0].cohortKey !== run.cohortKey
    const previous = older.find((r) => r.cohortKey === run.cohortKey && r.score !== null)
    const change = run.score !== null && previous ? round1(run.score - (previous.score as number)) : null
    return { newBaseline, change }
  })
}
