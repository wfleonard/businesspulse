import {
  baselineQueries,
  decideDue,
  estimateMonitorRunUsd,
  latestSlotAtOrBefore,
  monitorMode,
  nextSlotAfter,
  validSpec,
  zonedToUtc,
  type ScheduleSpec,
} from '../monitor-schedule'

const weekly: ScheduleSpec = { cadence: 'weekly', timezone: 'America/New_York', weekday: 1, monthDay: 1, localTime: '06:00' }
const monthly: ScheduleSpec = { ...weekly, cadence: 'monthly', monthDay: 1 }

describe('zonedToUtc', () => {
  it('converts winter and summer New York times', () => {
    expect(zonedToUtc(2026, 12, 14, 6, 0, 'America/New_York').toISOString()).toBe('2026-12-14T11:00:00.000Z')
    expect(zonedToUtc(2026, 7, 6, 6, 0, 'America/New_York').toISOString()).toBe('2026-07-06T10:00:00.000Z')
  })

  it('moves a skipped spring-forward time past the gap', () => {
    // March 8, 2026: 2:00 to 3:00 doesn't exist in New York.
    expect(zonedToUtc(2026, 3, 8, 2, 30, 'America/New_York').toISOString()).toBe('2026-03-08T07:30:00.000Z')
  })

  it('takes the first of a repeated fall-back time', () => {
    // November 1, 2026: 1:30 happens twice; the first is still daylight time.
    expect(zonedToUtc(2026, 11, 1, 1, 30, 'America/New_York').toISOString()).toBe('2026-11-01T05:30:00.000Z')
  })
})

describe('slots', () => {
  it('finds the next Monday 6 a.m. in New York', () => {
    // Monday December 14, 2026, 10:00 UTC is 5:00 local: today's slot is still ahead.
    expect(nextSlotAfter(weekly, new Date('2026-12-14T10:00:00Z')).toISOString()).toBe('2026-12-14T11:00:00.000Z')
    // Exactly at the slot: the next one is a week later.
    expect(nextSlotAfter(weekly, new Date('2026-12-14T11:00:00Z')).toISOString()).toBe('2026-12-21T11:00:00.000Z')
  })

  it('crosses daylight saving without drifting from 6 a.m. local', () => {
    expect(nextSlotAfter(weekly, new Date('2026-03-03T00:00:00Z')).toISOString()).toBe('2026-03-09T10:00:00.000Z')
  })

  it('finds monthly slots', () => {
    expect(nextSlotAfter(monthly, new Date('2026-12-14T00:00:00Z')).toISOString()).toBe('2027-01-01T11:00:00.000Z')
    expect(latestSlotAtOrBefore(monthly, new Date('2026-12-14T00:00:00Z')).toISOString()).toBe('2026-12-01T11:00:00.000Z')
  })
})

describe('decideDue', () => {
  it('runs the due slot and schedules the next', () => {
    const due = decideDue(weekly, new Date('2026-12-14T11:00:00Z'), new Date('2026-12-14T11:00:20Z'))
    expect(due).toEqual({
      slotAt: new Date('2026-12-14T11:00:00Z'),
      skipped: 0,
      nextDueAt: new Date('2026-12-21T11:00:00Z'),
    })
  })

  it('runs only the latest slot after a long stop, and counts the rest as skipped', () => {
    const due = decideDue(weekly, new Date('2026-11-30T11:00:00Z'), new Date('2026-12-15T09:00:00Z'))
    expect(due.slotAt.toISOString()).toBe('2026-12-14T11:00:00.000Z')
    expect(due.skipped).toBe(2)
    expect(due.nextDueAt.toISOString()).toBe('2026-12-21T11:00:00.000Z')
  })

  it('gives the same slot on a repeated pass, so the unique index refuses a second run', () => {
    const now = new Date('2026-12-14T11:05:00Z')
    expect(decideDue(weekly, new Date('2026-12-14T11:00:00Z'), now).slotAt).toEqual(
      decideDue(weekly, new Date('2026-12-14T11:00:00Z'), new Date('2026-12-14T11:06:00Z')).slotAt
    )
  })
})

describe('validSpec', () => {
  it('accepts a good spec and names what is wrong', () => {
    expect(validSpec(weekly)).toBeNull()
    expect(validSpec({ ...weekly, timezone: 'Mars/Olympus' })).toMatch(/time zone/)
    expect(validSpec({ ...weekly, localTime: '6am' })).toMatch(/06:00/)
    expect(validSpec({ ...monthly, monthDay: 31 })).toMatch(/1 to 28/)
  })
})

describe('helpers', () => {
  it('reads BP_MONITOR, off by default', () => {
    expect(monitorMode({})).toBe('off')
    expect(monitorMode({ BP_MONITOR: 'Admin' })).toBe('admin')
    expect(monitorMode({ BP_MONITOR: 'on' })).toBe('on')
    expect(monitorMode({ BP_MONITOR: 'yes' })).toBe('off')
  })

  it('picks baseline questions in order and estimates cost', () => {
    expect(baselineQueries([{ q: 'a', baseline: true }, { q: 'b' }, { q: 'c', baseline: true }])).toEqual(['a', 'c'])
    expect(estimateMonitorRunUsd(25, 4)).toBe(5)
  })
})
