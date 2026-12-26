import { Trash2 } from 'lucide-react'
import Link from 'next/link'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { Card } from '@/components/ui/Card'
import {
  dashboardStats,
  funnelStats,
  generatedServiceCounts,
  listLeads,
  panelOptions,
  type FunnelStats,
  type LeadRow,
} from '@/lib/aeo/admin'
import { filtersToQuery, LEAD_STATUSES, parseLeadFilters } from '@/lib/aeo/lead-filters'
import { listScanRequests, type ScanRequestRow } from '@/lib/aeo/scan-requests'
import { requireAdmin } from '@/lib/session'
import { deleteLead, deleteScanLead } from './actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Prospects | BusinessPulse' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const LEAD_LIMIT = 500

const inputClass =
  'rounded-md border border-border bg-white px-2 py-1.5 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-primary/30'

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  }).format(date)
}

function usd(value: string | number | null): string {
  return `$${Number(value ?? 0).toFixed(3)}`
}

function Score({ lead }: { lead: LeadRow }) {
  if (!lead.runId) return <span className="text-text-secondary">{lead.verifiedAt ? 'not run' : '-'}</span>
  if (lead.runStatus === 'done') {
    return (
      <span className="font-medium text-dark">
        {lead.citedCount}/{lead.questionCount}
      </span>
    )
  }
  // Queued after an attempt means the worker is retrying the questions it missed.
  const label = lead.runStatus === 'queued' && (lead.runAttempts ?? 0) > 0 ? 'retrying' : lead.runStatus
  return <span className={lead.runStatus === 'failed' ? 'text-danger' : 'text-text-secondary'}>{label}</span>
}

