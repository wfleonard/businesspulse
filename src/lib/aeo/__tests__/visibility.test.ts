import { avi, cohortKey, compareToPrevious, components, isUsable, prominence, scoreRun, type ScoredResult } from '../visibility'

function r(engine: string, query: string, category: string, over: Partial<ScoredResult> = {}): ScoredResult {
  return {
    engine,
    category,
    query,
    model: `${engine}-m1`,
    error: null,
    answer: 'an answer',
    nameMentioned: false,
    ownCited: false,
    recommended: false,
    recStance: 'absent',
    recPosition: null,
    ...over,
  }
}

const questions = [
  { q: 'q1', c: 'cost' },
  { q: 'q2', c: 'cost' },
  { q: 'q3', c: 'vendor' },
  { q: 'q4', c: 'vendor' },
  { q: 'q5', c: 'vendor' },
]
const cat = (q: string) => questions.find((x) => x.q === q)!.c

// A run checked by hand: two assistants, five questions each.
const claude = [
  r('claude', 'q1', cat('q1'), { recommended: true, recStance: 'recommended', recPosition: 1, nameMentioned: true, ownCited: true }),
  r('claude', 'q2', cat('q2'), { recommended: true, recStance: 'recommended', recPosition: 3 }),
  r('claude', 'q3', cat('q3'), { recStance: 'positive', nameMentioned: true }),
  r('claude', 'q4', cat('q4'), { ownCited: true }),
  r('claude', 'q5', cat('q5')),
]
const openai = [
  r('openai', 'q1', cat('q1'), { recommended: true, recStance: 'recommended', recPosition: null }),
  r('openai', 'q2', cat('q2'), { recStance: 'neutral' }),
  r('openai', 'q3', cat('q3')),
  r('openai', 'q4', cat('q4')),
  r('openai', 'q5', cat('q5'), { recommended: true, recStance: 'recommended', recPosition: 2, ownCited: true }),
]

describe('prominence', () => {
  it('scores first place, second or third, and later or positive mentions', () => {
    expect(prominence(claude[0])).toBe(100)
    expect(prominence(claude[1])).toBe(60)
    expect(prominence(openai[4])).toBe(60)
    expect(prominence(openai[0])).toBe(30)
    expect(prominence(claude[2])).toBe(30)
    expect(prominence(openai[1])).toBe(0)
    expect(prominence(r('x', 'q', 'c', { recommended: true, recStance: 'recommended', recPosition: 7 }))).toBe(30)
  })
})

describe('isUsable', () => {
  it('needs an answer with no error that the recommendation pass has read', () => {
    expect(isUsable(claude[0])).toBe(true)
    expect(isUsable(r('x', 'q', 'c', { error: 'timeout' }))).toBe(false)
    expect(isUsable(r('x', 'q', 'c', { answer: '  ' }))).toBe(false)
    expect(isUsable(r('x', 'q', 'c', { recommended: null }))).toBe(false)
  })
})

