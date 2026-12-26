import { accountNotices } from './notices'

describe('accountNotices', () => {
  it('shows only what the address asks for', () => {
    expect(accountNotices({})).toEqual([])
    expect(accountNotices({ saved: '1', other: '1', canceled: '0' }).map((n) => n.text)).toEqual(['Your business is saved.'])
    expect(accountNotices({ error: 'No.' })).toEqual([{ tone: 'error', text: 'No.' }])
  })

  it('says a paid report is running once it is', () => {
    expect(accountNotices({ paid: '1' })[0].text).toContain('We’re starting your report')
    expect(accountNotices({ paid: '1' }, true)[0].text).toContain('Your report is running')
  })
})
