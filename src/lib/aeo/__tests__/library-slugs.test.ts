/** @jest-environment node */
jest.mock('server-only', () => ({}))
jest.mock('@/lib/db', () => ({ db: {} }))

import { librarySlugs } from '../business-panel-jobs'

describe('librarySlugs', () => {
  it('puts the chosen industry first when the brief matched another one', () => {
    expect(librarySlugs('identity-security', [{ slug: 'it-msp' }])).toEqual(['identity-security', 'it-msp'])
  })

  it('lists an industry once, and uses the matches alone for a custom industry', () => {
    expect(librarySlugs('it-msp', [{ slug: 'it-msp' }])).toEqual(['it-msp'])
    expect(librarySlugs(null, [{ slug: 'it-msp' }])).toEqual(['it-msp'])
    expect(librarySlugs(null, [])).toEqual([])
  })
})
