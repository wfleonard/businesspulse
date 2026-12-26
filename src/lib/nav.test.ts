import { currentItem } from './nav'

const items = [
  { href: '/dashboard', label: 'Home', exact: true },
  { href: '/dashboard/aeo', label: 'Prospects' },
  { href: '/dashboard/pulse', label: 'Clients' },
]
const at = (path: string) => currentItem(items, path)?.label ?? null

describe('currentItem', () => {
  it('matches a section and the pages below it', () => {
    expect(at('/dashboard/pulse')).toBe('Clients')
    expect(at('/dashboard/pulse/abc/visibility')).toBe('Clients')
  })

  it('matches an exact item only on its own page', () => {
    expect(at('/dashboard')).toBe('Home')
    expect(at('/dashboard/users')).toBeNull()
  })

  it('does not match a section that only shares a prefix', () => {
    expect(at('/dashboard/aeo-old')).toBeNull()
  })

  it('prefers the most specific match, including other sections', () => {
    const tabs = [
      { href: '/c', label: 'Overview', exact: true },
      { href: '/c/checks', label: 'Checks', also: ['/c/visibility/answers'] },
      { href: '/c/visibility', label: 'Visibility' },
    ]
    expect(currentItem(tabs, '/c/visibility')?.label).toBe('Visibility')
    expect(currentItem(tabs, '/c/visibility/answers')?.label).toBe('Checks')
  })
})
