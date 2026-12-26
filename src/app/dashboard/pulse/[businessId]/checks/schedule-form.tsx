'use client'

import { useState } from 'react'

type Cadence = 'weekly' | 'monthly'
type Schedule = {
  enabled: boolean
  plan: string
  cadence: Cadence
  weekday: number
  monthDay: number
  localTime: string
  timezone: string
  monthlyCapUsd: number
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const field = 'mt-1 w-full rounded-md border border-border px-2 py-1 text-sm'

/** When checks run. Shows the weekday or the day of the month, whichever the schedule uses. */
export function ScheduleForm({
  businessId,
  schedule: s,
  plans,
  action,
}: {
  businessId: string
  schedule: Schedule
  plans: { value: string; label: string }[]
  action: (formData: FormData) => Promise<void>
}) {
  const [cadence, setCadence] = useState<Cadence>(s.cadence)
  return (
    <form action={action} className="mt-6 grid gap-4 text-sm sm:grid-cols-4">
      <input type="hidden" name="businessId" value={businessId} />
      <label className="flex items-center gap-2 sm:col-span-4">
        <input type="checkbox" name="enabled" defaultChecked={s.enabled} />
        <span className="font-medium text-dark">Check on a schedule</span>
      </label>
      <label>
        <span className="font-medium text-dark">Plan</span>
        <select name="plan" defaultValue={s.plan} className={field}>
          {plans.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="font-medium text-dark">How often</span>
        <select name="cadence" value={cadence} onChange={(e) => setCadence(e.target.value as Cadence)} className={field}>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </label>
      {cadence === 'weekly' ? (
        <label>
          <span className="font-medium text-dark">Weekday</span>
          <select name="weekday" defaultValue={s.weekday} className={field}>
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
          <input type="hidden" name="monthDay" value={s.monthDay} />
        </label>
      ) : (
        <label>
          <span className="font-medium text-dark">Day of the month</span>
          <input type="number" name="monthDay" min={1} max={28} defaultValue={s.monthDay} className={field} />
          <input type="hidden" name="weekday" value={s.weekday} />
        </label>
      )}
      <label>
        <span className="font-medium text-dark">Time</span>
        <input type="time" name="localTime" defaultValue={s.localTime} className={field} />
      </label>
      <label>
        <span className="font-medium text-dark">Time zone</span>
        <input name="timezone" defaultValue={s.timezone} className={field} />
      </label>
      <label>
        <span className="font-medium text-dark">Monthly ceiling ($)</span>
        <input type="number" name="monthlyCapUsd" min={1} max={500} step="1" defaultValue={s.monthlyCapUsd} className={field} />
      </label>
      <div className="flex items-end">
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90">
          Save schedule
        </button>
      </div>
    </form>
  )
}
