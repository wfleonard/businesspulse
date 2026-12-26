import Link from 'next/link'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { Card } from '@/components/ui/Card'
import { listHomeRuns, loadAttention, monthlySpendByBusiness, type HomeRun } from '@/lib/admin/attention-data'
import { formatDate } from '@/lib/admin/format'
import { workerConfig } from '@/lib/aeo/config'
import { spentTodayUsd } from '@/lib/aeo/queue'
import { requireAdmin } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Home | BusinessPulse' }

function RunRow({ run }: { run: HomeRun }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
      <span>
        <Link href={run.href} className="font-medium text-primary hover:underline">
          {run.name}
        </Link>{' '}
        <span className="text-text-secondary">{run.type}</span>
      </span>
      <span className="text-text-secondary">
        {run.status === 'done'
          ? `cited on ${run.citedCount} of ${run.questionCount} · ${formatDate(run.finishedAt ?? run.createdAt)}`
          : run.status === 'running'
            ? `running since ${formatDate(run.startedAt ?? run.createdAt)}`
            : 'waiting to start'}
      </span>
    </li>
  )
}

/** Where the admin starts: what needs them, what is running, and what it costs. Read-only; every row links to where to act. */
export default async function AdminHomePage() {
  await requireAdmin()
  const config = workerConfig()
  const [attention, active, recent, spentReports, spentSnapshots, monthly] = await Promise.all([
    loadAttention(),
    listHomeRuns('active', 20),
    listHomeRuns('finished', 10),
    spentTodayUsd('pulse'),
    spentTodayUsd('snapshot'),
    monthlySpendByBusiness(),
  ])
  const today = [
    { label: 'Checks and reports', spent: spentReports, cap: config.pulseDailyCapUsd },
    { label: 'Free snapshots', spent: spentSnapshots, cap: config.dailySpendCapUsd },
  ]

  return (
    <div className="space-y-8">
      {active.length > 0 && <AutoRefresh seconds={20} />}
      <h1 className="text-2xl font-bold text-dark">Home</h1>

      <Card>
        <h2 className="text-lg font-semibold text-dark">Needs attention</h2>
        {attention.length === 0 ? (
          <p className="mt-2 text-sm text-text-secondary">Nothing is waiting for you.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {attention.map((item) => (
              <li key={item.key} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                {item.href ? (
                  <Link href={item.href} className="font-medium text-primary hover:underline">
                    {item.count} {item.label}
                  </Link>
                ) : (
                  <span className="font-medium text-dark">
                    {item.count} {item.label}:
                  </span>
                )}
                {item.links?.map((l) => (
                  <Link key={l.href} href={l.href} className="text-primary hover:underline">
                    {l.label}
                  </Link>
                ))}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {active.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold text-dark">In progress</h2>
          <ul className="mt-2 divide-y divide-border text-sm">
            {active.map((run) => (
              <RunRow key={run.id} run={run} />
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="text-lg font-semibold text-dark">AI spend</h2>
        <div className="mt-2 grid gap-x-10 gap-y-4 text-sm sm:grid-cols-2">
          <div>
            <h3 className="font-medium text-dark">Today</h3>
            <ul className="mt-1 divide-y divide-border">
              {today.map((t) => (
                <li key={t.label} className="flex justify-between gap-4 py-1.5 text-text-secondary">
                  <span>{t.label}</span>
                  <span className={t.spent >= t.cap ? 'font-medium text-danger' : ''}>
                    ${t.spent.toFixed(2)} of ${t.cap.toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-medium text-dark">Checks this month</h3>
            {monthly.length === 0 ? (
              <p className="mt-1 py-1.5 text-text-secondary">None yet.</p>
            ) : (
              <ul className="mt-1 divide-y divide-border">
                {monthly.map((m) => (
                  <li key={m.id} className="flex justify-between gap-4 py-1.5 text-text-secondary">
                    <Link href={`/dashboard/pulse/${m.id}/checks`} className="text-primary hover:underline">
                      {m.name}
                    </Link>
                    <span className={m.cap !== null && m.spent >= m.cap ? 'font-medium whitespace-nowrap text-danger' : 'whitespace-nowrap'}>
                      ${m.spent.toFixed(2)}
                      {m.cap !== null && ` of $${m.cap.toFixed(2)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold text-dark">Recently finished</h2>
        {recent.length === 0 ? (
          <p className="mt-2 text-sm text-text-secondary">Nothing yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {recent.map((run) => (
              <RunRow key={run.id} run={run} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
