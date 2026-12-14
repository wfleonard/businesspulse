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
      validateExtraction({ stance: 'recommended', position: 2, excerpt: "I'd recommend calling them first." }, answer)
    ).toEqual({ stance: 'recommended', recommended: true, position: 2, excerpt: "I'd recommend calling them first." })
  })

  it('treats a claim without a matching quote as absent', () => {
    expect(validateExtraction({ stance: 'recommended', position: 1, excerpt: 'Primo Pipes is the top choice.' }, answer)).toEqual({
      stance: 'absent',
      recommended: false,
      position: null,
      excerpt: null,
    })
    expect(validateExtraction({ stance: 'positive', position: null, excerpt: null }, answer).stance).toBe('absent')
  })

  it('drops a place for anything but a recommendation, and impossible places', () => {
    expect(validateExtraction({ stance: 'neutral', position: 2, excerpt: '2. **Primo Pipes**' }, answer).position).toBeNull()
    expect(validateExtraction({ stance: 'recommended', position: 0, excerpt: '2. **Primo Pipes**' }, answer).position).toBeNull()
  })
})

describe('extractRecommendation', () => {
  const input = { businessName: 'Primo Pipes', domains: ['primopipes.com'], question: 'Who fixes leaks?', answer }
  const reply = (text: string | null, stopReason = 'end_turn'): RecommendCall =>
    async ({ model }) => ({ text, stopReason, inputTokens: 1000, outputTokens: 100, model })

  it('parses, validates, and prices the call', async () => {
    const out = await extractRecommendation(input, {
      model: 'claude-haiku-5-5',
      call: reply(JSON.stringify({ stance: 'recommended', position: 2, excerpt: "I'd recommend calling them first." })),
    })
    expect(out.extraction.recommended).toBe(true)
    expect(out.extraction.position).toBe(2)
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
    expect(text).toContain(`<answer>\n${answer}\n</answer>`)
  })
})
