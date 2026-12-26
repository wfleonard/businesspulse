import { nextStep, type NextStepFacts } from './next-step'

const report = (kind: 'snapshot' | 'pulse', status: 'done' | 'running' | 'failed' = 'done') => ({ publicId: `${kind}-1`, kind, status })
const facts = (over: Partial<NextStepFacts> = {}): NextStepFacts => ({
  hasBusiness: true,
  briefStatus: 'confirmed',
  reports: [],
  order: 'preparing',
  paymentsReady: true,
  monitored: false,
  ...over,
})
const href = (over: Partial<NextStepFacts>) => nextStep(facts(over)).action?.href

describe('nextStep', () => {
  it('starts a new customer with their business, then its profile', () => {
    expect(href({ hasBusiness: false, briefStatus: null, order: null })).toBe('/account/business')
    expect(nextStep(facts({ briefStatus: 'reading' })).action).toBeNull()
    expect(href({ briefStatus: 'ready', reports: [report('snapshot')], monitored: true })).toBe('/account/brief')
  })

  it('offers a snapshot to a customer with no reports, and waits for one that is running', () => {
    expect(href({})).toBe('/')
    expect(href({ reports: [report('snapshot', 'failed')] })).toBe('/')
    expect(nextStep(facts({ reports: [report('snapshot', 'running')] }))).toMatchObject({ title: 'Your snapshot is running', action: null })
  })

  it('offers the full report after a snapshot, once it can be bought', () => {
    const reports = [report('snapshot')]
    expect(href({ reports, order: 'ready' })).toBe('/account/reports')
    expect(href({ reports, order: 'ready', paymentsReady: false })).toBe('/report/snapshot-1')
    expect(nextStep(facts({ reports, order: 'preparing' })).title).toBe('We’re preparing your buyer questions')
    // The website couldn't be read, so no questions are on the way.
    expect(nextStep(facts({ reports, briefStatus: 'failed' })).title).toBe('Read your free snapshot')
    expect(href({ reports, briefStatus: 'failed', order: 'preparing' })).toBe('/report/snapshot-1')
  })

  it('sends a report buyer to their report, or says it is running', () => {
    const reports = [report('pulse'), report('snapshot')]
    expect(href({ reports, order: 'too_soon' })).toBe('/account/reports/pulse-1')
    expect(href({ reports, order: 'ready' })).toBe('/account/reports/pulse-1')
    expect(nextStep(facts({ reports, order: 'running' })).action).toBeNull()
  })

  it('sends a monitored customer to their visibility', () => {
    expect(href({ monitored: true })).toBe('/account/visibility')
    expect(href({ monitored: true, order: 'ready', reports: [report('pulse')] })).toBe('/account/visibility')
  })
})