/** Scan requests from /scan: three fields only, so each needs a snapshot started by hand. */
function ScanRequests({ rows, returnTo }: { rows: ScanRequestRow[]; returnTo: string }) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-dark">Waiting for a snapshot</h2>
      <p className="mt-1 text-sm text-text-secondary">
        Requests from the /scan page. Run a snapshot for each one; the form is pre-filled.
      </p>
      <div className="mt-3 relative overflow-x-auto rounded-lg border border-border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-bg text-xs text-text-secondary">
            <tr>
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Business</th>
              <th className="px-3 py-2 font-medium">Email</th>
              <th className="px-3 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border align-top last:border-0">
                <td className="whitespace-nowrap px-3 py-2 text-text-secondary">{formatDate(row.createdAt)}</td>
                <td className="px-3 py-2">
                  <div className="font-medium text-dark">{row.businessName}</div>
                  <div className="text-xs text-text-secondary">{row.domain}</div>
                </td>
                <td className="px-3 py-2 text-dark">{row.email}</td>
                <td className="whitespace-nowrap px-1 py-1 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Link
                      href={`/dashboard/aeo/new?${new URLSearchParams({ businessName: row.businessName, website: row.domain, email: row.email })}`}
                      className="rounded-md border border-border bg-white px-2 py-1 text-xs font-medium text-dark hover:bg-gray-50"
                    >
                      Run snapshot
                    </Link>
                    <form action={deleteScanLead}>
                      <input type="hidden" name="scanRequestId" value={row.id} />
                      <input type="hidden" name="returnTo" value={returnTo} />
                      <ConfirmSubmit
                        message={`Permanently delete the request from ${row.businessName}? This can't be undone.`}
                        label={`Delete the request from ${row.businessName}`}
                        className="px-2 text-text-secondary hover:bg-danger/5 hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </ConfirmSubmit>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Funnel({ funnel }: { funnel: FunnelStats }) {
  const steps = [
    { label: 'Requested', value: funnel.requested },
    { label: 'Verified', value: funnel.verified },
    { label: 'Report ready', value: funnel.ready },
    { label: 'Report viewed', value: funnel.viewed },
    { label: 'Clicked Book a call', value: funnel.clickedBook },
    // Before November 9, 2026 these clicks were on the $49 Monitor offer; since then, on Pulse.
    { label: 'Clicked the paid offer', value: funnel.clickedMonitor },
    { label: 'Joined Monitor waitlist (closed)', value: funnel.joinedMonitor },
    { label: 'Contacted', value: funnel.contacted },
    { label: 'Won', value: funnel.won },
  ]
  return (
    <Card className="p-4">
      <p className="text-xs text-text-secondary">
        Funnel for public-form requests from the last {funnel.days} days (snapshots you ran yourself not included)
      </p>
      <ol className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
        {steps.map((step, index) => {
          const previous = index > 0 ? steps[index - 1].value : null
          return (
            <li key={step.label}>
              <p className="text-xl font-semibold text-dark">{step.value}</p>
              <p className="text-xs text-dark">{step.label}</p>
              {previous !== null && (
                <p className="text-xs text-text-secondary">
                  {previous > 0 ? `${Math.round((step.value / previous) * 100)}% of previous` : '-'}
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

export default async function LeadsPage({ searchParams }: Props) {
  // The layout's check isn't enough: layouts and pages render in parallel, so a
  // page that only relied on it could stream lead data before the redirect.
  await requireAdmin()
  const filters = parseLeadFilters(await searchParams)
  const [leads, stats, panels, generated, funnel] = await Promise.all([
    listLeads(filters),
    dashboardStats(),
    panelOptions(),
    generatedServiceCounts(),
    funnelStats(30),
  ])
  const scanRequests = await listScanRequests()
  const overCap = stats.spentTodayUsd >= stats.dailyCapUsd
  const query = filtersToQuery(filters)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-dark">Prospects</h1>
          <p className="mt-1 text-text-secondary">Businesses that asked for a free snapshot, and ones you measured yourself. Newest first.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/dashboard/aeo/new"
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary/90"
          >
            Run a snapshot
          </Link>
          <a
            href={`/dashboard/aeo/export${query}`}
            className="rounded-md border border-border bg-white px-3 py-1.5 text-sm font-medium text-dark hover:bg-gray-50"
          >
            Export CSV
          </a>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-text-secondary">Spent today (UTC)</p>
          <p className={`mt-1 text-xl font-semibold ${overCap ? 'text-danger' : 'text-dark'}`}>
            {usd(stats.spentTodayUsd)}{' '}
            <span className="text-sm font-normal text-text-secondary">of ${stats.dailyCapUsd.toFixed(2)} cap</span>
          </p>
          {overCap && <p className="mt-1 text-xs text-danger">New snapshots wait until tomorrow; ones you run again still go.</p>}
        </Card>
        <Card className="p-4">
          <p className="text-xs text-text-secondary">Queue</p>
          <p className="mt-1 text-xl font-semibold text-dark">
            {stats.queued} <span className="text-sm font-normal text-text-secondary">waiting,</span> {stats.running}{' '}
            <span className="text-sm font-normal text-text-secondary">running</span>
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-text-secondary">Shown</p>
          <p className="mt-1 text-xl font-semibold text-dark">
            {leads.length} <span className="text-sm font-normal text-text-secondary">requests</span>
          </p>
          {leads.length === LEAD_LIMIT && (
            <p className="mt-1 text-xs text-text-secondary">Newest {LEAD_LIMIT} only. Narrow the filters.</p>
          )}
        </Card>
      </div>

      <Funnel funnel={funnel} />

      {scanRequests.length > 0 && <ScanRequests rows={scanRequests} returnTo={`/dashboard/aeo${query}`} />}

      <form method="get" className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-secondary">Industry</span>
          <select name="vertical" defaultValue={filters.vertical ?? ''} className={inputClass}>
            <option value="">All</option>
            {panels.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
            <option value="generated">No library</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-secondary">Source</span>
          <select name="source" defaultValue={filters.source ?? ''} className={inputClass}>
            <option value="">All</option>
            <option value="form">Public form</option>
            <option value="outbound">Outbound</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-secondary">Status</span>
          <select name="status" defaultValue={filters.leadStatus ?? ''} className={inputClass}>
            <option value="">All</option>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-secondary">Verified</span>
          <select
            name="verified"
            defaultValue={filters.verified === undefined ? '' : filters.verified ? 'yes' : 'no'}
            className={inputClass}
          >
            <option value="">All</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-secondary">Cited, at least</span>
          <input name="min" type="number" min={0} defaultValue={filters.minCited ?? ''} className={`${inputClass} w-24`} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-secondary">Cited, at most</span>
          <input name="max" type="number" min={0} defaultValue={filters.maxCited ?? ''} className={`${inputClass} w-24`} />
        </label>
        <button type="submit" className="rounded-md bg-primary px-3 py-1.5 font-medium text-white hover:bg-primary/90">
          Apply
        </button>
        {query && (
          <Link href="/dashboard/aeo" className="py-1.5 text-text-secondary hover:text-dark">
            Clear
          </Link>
        )}
      </form>

      {leads.length === 0 ? (
        <Card>
          <h2 className="text-sm font-semibold text-dark">{query ? 'No requests match these filters' : 'No prospects yet'}</h2>
          <p className="mt-2 text-sm text-text-secondary">
            {query ? 'Try clearing a filter.' : 'Snapshot requests from the public form will appear here.'}
          </p>
        </Card>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-bg text-xs text-text-secondary">
              <tr>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Business</th>
                <th className="px-3 py-2 font-medium">Industry</th>
                <th className="px-3 py-2 font-medium">Email</th>
                <th className="px-3 py-2 font-medium">Verified</th>
                <th className="px-3 py-2 font-medium">Cited</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium">Cost</th>
                <th className="px-3 py-2">
                  <span className="sr-only">Delete</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.requestId} className="border-b border-border align-top last:border-0">
                  <td className="whitespace-nowrap px-3 py-2 text-text-secondary">{formatDate(lead.createdAt)}</td>
                  <td className="px-3 py-2">
                    {lead.runId ? (
                      <Link href={`/dashboard/aeo/${lead.runId}`} className="font-medium text-primary hover:underline">
                        {lead.businessName || lead.domain}
                      </Link>
                    ) : (
                      <span className="font-medium text-dark">{lead.businessName || lead.domain}</span>
                    )}
                    <div className="text-xs text-text-secondary">
                      {lead.domain} · {lead.city}, {lead.state}
                    </div>
                    {lead.source === 'outbound' && <div className="text-xs font-medium text-primary">Outbound</div>}
                  </td>
                  <td className="px-3 py-2 text-text-secondary">{lead.panelName ?? lead.panelSlug ?? 'No library'}</td>
                  <td className="px-3 py-2">
                    <div className="text-dark">{lead.email || (lead.anonymizedAt ? 'Details removed' : '-')}</div>
                    {lead.unsubscribedAt ? (
                      <div className="text-xs text-text-secondary">Unsubscribed</div>
                    ) : (
                      lead.contactConsent && <div className="text-xs text-success">OK to contact</div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-text-secondary">{lead.verifiedAt ? 'Yes' : 'No'}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <Score lead={lead} />
                    {(lead.reportViews ?? 0) > 0 && (
                      <div className="text-xs text-text-secondary">
                        Viewed {lead.reportViews === 1 ? 'once' : `${lead.reportViews} times`}
                      </div>
                    )}
                    {lead.bookingClicks > 0 && <div className="text-xs text-success">Clicked Book a call</div>}
                    {lead.monitorWaitlist && <div className="text-xs text-success">Joined Monitor waitlist</div>}
                  </td>
                  <td className="px-3 py-2 text-text-secondary">{lead.leadStatus}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right text-text-secondary">
                    {lead.runId ? usd(lead.costUsd) : '-'}
                  </td>
                  <td className="px-1 py-1 text-right">
                    <form action={deleteLead}>
                      <input type="hidden" name="requestId" value={lead.requestId} />
                      <input type="hidden" name="returnTo" value={`/dashboard/aeo${query}`} />
                      <ConfirmSubmit
                        message={`Permanently delete the request for ${lead.businessName || lead.domain}? Its snapshot and results go too, unless another request shares them. This can't be undone.`}
                        label={`Delete ${lead.businessName || lead.domain}`}
                        className="px-2 text-text-secondary hover:bg-danger/5 hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </ConfirmSubmit>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {generated.length > 0 && (
        <Card>
          <h2 className="text-sm font-semibold text-dark">No question library yet, by stated service</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Verified requests whose questions Claude wrote on the spot. A service with about 10 is worth its own question library.
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {generated.map((g) => (
              <li key={g.service} className="flex justify-between gap-4">
                <span className="text-dark">{g.service}</span>
                <span className="text-text-secondary">{g.requests}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
