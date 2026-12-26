import { businessStatus, type StatusFacts } from './business-status'

const facts = (over: Partial<StatusFacts> = {}): StatusFacts => ({
  id: 'b1',
  name: 'Acme',
  hasLogin: true,
  briefStatus: 'confirmed',
  approvedQuestions: 96,
  monitoredQuestions: 25,
  draftWaiting: false,
  drafting: false,
  monitoring: true,
  scheduleOn: true,
  checkActive: false,
  lastCheck: { publicId: 'run1', at: new Date(0), score: 5.8 },
  fixReport: { publicId: 'run1', status: 'ready', shared: true },
  ...over,
})
const next = (over: Partial<StatusFacts>) => businessStatus(facts(over)).next
const label = (key: string, over: Partial<StatusFacts> = {}) => businessStatus(facts(over)).steps.find((s) => s.key === key)?.label

describe('businessStatus', () => {
  it('needs nothing when every step is done', () => {
    const status = businessStatus(facts())
    expect(status.next).toBeNull()
    expect(status.waitingFor).toBeNull()
    expect(status.steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done', 'done'])
    expect(status.steps.map((s) => s.label)).toEqual([
      'Profile confirmed',
      '96 questions approved, 25 monitored',
      'Monitoring on',
      'Last check 5.8',
      'Fix report shared',
    ])
  })

  it('walks through setup in order', () => {
    const fresh = { approvedQuestions: null, monitoredQuestions: 0, lastCheck: null, fixReport: null, scheduleOn: false }
    expect(next({ ...fresh, briefStatus: null })?.label).toBe('Read the website')
    expect(next({ ...fresh, briefStatus: 'failed' })?.label).toBe('Read the website')
    expect(next({ ...fresh, briefStatus: 'ready' })).toMatchObject({ label: 'Confirm the business profile', href: '/dashboard/pulse/b1/brief' })
    expect(next({ ...fresh })?.label).toBe('Draft the questions')
    expect(next({ ...fresh, draftWaiting: true })?.href).toBe('/dashboard/pulse/b1/questions')
    expect(next({ ...fresh, approvedQuestions: 40 })?.label).toBe('Choose questions to monitor')
    expect(next({ ...fresh, approvedQuestions: 40, monitoredQuestions: 25 })).toMatchObject({ label: 'Run the first check', href: '/dashboard/pulse/b1/checks' })
    expect(next({ fixReport: null })).toMatchObject({ label: 'Write a fix report', href: '/dashboard/pulse/b1/visibility/answers?run=run1' })
    expect(next({ scheduleOn: false })?.label).toBe('Turn on scheduled checks')
  })

  it('says what it is waiting for instead of asking for something', () => {
    for (const over of [{ briefStatus: 'reading' }, { drafting: true }, { checkActive: true }] as Partial<StatusFacts>[]) {
      const status = businessStatus(facts(over))
      expect(status.next).toBeNull()
      expect(status.waitingFor).toBeTruthy()
    }
  })

  it('asks to share a ready report only when there is a customer to share it with', () => {
    const fixReport = { publicId: 'run1', status: 'ready', shared: false } as const
    expect(next({ fixReport })).toMatchObject({ label: 'Share the fix report', href: '/dashboard/pulse/report/run1' })
    expect(next({ fixReport, hasLogin: false })).toBeNull()
    expect(next({ fixReport: { ...fixReport, status: 'failed' } })?.label).toBe('Rewrite the fix report')
  })

  it('leaves monitoring out entirely when it is switched off', () => {
    const status = businessStatus(facts({ monitoring: false, monitoredQuestions: 0, lastCheck: null, fixReport: null, scheduleOn: false }))
    expect(status.steps.map((s) => s.key)).toEqual(['profile', 'questions'])
    expect(status.steps[1].label).toBe('96 questions approved')
    expect(status.next).toBeNull()
  })

  it('handles a check with no score', () => {
    expect(label('check', { lastCheck: { publicId: 'r', at: new Date(0), score: null } })).toBe('Last check has no score')
  })
})
