/**
 * Monitoring plans and schedule slots (docs/bp2/bp2-build-plan.md, M1). Pure
 * functions, no database: the scheduler in monitor-runs.ts uses them.
 *
 * A slot is a local day and time in the business's time zone, stored in UTC.
 * A local time that doesn't exist (the spring-forward hour) runs at the next
 * valid time; a repeated one (fall back) runs once.
 */

export type MonitorPlan = 'monitor' | 'professional'
export type MonitorCadence = 'weekly' | 'monthly'

export type PlanConfig = {
  label: string
  priceCents: number
  cadence: MonitorCadence
  /** Baseline questions asked each run. */
  questions: number
  /** Default monthly ceiling on AI spend for one business. */
  monthlyCapUsd: number
}

/** Decision D1. Prices are for M4; nothing is sold until BP_MONITOR=on. */
export const MONITOR_PLANS: Record<MonitorPlan, PlanConfig> = {
  monitor: { label: 'Monitor', priceCents: 4900, cadence: 'monthly', questions: 25, monthlyCapUsd: 10 },
  professional: { label: 'Professional', priceCents: 9900, cadence: 'weekly', questions: 25, monthlyCapUsd: 30 },
}

/** Measured about $0.04 an answer (Primos Maternos, November 7); a little over, so estimates err high. */
export const MONITOR_COST_PER_ANSWER_USD = 0.05

export function estimateMonitorRunUsd(questions: number, engines: number): number {
  return Math.round(questions * engines * MONITOR_COST_PER_ANSWER_USD * 100) / 100
}

/** off: nothing shows. admin: Bill runs schedules (the beta). on: customers can subscribe (M4). */
export type MonitorMode = 'off' | 'admin' | 'on'

export function monitorMode(env: Record<string, string | undefined> = process.env): MonitorMode {
  const value = env.BP_MONITOR?.trim().toLowerCase()
  return value === 'admin' || value === 'on' ? value : 'off'
}

/** Whether a signed-in person can open /account/visibility: admins during the beta, everyone at launch. */
export function canSeeVisibility(admin: boolean, mode: MonitorMode = monitorMode()): boolean {
  return mode === 'on' || (mode === 'admin' && admin)
}

export type ScheduleSpec = {
  cadence: MonitorCadence
  timezone: string
  /** 0 Sunday to 6 Saturday. */
  weekday: number
  /** 1 to 28. */
  monthDay: number
  /** HH:MM, 24-hour. */
  localTime: string
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/

export function validTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export function validSpec(spec: ScheduleSpec): string | null {
  if (!validTimezone(spec.timezone)) return 'Unknown time zone.'
  if (!TIME.test(spec.localTime)) return 'Use a time like 06:00.'
  if (!Number.isInteger(spec.weekday) || spec.weekday < 0 || spec.weekday > 6) return 'Pick a weekday.'
  if (!Number.isInteger(spec.monthDay) || spec.monthDay < 1 || spec.monthDay > 28) return 'Pick a day from 1 to 28.'
  return null
}

const formatters = new Map<string, Intl.DateTimeFormat>()

/** The wall-clock date and time in `tz` at instant `at`. */
function localParts(at: Date, tz: string) {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    formatters.set(tz, f)
  }
  const parts: Record<string, number> = {}
  for (const p of f.formatToParts(at)) if (p.type !== 'literal') parts[p.type] = Number(p.value)
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour, minute: parts.minute, second: parts.second }
}

/** Offset of `tz` from UTC at instant `at`, in milliseconds. */
function offsetMs(at: Date, tz: string): number {
  const p = localParts(at, tz)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(at.getTime() / 1000) * 1000
}

/** The UTC instant of a local date and time in `tz`. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, tz: string): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute)
  // The two offsets either side of any transition, tried as candidates.
  const offsets = new Set([offsetMs(new Date(wall - 86_400_000), tz), offsetMs(new Date(wall + 86_400_000), tz)])
  const candidates = [...offsets].map((o) => wall - o).sort((a, b) => a - b)
  const matches = candidates.filter((c) => {
    const p = localParts(new Date(c), tz)
    return p.year === year && p.month === month && p.day === day && p.hour === hour && p.minute === minute
  })
  // Repeated time: the first. Skipped time: the later candidate, just past the gap.
  return new Date(matches.length ? matches[0] : candidates[candidates.length - 1])
}

function slotOn(spec: ScheduleSpec, year: number, month: number, day: number): Date {
  const [h, m] = spec.localTime.split(':').map(Number)
  return zonedToUtc(year, month, day, h, m, spec.timezone)
}

/** Local calendar days around `at`, from `from` days before to `to` days after. */
function* localDays(at: Date, tz: string, from: number, to: number) {
  const p = localParts(at, tz)
  for (let i = from; i <= to; i++) {
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day + i))
    yield { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() }
  }
}

function isSlotDay(spec: ScheduleSpec, d: { day: number; weekday: number }): boolean {
  return spec.cadence === 'weekly' ? d.weekday === spec.weekday : d.day === spec.monthDay
}

/** The first slot strictly after `after`. */
export function nextSlotAfter(spec: ScheduleSpec, after: Date): Date {
  for (const d of localDays(after, spec.timezone, -1, 62)) {
    if (!isSlotDay(spec, d)) continue
    const slot = slotOn(spec, d.year, d.month, d.day)
    if (slot.getTime() > after.getTime()) return slot
  }
  throw new Error('no slot found in the next two months')
}

/** The latest slot at or before `at`. */
export function latestSlotAtOrBefore(spec: ScheduleSpec, at: Date): Date {
  for (const d of [...localDays(at, spec.timezone, -62, 1)].reverse()) {
    if (!isSlotDay(spec, d)) continue
    const slot = slotOn(spec, d.year, d.month, d.day)
    if (slot.getTime() <= at.getTime()) return slot
  }
  throw new Error('no slot found in the last two months')
}

export type DueDecision = {
  /** The slot to run now: the latest one due. Earlier missed slots are skipped. */
  slotAt: Date
  /** Slots that came due before it and won't run (a stopped worker, say). */
  skipped: number
  nextDueAt: Date
}

/** What to do with a schedule whose `nextDueAt` has passed. */
export function decideDue(spec: ScheduleSpec, nextDueAt: Date, now: Date): DueDecision {
  const slotAt = latestSlotAtOrBefore(spec, now)
  let skipped = 0
  for (let s = nextDueAt; s.getTime() < slotAt.getTime() && skipped < 100; s = nextSlotAfter(spec, s)) skipped++
  return { slotAt, skipped, nextDueAt: nextSlotAfter(spec, now) }
}

/** The baseline questions of a panel, in panel order. */
export function baselineQueries(questions: readonly { q: string; baseline?: boolean }[]): string[] {
  return questions.filter((q) => q.baseline).map((q) => q.q)
}
