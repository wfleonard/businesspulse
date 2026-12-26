import { attentionItems, type AttentionFacts } from './attention'
import type { StatusFacts } from './business-status'

const biz = (id: string, over: Partial<StatusFacts> = {}): StatusFacts => ({
  id,
  name: `Business ${id}`,
  hasLogin: true,
  briefStatus: 'confirmed',
  approvedQuestions: 20,
  monitoredQuestions: 20,
  draftWaiting: false,
  drafting: false,
  monitoring: true,
  scheduleOn: true,
  checkActive: false,
  lastCheck: null,
  fixReport: null,
  ...over,
})
const none: AttentionFacts = { accessRequests: 0, scanRequests: 0, fixesToQuote: 0, fixesToStart: 0, businesses: [biz('a')], failedRuns: [] }

describe('attentionItems', () => {
  it('is empty when nothing is waiting', () => {
    expect(attentionItems(none)).toEqual([])
  })

  it('shows only the rows with something waiting, paid work first', () => {
    const items = attentionItems({ ...none, accessRequests: 2, fixesToQuote: 1, fixesToStart: 1 })
    expect(items.map((i) => [i.count, i.label, i.href])).toEqual([
      [1, 'paid fix to start', '/dashboard/pulse/fixes'],
      [1, 'fix request to quote', '/dashboard/pulse/fixes'],
      [2, 'access requests waiting', '/dashboard/users'],
    ])
  })

  it('links each business to the page where the admin acts', () => {
    const report = { publicId: 'run1', status: 'ready', shared: false } as const
    const items = attentionItems({
      ...none,
      businesses: [biz('a', { briefStatus: 'ready' }), biz('b', { draftWaiting: true }), biz('c', { fixReport: report })],
    })
    expect(items.map((i) => [i.key, i.count, i.links])).toEqual([
      ['profile', 1, [{ label: 'Business a', href: '/dashboard/pulse/a/brief' }]],
      ['questions', 1, [{ label: 'Business b', href: '/dashboard/pulse/b/questions' }]],
      ['share', 1, [{ label: 'Business c', href: '/dashboard/pulse/report/run1' }]],
    ])
  })

  it('leaves out reports that are shared, still being written, or have no customer to share with', () => {
    const report = { publicId: 'r', status: 'ready', shared: false } as const
    const items = attentionItems({
      ...none,
      businesses: [
        biz('a', { fixReport: { ...report, shared: true } }),
        biz('b', { fixReport: { ...report, status: 'writing' } }),
        biz('c', { fixReport: report, hasLogin: false }),
        biz('d', { fixReport: report, monitoring: false }),
      ],
    })
    expect(items).toEqual([])
  })

  it('counts every failed check but links each business once', () => {
    const a = { id: 'a', name: 'Business a' }
    const [item] = attentionItems({ ...none, failedRuns: [a, a, { id: 'b', name: 'Business b' }] })
    expect(item.count).toBe(3)
    expect(item.links).toEqual([
      { label: 'Business a (2)', href: '/dashboard/pulse/a/checks' },
      { label: 'Business b', href: '/dashboard/pulse/b/checks' },
    ])
  })
})
