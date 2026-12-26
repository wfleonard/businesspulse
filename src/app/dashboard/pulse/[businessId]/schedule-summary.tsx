import Link from 'next/link'
import { PULSE_ENGINES } from '@/lib/aeo/config'
import { defaultSchedule, getMonitorSchedule, monitorSpentThisMonthUsd } from '@/lib/aeo/monitor-runs'
import { estimateMonitorRunUsd } from '@/lib/aeo/monitor-schedule'
import { runMonitorNowAction } from '../actions'
import { when } from './checks-table'

/** A business's saved schedule, or the defaults, with this month's spend. */
export async function loadSchedule(businessId: string) {
  const [saved, spent] = await Promise.all([getMonitorSchedule(businessId), monitorSpentThisMonthUsd(businessId)])
  const schedule = saved
    ? { ...saved, monthlyCapUsd: Number(saved.monthlyCapUsd) }
    : { ...defaultSchedule(), nextDueAt: null, lastSlotAt: null, lastNote: null }
  return { schedule, spent }
}

/** When checks run and what they cost, with "Check now". `tab` is the page it returns to. */
export function ScheduleSummary({
  businessId,
  monitored,
  data: { schedule: s, spent },
  heading,
  tab,
}: {
  businessId: string
  monitored: number
  data: Awaited<ReturnType<typeof loadSchedule>>
  heading: string
  tab: '' | 'checks'
}) {
  const estimate = estimateMonitorRunUsd(monitored, PULSE_ENGINES.length)
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 className="text-lg font-semibold text-dark">{heading}</h2>
        <p className="mt-1 text-sm text-text-secondary">
          {s.enabled ? `On · next check ${when(s.nextDueAt, s.timezone)}` : 'Off'} · {monitored} monitored questions × {PULSE_ENGINES.length}{' '}
          assistants, about ${estimate.toFixed(2)} a check · ${spent.toFixed(2)} of ${s.monthlyCapUsd.toFixed(2)} spent this month
        </p>
        {s.lastNote && (
          <p className="mt-1 text-xs text-text-secondary">
            Last scheduled check {when(s.lastSlotAt, s.timezone)}: {s.lastNote}
          </p>
        )}
        {monitored === 0 && (
          <p className="mt-1 text-sm text-amber-700">
            Tick Monitor on the{' '}
            <Link href={`/dashboard/pulse/${businessId}/questions`} className="underline">
              questions
            </Link>{' '}
            each check should ask.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <form action={runMonitorNowAction}>
          <input type="hidden" name="businessId" value={businessId} />
          <input type="hidden" name="tab" value={tab} />
          <button
            type="submit"
            disabled={monitored === 0}
            className="rounded-md border border-border bg-white px-4 py-2 text-sm font-medium text-dark hover:bg-gray-50 disabled:opacity-50"
          >
            Check now
          </button>
        </form>
      </div>
    </div>
  )
}
