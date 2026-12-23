/** @jest-environment node */
jest.mock('server-only', () => ({}))
process.env.DATABASE_URL ??= 'postgres://test:test@localhost:5432/test'

import { linksToOwn } from '../links'
import { canSeeVisibility } from '../monitor-schedule'
import { monitorRunQuery, competitorSchema } from '../visibility-data'
import {
  answersHref,
  categoryCounts,
  citedSources,
  competitors,
  countAnswers,
  filterAnswers,
  latestState,
  NO_FILTER,
  orderAnswers,
  readAnswerFilter,
  silentEngines,
  trendRows,
  type AnswerRow,
  type RunRow,
} from '../visibility-view'

let n = 0
function answer(over: Partial<AnswerRow> = {}): AnswerRow {
  n++
  return {
    id: `a${n}`,
    engine: 'openai',
    category: 'cost',
    query: `question ${n}`,
    model: 'm',
    answer: 'An answer.',
    error: null,
    ownCited: false,
    nameMentioned: false,
    recommended: false,
    recStance: 'absent',
    recPosition: null,
    recExcerpt: null,
    recRivals: [],
    rivals: [],
    sources: [],
    ...over,
  }
}
const src = (host: string, cited = true) => ({ url: `https://www.${host}/page`, title: '', cited })
const rival = (host: string, cited = true) => ({ host, title: '', cited })

const rows = [
  answer({ recommended: true, recStance: 'recommended', recPosition: 1, ownCited: true, sources: [src('mine.com'), src('rival.com')], rivals: [rival('rival.com')], recRivals: ['rival.com'] }),
  answer({ engine: 'claude', recommended: true, recStance: 'recommended', recPosition: 5, category: 'service-geo' }),
  answer({ recStance: 'neutral', sources: [src('rival.com'), src('yelp.com')], rivals: [rival('rival.com')], recRivals: ['rival.com'] }),
  answer({ sources: [src('found-only.com', false), src('state.nj.gov')], rivals: [rival('found-only.com', false), rival('state.nj.gov')] }),
  // Not usable: failed, and never read. Neither may count anywhere.
  answer({ error: 'HTTP 500', answer: null, recommended: null, recStance: null }),
  answer({ recommended: null, recStance: null, nameMentioned: true, ownCited: true, sources: [src('rival.com')], rivals: [rival('rival.com')] }),
]

describe('counts', () => {
  it('count usable answers only', () => {
    expect(countAnswers(rows)).toEqual({ usable: 4, mentioned: 3, recommended: 2, top: 1, cited: 1 })
  })

  it('every count is the length of the list its link opens', () => {
    const follow = (filter: Parameters<typeof answersHref>[2]) => {
      const url = new URL(answersHref('/x', 'run1', filter), 'https://test')
      return filterAnswers(rows, readAnswerFilter(Object.fromEntries(url.searchParams))).length
    }
    const c = countAnswers(rows)
    for (const show of ['mentioned', 'recommended', 'top', 'cited'] as const) expect(follow({ show })).toBe(c[show])
    for (const cat of categoryCounts(rows)) {
      for (const show of ['mentioned', 'recommended', 'cited'] as const) expect(follow({ show, category: cat.category })).toBe(cat[show])
    }
    for (const r of competitors(rows)) {
      expect(follow({ host: r.host, as: 'recommended' })).toBe(r.recommended)
      expect(follow({ host: r.host, as: 'instead' })).toBe(r.instead)
      expect(follow({ host: r.host, as: 'cited' })).toBe(r.cited)
    }
    for (const s of citedSources(rows, { own: ['mine.com'], directories: [], references: [] })) expect(follow({ host: s.host })).toBe(s.answers)
    expect(follow({ show: 'unusable' })).toBe(2)
  })
})

describe('competitors', () => {
  it('counts links and recommendations, leaving out public-sector sites and sites only found in search', () => {
    expect(competitors(rows)).toEqual([{ host: 'rival.com', cited: 2, recommended: 2, instead: 1 }])
  })

  it('leaves out removed sites', () => {
    expect(competitors(rows, new Set(['rival.com']))).toEqual([])
  })
})

