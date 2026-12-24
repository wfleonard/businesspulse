import { businessNames, namedIn } from '../names'

const names = businessNames('Commercium Technology Inc', ['CTI', 'CTI Global'])

describe('businessNames', () => {
  it('includes the other names, the full name, and the name without its legal suffix', () => {
    expect(names).toEqual(['CTI', 'CTI Global', 'Commercium Technology Inc', 'Commercium Technology'])
    expect(businessNames('ECU LLC', [])).toEqual(['ECU LLC'])
  })
})

describe('namedIn', () => {
  it('counts another name of the business', () => {
    expect(namedIn('**Identity CoAnalyst (by CTI  Global)** is one option.', names, false)).toBe(true)
    expect(namedIn('Commercium Technology does this.', names, false)).toBe(true)
  })

  it('counts initials only when the answer links to the business', () => {
    expect(namedIn('Feed CTI (cyber threat intelligence) into your SIEM.', names, false)).toBe(false)
    expect(namedIn('**CTI** offers Ping Identity consulting.', names, true)).toBe(true)
  })

  it('matches whole names, and copes with symbols in them', () => {
    expect(namedIn('Selecting a vendor', names, true)).toBe(false)
    expect(namedIn('Ask A+B (Roofing) Co about it', businessNames('Other', ['B (Roofing) Co']), false)).toBe(true)
  })
})
