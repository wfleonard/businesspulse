import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { CopyButton } from '@/components/aeo/CopyButton'
import { appUrl } from '@/lib/aeo/emails'
import { Breadcrumbs } from '@/components/ui/Breadcrumbs'
import { Card } from '@/components/ui/Card'
import { clientByDomain, loadRunDetail } from '@/lib/aeo/admin'
import { workerConfig } from '@/lib/aeo/config'
import { describeRunState } from '@/lib/aeo/run-status'
import { LEAD_STATUSES } from '@/lib/aeo/lead-filters'
import { siteList, verdictOf, type Verdict } from '@/lib/aeo/report'
import { requireAdmin } from '@/lib/session'
import { deleteLead, rerunSnapshot, updateLeadStatus } from '../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Snapshot | BusinessPulse' }

type Props = {
  params: Promise<{ runId: string }>
  searchParams: Promise<{ started?: string | string[] }>
}

const VERDICTS: Record<Verdict, { label: string; className: string }> = {
  cited: { label: 'Cited', className: 'bg-success/10 text-success' },
  directory: { label: 'Directory only', className: 'bg-amber-100 text-amber-800' },
  named: { label: 'Named', className: 'bg-amber-100 text-amber-800' },
  absent: { label: 'Absent', className: 'bg-danger/10 text-danger' },
  no_search: { label: 'No search', className: 'bg-gray-100 text-text-secondary' },
  error: { label: 'Error', className: 'bg-gray-100 text-text-secondary' },
}

function formatDateTime(date: Date | null): string {
  if (!date) return '-'
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/New_York',
  }).format(date)
}

function usd(value: string | number | null): string {
  return `$${Number(value ?? 0).toFixed(4)}`
}

/** Links come from third-party API responses: only plain web URLs become clickable. */
function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className="mt-0.5 text-sm text-dark">{children}</dd>
    </div>
  )
}