describe('scoreRun', () => {
  it('matches the hand-checked run', () => {
    const slices = scoreRun({ results: [...claude, ...openai], questions, engines: ['openai', 'claude'] })
    const overall = slices.find((s) => s.slice === 'overall')!
    // claude: M 60, R 40, C 40, P 38. openai: M 60, R 40, C 20, P 18. Each assistant counts equally.
    expect(overall.components).toEqual({ m: 60, r: 40, c: 30, p: 28 })
    // 0.33·60 + 0.28·40 + 0.22·30 + 0.17·28 = 19.8 + 11.2 + 6.6 + 4.76
    expect(overall.score).toBe(42.4)
    expect(overall.usable).toBe(10)
    expect(overall.planned).toBe(10)
    expect(slices.map((s) => s.slice)).toEqual(['overall', 'engine:claude', 'engine:openai', 'category:cost', 'category:vendor'])
  })

  it('gives a slice no score below 10 usable answers, but keeps its components', () => {
    const slices = scoreRun({ results: [...claude, ...openai], questions, engines: ['openai', 'claude'] })
    const c = slices.find((s) => s.slice === 'engine:claude')!
    expect(c.score).toBeNull()
    expect(c.components).toEqual({ m: 60, r: 40, c: 40, p: 38 })
    expect(c.usable).toBe(5)
    expect(c.planned).toBe(5)
  })

  it('gives no score below 70% coverage', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ q: `q${i}`, c: 'cost' }))
    const results = many.slice(0, 13).map((q) => r('claude', q.q, 'cost', { recommended: true, recStance: 'recommended', recPosition: 1 }))
    const [overall] = scoreRun({ results, questions: many, engines: ['claude'] })
    expect(overall.usable).toBe(13)
    expect(overall.score).toBeNull()
    const [enough] = scoreRun({ results: [...results, r('claude', 'q13', 'cost')], questions: many, engines: ['claude'] })
    expect(enough.score).toBe(avi(enough.components!))
  })

  it('counts a failed or unread answer as planned but not usable', () => {
    const withError = [...claude, ...openai.map((x) => (x.query === 'q3' ? { ...x, error: 'timeout' } : x))]
    const [overall] = scoreRun({ results: withError, questions, engines: ['openai', 'claude'] })
    expect(overall.usable).toBe(9)
    expect(overall.score).toBeNull()
  })

  it('counts a repeated answer once', () => {
    const [overall] = scoreRun({ results: [...claude, ...openai, claude[0]], questions, engines: ['claude', 'openai'] })
    expect(overall.usable).toBe(10)
  })

  it('distinguishes a valid zero from missing data', () => {
    const zeros = questions.flatMap((q) => ['claude', 'openai'].map((e) => r(e, q.q, q.c)))
    const [overall] = scoreRun({ results: zeros, questions, engines: ['claude', 'openai'] })
    expect(overall.score).toBe(0)
    const [empty] = scoreRun({ results: [], questions, engines: ['claude', 'openai'] })
    expect(empty.score).toBeNull()
    expect(empty.components).toBeNull()
  })
})

describe('components', () => {
  it('weighs each assistant equally', () => {
    const a = Array.from({ length: 4 }, (_, i) => r('a', `q${i}`, 'c', { ownCited: true }))
    const b = [r('b', 'q0', 'c')]
    expect(components([...a, ...b])!.c).toBe(50)
  })
})

describe('cohortKey', () => {
  const base = {
    panelId: 'p1',
    questions: ['q1', 'q2'],
    results: [...claude, ...openai],
    engines: ['claude', 'openai'],
    extractorVersion: 'rec-v1',
  }

  it('ignores order', () => {
    expect(cohortKey(base)).toBe(cohortKey({ ...base, questions: ['q2', 'q1'], engines: ['openai', 'claude'], results: [...openai, ...claude] }))
  })

  it('changes with the panel, the questions, a model, or the extractor', () => {
    const key = cohortKey(base)
    expect(cohortKey({ ...base, panelId: 'p2' })).not.toBe(key)
    expect(cohortKey({ ...base, questions: ['q1'] })).not.toBe(key)
    expect(cohortKey({ ...base, results: [...claude, ...openai.map((x) => ({ ...x, model: 'openai-m2' }))] })).not.toBe(key)
    expect(cohortKey({ ...base, extractorVersion: 'rec-v2' })).not.toBe(key)
  })
})

describe('compareToPrevious', () => {
  it('shows change within a cohort and marks a new baseline', () => {
    const out = compareToPrevious([
      { cohortKey: 'B', score: 50 },
      { cohortKey: 'B', score: null },
      { cohortKey: 'B', score: 45.5 },
      { cohortKey: 'A', score: 70 },
      { cohortKey: null, score: null },
      { cohortKey: 'A', score: 60 },
    ])
    expect(out[0]).toEqual({ newBaseline: false, change: 4.5 })
    expect(out[1]).toEqual({ newBaseline: false, change: null })
    expect(out[2]).toEqual({ newBaseline: true, change: null })
    expect(out[3]).toEqual({ newBaseline: false, change: 10 })
    expect(out[4]).toEqual({ newBaseline: false, change: null })
    expect(out[5]).toEqual({ newBaseline: false, change: null })
  })
})
