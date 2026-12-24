import type { AccountBrief } from '../brief'
import type { Business } from '../business'
import { briefFormProps, businessFormValues, readBriefForm } from '../forms'

const owned = {
  name: 'Acme', domain: 'acme.com', otherDomains: ['a.com', 'b.com'], aliases: ['ARC', 'Acme Co'], panelSlug: 'roofing',
  customIndustry: '', service: 'roofs', city: 'Red Bank', state: 'NJ',
} as unknown as Business

const brief = {
  offerings: [{ name: 'Trays', detail: '', main: true, sources: [] }, { name: 'Baskets', detail: '', main: false, sources: [] }],
  notOffered: [],
  buyers: [{ type: 'Offices', detail: '', sources: [] }],
  serviceArea: { scope: 'local', places: ['Freehold, NJ'] },
  gaps: ['Weekends?'],
} as unknown as NonNullable<AccountBrief['brief']>

describe('businessFormValues', () => {
  it('starts blank, or from the saved business', () => {
    expect(new Set(Object.values(businessFormValues(null, [])))).toEqual(new Set(['']))
    expect(businessFormValues(owned, [{ slug: 'roofing' }])).toMatchObject({ website: 'acme.com', otherDomains: 'a.com\nb.com', aliases: 'ARC\nAcme Co', industry: 'roofing' })
  })

  it('shows a switched-off industry as unchosen, and a custom one as "other"', () => {
    expect(businessFormValues(owned, []).industry).toBe('')
    expect(businessFormValues({ ...owned, panelSlug: null }, []).industry).toBe('other')
  })
})

describe('briefFormProps', () => {
  it('ticks everything found on a first look', () => {
    const props = briefFormProps(brief, null, false)
    expect(props.offerings.every((o) => o.checked)).toBe(true)
    expect(props.places).toBe('Freehold, NJ')
  })

  it('shows what was confirmed before, with added items as text', () => {
    const confirmed = {
      offerings: ['Trays', 'Sandwiches'], buyers: ['Schools'], scope: 'statewide', places: ['NJ'],
      notes: 'n', answers: [{ question: 'Weekends?', answer: 'Yes' }], notOffered: ['Baskets'],
    } as unknown as AccountBrief['confirmed']
    const props = briefFormProps(brief, confirmed, true)
    expect(props.offerings.map((o) => o.checked)).toEqual([true, false])
    expect(props).toMatchObject({ addedOfferings: 'Sandwiches', addedBuyers: 'Schools', scope: 'statewide', answers: { 'Weekends?': 'Yes' } })
  })
})

it('readBriefForm pairs each question with its answer', () => {
  const form = new FormData()
  for (const [k, v] of [['offerings', 'Trays'], ['gapQuestion', 'A?'], ['gapAnswer', 'a'], ['gapQuestion', 'B?'], ['gapAnswer', '']]) form.append(k, v)
  expect(readBriefForm(form)).toMatchObject({
    offerings: ['Trays'],
    answers: [{ question: 'A?', answer: 'a' }, { question: 'B?', answer: '' }],
  })
})