describe('cited sources', () => {
  it('labels each site and matches subdomains', () => {
    const kinds = citedSources([answer({ sources: [src('shop.mine.com'), src('m.yelp.com'), src('energy.gov'), src('blog.com')] })], {
      own: ['mine.com'],
      directories: ['yelp.com'],
      references: [],
    })
    expect(Object.fromEntries(kinds.map((k) => [k.host, k.kind]))).toEqual({
      'shop.mine.com': 'yours',
      'm.yelp.com': 'directory',
      'energy.gov': 'reference',
      'blog.com': 'other',
    })
  })

  it('counts the business as linked only when the answer links to it', () => {
    expect(linksToOwn({ sources: [src('mine.com', false)] }, ['mine.com'])).toBe(false)
    expect(linksToOwn({ sources: [src('shop.mine.com')] }, ['mine.com'])).toBe(true)
    expect(linksToOwn({ sources: [src('notmine.com'), { url: 'not a url', title: '', cited: true }] }, ['mine.com'])).toBe(false)
  })
})

describe('filters from the URL', () => {
  it('ignores anything unknown', () => {
    expect(readAnswerFilter({ show: 'bogus', engine: 'grok', as: 'x', category: ['a', 'b'] })).toEqual(NO_FILTER)
  })

  it('keeps one row per question on each assistant', () => {
    const twice = [answer({ query: 'q' }), answer({ query: 'q' }), answer({ query: 'q', engine: 'claude' })]
    expect(orderAnswers(twice)).toHaveLength(2)
  })
})

describe('trend', () => {
  const run = (day: string, cohortKey: string | null, score: number | null, over: Partial<RunRow> = {}): RunRow => ({
    id: day,
    publicId: day,
    status: 'done',
    at: new Date(`${day}T12:00:00Z`),
    analysisStatus: 'done',
    cohortKey,
    score,
    usable: 100,
    planned: 100,
    ...over,
  })
  const runs = [run('2026-12-21', 'b', 50), run('2026-12-14', 'b', 40), run('2026-09-01', 'a', 90), run('2026-08-25', 'a', 80)]
  const now = new Date('2026-12-23T00:00:00Z')

  it('never compares or joins across a new baseline', () => {
    expect(trendRows(runs, 'all', now).map((r) => [r.score, r.change, r.newBaseline, r.segment])).toEqual([
      [50, 10, false, 1],
      [40, null, true, 1],
      [90, 10, false, 0],
      [80, null, false, 0],
    ])
  })

  it('still marks the baseline when the range hides the run before it', () => {
    const recent = trendRows(runs, '90d', now)
    expect(recent.map((r) => r.id)).toEqual(['2026-12-21', '2026-12-14'])
    expect(recent[1].newBaseline).toBe(true)
  })

  it('reads the newest check’s state', () => {
    expect(latestState([])).toBe('none')
    expect(latestState([run('2026-12-22', null, null, { status: 'running', analysisStatus: null }), ...runs])).toBe('running')
    expect(latestState([run('2026-12-22', null, null, { analysisStatus: 'queued' }), ...runs])).toBe('scoring')
    expect(latestState([run('2026-12-22', null, null, { status: 'failed', analysisStatus: null }), ...runs])).toBe('failed')
    expect(latestState([run('2026-12-22', null, null, { analysisStatus: 'failed' })])).toBe('failed')
    // Scored but too little data is ready: the page says "Not enough data".
    expect(latestState([run('2026-12-22', 'b', null)])).toBe('ready')
  })
})

it('names assistants with no usable answer', () => {
  expect(silentEngines(rows, ['gemini', 'openai', 'claude'])).toEqual(['Gemini'])
})

it('opens to admins during the beta and to everyone at launch', () => {
  expect([canSeeVisibility(true, 'off'), canSeeVisibility(true, 'admin'), canSeeVisibility(false, 'admin'), canSeeVisibility(false, 'on')]).toEqual([
    false,
    true,
    false,
    true,
  ])
})

it('looks a run up only within the business', () => {
  const { sql, params } = monitorRunQuery('b-1', 'pub-1').toSQL()
  expect(sql).toContain('"aeo_run"."business_id" = $1')
  expect(params).toEqual(expect.arrayContaining(['b-1', 'pub-1', 'monitor', 'done']))
})

it('accepts only a plain host to remove', () => {
  expect(competitorSchema.safeParse({ host: 'Rival.com', intent: 'dismiss' }).data).toEqual({ host: 'rival.com', intent: 'dismiss' })
  expect(competitorSchema.safeParse({ host: 'rival.com/<script>', intent: 'dismiss' }).success).toBe(false)
})