export default async function RunDetailPage({ params, searchParams }: Props) {
  // Layouts and pages render in parallel, so the layout's session check alone
  // wouldn't stop this page from loading and streaming the run's data.
  await requireAdmin()
  const { runId } = await params
  const { started } = await searchParams
  const detail = await loadRunDetail(runId)
  if (!detail) notFound()

  const { run, requests, results, panelName, bookingClicks, recheck } = detail
  const title = requests[0]?.businessName || run.domain
  const client = await clientByDomain(run.domain)
  const generated = run.generatedPanel
  const answered = results.filter((r) => !r.error).length
  const reportUrl = appUrl(`/report/${run.publicId}`)
  const config = workerConfig()
  const note = describeRunState(run, {
    maxAttempts: config.maxAttempts,
    retryDelaySeconds: config.retryDelaySeconds,
  })

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: 'Prospects', href: '/dashboard/aeo' }, { label: title }]} />
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-dark">{title}</h1>
            <p className="mt-1 text-text-secondary">{siteList(run.domain, run.otherDomains, 'and')}</p>
            <p className="mt-1 text-sm">
              {client ? (
                <>
                  <span className="text-text-secondary">Client: </span>
                  <Link href={`/dashboard/pulse/${client.id}`} className="font-medium text-primary hover:underline">
                    {client.name}
                  </Link>
                </>
              ) : (
                <Link href={`/dashboard/pulse/new?from=${run.id}`} className="font-medium text-primary hover:underline">
                  Add as a client
                </Link>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/report/${run.publicId}`}
              className="rounded-md border border-border bg-white px-3 py-1.5 text-sm font-medium text-dark hover:bg-gray-50"
            >
              Public report
            </Link>
            <Link
              href={`/report/${run.publicId}?full=1`}
              className="rounded-md border border-border bg-white px-3 py-1.5 text-sm font-medium text-dark hover:bg-gray-50"
            >
              Full report
            </Link>
            <form action={rerunSnapshot}>
              <input type="hidden" name="runId" value={run.id} />
              <ConfirmSubmit
                message="Run a fresh snapshot for this business? It spends API money, skips the 30-day reuse and the daily cap, and moves these requests to the new snapshot. The customer isn't emailed again."
                className="bg-primary text-white hover:bg-primary/90"
              >
                Run again
              </ConfirmSubmit>
            </form>
          </div>
        </div>
      </div>

      {(run.status === 'queued' || run.status === 'running') && <AutoRefresh seconds={15} />}
      {(started === 'new' || started === 'reused') && (
        <p className="rounded-md bg-primary/5 p-3 text-sm text-dark">
          {started === 'reused'
            ? 'This business was measured in the last 30 days, so its existing report is reused. Nothing new was spent.'
            : 'Snapshot queued. It usually takes a few minutes, and this page updates on its own.'}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-text-secondary">Report link:</span>
        <code className="break-all rounded bg-gray-100 px-2 py-1 text-xs text-dark">{reportUrl}</code>
        <CopyButton text={reportUrl} label="Copy link" />
      </div>

      <Card>
        <dl className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Fact label="Status">
            <span className={run.status === 'failed' ? 'text-danger' : undefined}>{run.status}</span>
            {run.bypassSpendCap && <span className="ml-2 text-xs text-text-secondary">(run again by an admin)</span>}
          </Fact>
          <Fact label="Cited">
            {run.status === 'done' ? `${run.citedCount} of ${run.questionCount} answered` : '-'}
          </Fact>
          <Fact label="Answers stored">
            {answered} of {results.length}
          </Fact>
          <Fact label="Cost">{usd(run.costUsd)}</Fact>
          <Fact label="Question library">
            {run.panelSource === 'canned'
              ? `${panelName ?? run.panelSlug} (v${run.panelVersion ?? '?'})`
              : generated
                ? `None: written by ${generated.model}${generated.siteRead ? '' : ', site not read'}`
                : 'None: not written yet'}
          </Fact>
          <Fact label="Attempts">{run.attempts}</Fact>
          <Fact label="Report views">
            {run.reportViewCount}
            {run.reportFirstViewedAt && (
              <span className="ml-1 text-xs text-text-secondary">
                (first {formatDateTime(run.reportFirstViewedAt)}
                {run.reportLastViewedAt && run.reportViewCount > 1 && `, last ${formatDateTime(run.reportLastViewedAt)}`})
              </span>
            )}
          </Fact>
          <Fact label="Book a call clicks">
            {bookingClicks.count}
            {bookingClicks.last && (
              <span className="ml-1 text-xs text-text-secondary">(last {formatDateTime(bookingClicks.last)})</span>
            )}
          </Fact>
          {recheck && (
            <Fact label="30-day re-check">
              <Link href={`/dashboard/aeo/${recheck.runId}`} className="text-primary hover:underline">
                {recheck.status}
              </Link>
              <span className="ml-1 text-xs text-text-secondary">
                {recheck.emailedAt ? `(emailed ${formatDateTime(recheck.emailedAt)})` : '(not emailed yet)'}
              </span>
            </Fact>
          )}
          <Fact label="Created">{formatDateTime(run.createdAt)}</Fact>
          <Fact label="Finished">{formatDateTime(run.finishedAt)}</Fact>
        </dl>
        {note && (
          <div
            className={`mt-4 rounded-md p-3 text-sm ${
              note.tone === 'failed' ? 'bg-danger/5 text-danger' : 'bg-amber-50 text-amber-900'
            }`}
          >
            <p className="font-medium">{note.headline}</p>
            {note.detail && <p className="mt-1 whitespace-pre-wrap break-words text-xs">{note.detail}</p>}
          </div>
        )}
      </Card>

      <section>
        <h2 className="text-lg font-semibold text-dark">Requests</h2>
        {requests.length === 0 ? (
          <p className="mt-2 text-sm text-text-secondary">No requests use this snapshot (it was run again or its requests were deleted).</p>
        ) : (
          <div className="mt-3 space-y-3">
            {requests.map((request) => (
              <Card key={request.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <dl className="grid flex-1 gap-3 sm:grid-cols-3">
                    <Fact label="Business">
                      {request.businessName}
                      {request.source === 'outbound' && (
                        <span className="ml-2 text-xs font-medium text-primary">Outbound</span>
                      )}
                    </Fact>
                    <Fact label="Email">
                      {request.email || '-'}
                      {request.contactConsent && <span className="ml-2 text-xs text-success">OK to contact</span>}
                    </Fact>
                    <Fact label="Service">
                      {request.service}, {request.city}, {request.state}
                    </Fact>
                    <Fact label="Submitted">{formatDateTime(request.createdAt)}</Fact>
                    <Fact label="Verified">{formatDateTime(request.verifiedAt)}</Fact>
                    <Fact label="Report emailed">{formatDateTime(request.reportEmailedAt)}</Fact>
                    <Fact label="IP address">{request.ipAddress ?? '-'}</Fact>
                  </dl>
                  <div className="flex flex-col items-end gap-2">
                    <form action={updateLeadStatus} className="flex items-center gap-2">
                      <input type="hidden" name="requestId" value={request.id} />
                      <input type="hidden" name="runId" value={run.id} />
                      <select
                        name="status"
                        defaultValue={request.leadStatus}
                        aria-label="Prospect status"
                        className="rounded-md border border-border bg-white px-2 py-1.5 text-sm text-dark"
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="rounded-md border border-border bg-white px-3 py-1.5 text-sm font-medium text-dark hover:bg-gray-50"
                      >
                        Save
                      </button>
                    </form>
                    <form action={deleteLead}>
                      <input type="hidden" name="requestId" value={request.id} />
                      <ConfirmSubmit
                        message={`Permanently delete ${request.email}'s request${requests.length === 1 ? ' and this snapshot with all its results' : ''}? This can't be undone.`}
                        className="text-danger hover:bg-danger/5"
                      >
                        Delete
                      </ConfirmSubmit>
                    </form>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-dark">Questions and answers</h2>
        {results.length === 0 ? (
          <p className="mt-2 text-sm text-text-secondary">No results yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-border rounded-lg border border-border bg-white">
            {results.map((result) => {
              const verdict = VERDICTS[verdictOf(result)]
              const citedRivals = result.rivals.filter((r) => r.cited)
              return (
                <details key={result.id} className="group px-4 py-3">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${verdict.className}`}>{verdict.label}</span>
                    <span className="text-xs text-text-secondary">{result.category}</span>
                    <span className="text-dark">{result.query}</span>
                  </summary>
                  <div className="mt-3 space-y-3 text-sm">
                    {result.error && <p className="text-danger">{result.error}</p>}
                    {result.answer && (
                      <p className="whitespace-pre-wrap break-words text-text-secondary">{result.answer}</p>
                    )}
                    {citedRivals.length > 0 && (
                      <p className="text-xs text-text-secondary">
                        Rivals cited: <span className="text-dark">{citedRivals.map((r) => r.host).join(', ')}</span>
                      </p>
                    )}
                    {!result.error && result.answer && (
                      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-secondary">
                        <span>Answer card:</span>
                        {(
                          [
                            ['square', 'outreach', 'Square'],
                            ['wide', 'outreach', 'Wide'],
                            ['square', 'public', 'Square, names blurred'],
                            ['wide', 'public', 'Wide, names blurred'],
                          ] as const
                        ).map(([size, mode, label]) => (
                          <a
                            key={size + mode}
                            href={`/dashboard/aeo/${run.id}/card?result=${result.id}&size=${size}&mode=${mode}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline"
                          >
                            {label}
                          </a>
                        ))}
                      </p>
                    )}
                    {result.sources.length > 0 && (
                      <ol className="list-decimal space-y-1 pl-5 text-xs">
                        {result.sources.map((source, index) => {
                          const href = safeHref(source.url)
                          return (
                            <li key={`${source.url}-${index}`} className="break-all text-text-secondary">
                              {href ? (
                                <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-primary hover:underline">
                                  {source.title || source.url}
                                </a>
                              ) : (
                                source.title || source.url
                              )}
                              {source.cited && <span className="ml-1 text-success">cited</span>}
                            </li>
                          )
                        })}
                      </ol>
                    )}
                    <p className="text-xs text-text-secondary">
                      {result.engine} {result.model} · {result.searches} searches · {result.inputTokens} in / {result.outputTokens} out · {usd(result.costUsd)}
                    </p>
                  </div>
                </details>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
