/** @jest-environment node */
import { buildRecommendUserContent, excerptInAnswer, extractRecommendation, RecommendError, validateExtraction, type RecommendCall } from '../recommend'

const answer = `Here are a few options in Springfield:

1. **Acme Plumbing** – fast and affordable.
2. **Primo Pipes** — family-owned, with “same-day” service. I'd recommend calling them first.
3. Other local plumbers.`

describe('excerptInAnswer', () => {
  it('allows for markdown, dashes, quotes, and whitespace', () => {
    expect(excerptInAnswer('2. Primo Pipes - family-owned, with "same-day" service.', answer)).toBe(true)
    expect(excerptInAnswer("I'd recommend   calling them first.", answer)).toBe(true)
  })

  it('rejects text that is not in the answer, and very short quotes', () => {
    expect(excerptInAnswer('Primo Pipes is the best in the state', answer)).toBe(false)
    expect(excerptInAnswer('Primo', answer)).toBe(false)
  })
})

describe('validateExtraction', () => {
  it('keeps a quoted recommendation with its place', () => {
    expect(
      validateExtraction({ stance: 'recommended', position: 2, excerpt: "I'd recommend calling them first.", other_sites: [] }, answer)
    ).toEqual({ stance: 'recommended', recommended: true, position: 2, excerpt: "I'd recommend calling them first.", rivals: [] })
  })

  it('treats a claim without a matching quote as absent', () => {
    expect(validateExtraction({ stance: 'recommended', position: 1, excerpt: 'Primo Pipes is the top choice.', other_sites: [] }, answer)).toEqual({
      stance: 'absent',
      recommended: false,
      position: null,
      excerpt: null,
      rivals: [],
    })
    expect(validateExtraction({ stance: 'positive', position: null, excerpt: null, other_sites: [] }, answer).stance).toBe('absent')
  })

  it('drops a place for anything but a recommendation, and impossible places', () => {
    expect(validateExtraction({ stance: 'neutral', position: 2, excerpt: '2. **Primo Pipes**', other_sites: [] }, answer).position).toBeNull()
    expect(validateExtraction({ stance: 'recommended', position: 0, excerpt: '2. **Primo Pipes**', other_sites: [] }, answer).position).toBeNull()
  })
})

describe('recommended competitors', () => {
  const site = (host: string, name: string, role: 'option' | 'source' | 'warned' = 'option') => ({ host, name, role })
  const rivals = (...other_sites: ReturnType<typeof site>[]) =>
    validateExtraction({ stance: 'absent', position: null, excerpt: null, other_sites }, answer, ['acmeplumbing.com', 'yelp.com']).rivals

  it('are kept when the business itself is absent', () => {
    expect(rivals(site('AcmePlumbing.com', 'Acme Plumbing'))).toEqual(['acmeplumbing.com'])
  })

  it('must be on the list, named in the answer, and offered as an option', () => {
    expect(rivals(site('invented.com', 'Acme Plumbing'))).toEqual([])
    expect(rivals(site('yelp.com', 'Yelp'))).toEqual([])
    expect(rivals(site('acmeplumbing.com', ''))).toEqual([])
    expect(rivals(site('acmeplumbing.com', 'Acme Plumbing', 'source'))).toEqual([])
    expect(rivals(site('acmeplumbing.com', 'Acme Plumbing', 'warned'))).toEqual([])
  })
})

describe('extractRecommendation', () => {
  const input = { businessName: 'Primo Pipes', domains: ['primopipes.com'], question: 'Who fixes leaks?', answer, rivals: [{ host: 'acmeplumbing.com', title: 'Acme\nPlumbing' }, { host: 'yelp.com', title: '' }] }
  const reply = (text: string | null, stopReason = 'end_turn'): RecommendCall =>
    async ({ model }) => ({ text, stopReason, inputTokens: 1000, outputTokens: 100, model })

  it('parses, validates, and prices the call', async () => {
    const out = await extractRecommendation(input, {
      model: 'claude-haiku-5-5',
      call: reply(JSON.stringify({ stance: 'recommended', position: 2, excerpt: "I'd recommend calling them first.", other_sites: [{ host: 'acmeplumbing.com', name: 'Acme Plumbing', role: 'option' }, { host: 'made-up.com', name: 'Acme Plumbing', role: 'option' }] })),
    })
    expect(out.extraction.recommended).toBe(true)
    expect(out.extraction.position).toBe(2)
    // Only sites it was given count.
    expect(out.extraction.rivals).toEqual(['acmeplumbing.com'])
    expect(out.costUsd).toBeCloseTo((1000 * 0.1 + 100 * 0.5) / 1_000_000)
  })

  it('fails on a refusal, a cut-off, or bad JSON, keeping the cost', async () => {
    await expect(extractRecommendation(input, { call: reply(null, 'refusal') })).rejects.toBeInstanceOf(RecommendError)
    await expect(extractRecommendation(input, { call: reply('{"stance":', 'max_tokens') })).rejects.toThrow('cut off')
    const err = await extractRecommendation(input, { model: 'claude-haiku-5-5', call: reply('not json') }).catch((e) => e)
    expect(err).toBeInstanceOf(RecommendError)
    expect(err.costUsd).toBeGreaterThan(0)
  })

  it('sends the answer as data, with the business and its sites', () => {
    const text = buildRecommendUserContent(input)
    expect(text).toContain('Business: Primo Pipes')
    expect(text).toContain('primopipes.com')
    expect(text).toContain('Other sites: acmeplumbing.com (Acme Plumbing); yelp.com')
    expect(text).toContain(`<answer>\n${answer}\n</answer>`)
  })
})

describe('other names', () => {
  const base = { businessName: 'Commercium Technology Inc', domains: ['cticorp.com'], question: 'q', answer: 'a' }

  it('are given to the model only when the business has some', () => {
    expect(buildRecommendUserContent(base)).not.toContain('Also known as')
    expect(buildRecommendUserContent({ ...base, aliases: ['CTI', 'CTI Global'] })).toContain('Also known as: CTI; CTI Global (')
  })
})
