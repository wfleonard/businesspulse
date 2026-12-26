import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { ReportViewBeacon } from '@/components/aeo/ReportViewBeacon'
import { bookingUrl } from '@/lib/aeo/booking'
import { offersMonitor } from '@/lib/aeo/monitor'
import { pulsePriceCents } from '@/lib/aeo/payments'

const PULSE_PRICE_USD = Math.round(pulsePriceCents() / 100)
import { Breadcrumbs, type Crumb } from '@/components/ui/Breadcrumbs'
import { Card } from '@/components/ui/Card'
import { getSession, isAdmin } from '@/lib/session'
import { loadReport, siteList, type LoadedReport, type ReportSummary, type Verdict } from '@/lib/aeo/report'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'AI visibility snapshot | BusinessPulse',
  robots: { index: false, follow: false },
}

type Props = {
  params: Promise<{ publicId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const ENGINE_NAMES: Record<string, string> = {
  perplexity: 'Perplexity',
  openai: 'ChatGPT',
  claude: 'Claude',
}

const VERDICTS: Record<Verdict, { label: string; className: string }> = {
  cited: { label: 'Your site cited', className: 'bg-success/10 text-success' },
  directory: { label: 'Only through a directory', className: 'bg-amber-100 text-amber-800' },
  named: { label: 'Named, not linked', className: 'bg-amber-100 text-amber-800' },
  absent: { label: 'Not mentioned', className: 'bg-danger/10 text-danger' },
  no_search: { label: 'Answered without searching', className: 'bg-gray-100 text-text-secondary' },
  error: { label: 'No answer', className: 'bg-gray-100 text-text-secondary' },
}

function formatDate(date: Date | null): string {
  return date ? new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(date) : ''
}

function Shell({ children, crumbs }: { children: React.ReactNode; crumbs?: Crumb[] }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:py-14">
      <Link href="/" className="inline-block" aria-label="BusinessPulse home">
        <Image
          src="/business-pulse-logo.webp"
          alt="BusinessPulse"
          width={1135}
          height={853}
          priority
          className="h-auto w-36 sm:w-44"
        />
      </Link>
      {crumbs && (
        <div className="mt-6">
          <Breadcrumbs items={crumbs} />
        </div>
      )}
      {children}
    </main>
  )
}

function scoreLine(summary: ReportSummary, report: LoadedReport): string {
  const { citedCount, answeredCount } = summary
  const anySite = siteList(report.domain, report.otherDomains, 'or')
  const subject = report.otherDomains.length ? 'Your sites were' : `${report.domain} was`
  if (answeredCount === 0) return 'AI search did not return answers for these questions.'
  if (citedCount === 0) return `AI search didn't cite ${anySite} on any of these questions.`
  if (citedCount * 2 < answeredCount) return `${subject} cited on fewer than half of these questions.`
  return `${subject} cited on most of these questions.`
}

/** Through /book when a booking page is set, so the click is recorded against this report. */
function callToAction(publicId: string): string | null {
  if (bookingUrl()) return `/book?r=${encodeURIComponent(publicId)}`
  const contact = process.env.AEO_CONTACT_EMAIL
  return contact ? `mailto:${contact}?subject=${encodeURIComponent('Full AI visibility audit')}` : null
}

/**
 * `full` is the signed-in view: every question and its whole answer, without
 * the sales cards, and without counting as a customer's report view.
 */
/** Back to where a signed-in person opened this from. A visitor with only the link gets none. */
function crumbsFor(report: LoadedReport, viewer: 'admin' | 'customer'): Crumb[] {
  if (viewer === 'customer') return [{ label: 'Your reports', href: '/account/reports' }, { label: 'Free snapshot' }]
  if (report.tier === 'pulse' || report.tier === 'monitor') {
    return [
      { label: 'Clients', href: '/dashboard/pulse' },
      ...(report.businessId ? [{ label: report.businessName, href: `/dashboard/pulse/${report.businessId}` }] : []),
      { label: 'Report' },
    ]
  }
  return [
    { label: 'Prospects', href: '/dashboard/aeo' },
    { label: report.businessName, href: `/dashboard/aeo/${report.runId}` },
    { label: 'Report' },
  ]
}

function Report({
  report,
  summary,
  full,
  admin,
  crumbs,
}: {
  report: LoadedReport
  summary: ReportSummary
  full: boolean
  admin: boolean
  crumbs?: Crumb[]
}) {
  const engineNames = report.engines.map((e) => ENGINE_NAMES[e.engine] ?? e.engine)
  const assistants = engineNames.length ? engineNames.join(', ') : 'AI search'
  // Scores count only answered questions: one AI search never answered isn't a miss.
  const remaining = Math.max(0, summary.answeredCount - summary.examples.length)
  const unanswered = summary.questionCount - summary.answeredCount
  const cta = callToAction(report.publicId)

  return (
    <Shell crumbs={crumbs}>
      {admin && (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-md border border-border bg-white px-3 py-2 text-xs text-text-secondary">
          {full ? (
            <span>
              Full report: every question, visible only when signed in.{' '}
              <Link href={'/report/' + report.publicId} className="text-primary hover:underline">
                Customer view
              </Link>
            </span>
          ) : (
            <span>
              Customer view.{' '}
              <Link href={'/report/' + report.publicId + '?full=1'} className="text-primary hover:underline">
                Full report
              </Link>
            </span>
          )}
        </p>
      )}
      {!full && <ReportViewBeacon publicId={report.publicId} />}
      <h1 className="mt-5 text-3xl font-bold tracking-tight text-dark sm:text-4xl">
        AI visibility snapshot for {report.businessName}
      </h1>
      <p className="mt-2 text-sm text-text-secondary">
        {siteList(report.domain, report.otherDomains, 'and')} · {formatDate(report.finishedAt)}
      </p>

      <Card className="mt-8">
        <p className="text-sm font-medium text-text-secondary">
          {report.otherDomains.length ? 'Your websites were cited on' : 'Your website was cited on'}
        </p>
        <p className="mt-1 text-4xl font-bold text-dark">
          {summary.citedCount} <span className="text-2xl font-semibold text-text-secondary">of {summary.answeredCount} questions</span>
        </p>
        <p className="mt-3 text-sm text-dark">{scoreLine(summary, report)}</p>
        {summary.namedCount > 0 && (
          <p className="mt-1 text-sm text-text-secondary">
            {`On ${summary.namedCount} more, the answer named your business but didn't link to your site.`}
          </p>
        )}
        {unanswered > 0 && (
          <p className="mt-1 text-sm text-text-secondary">
            {unanswered === 1
              ? "1 more question couldn't be checked because AI search didn't answer it, so it isn't counted."
              : `${unanswered} more questions couldn't be checked because AI search didn't answer them, so they aren't counted.`}
          </p>
        )}
        {report.panelSource === 'generated' && (
          <p className="mt-3 border-t border-border pt-3 text-xs text-text-secondary">
            We don&apos;t have a prepared question set for your field yet, so these questions were written from your
            website. Treat this score as a rough guide rather than a benchmark.
            {offersMonitor(report.requestSource) && (
              <>
                {' '}
                Want questions checked against your business?{' '}
                <a href={`/monitor/interest?r=${encodeURIComponent(report.publicId)}`} className="text-primary hover:underline">
                  A Pulse report
                </a>{' '}
                reads your whole site, you confirm what you sell, and we review every question before it runs.
              </>
            )}
          </p>
        )}
      </Card>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-dark">By type of question</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <tbody>
              {summary.categories.map((c) => (
                <tr key={c.category} className="border-b border-border last:border-0">
                  <td className="py-2 pr-4 text-dark">{c.label}</td>
                  <td className="w-1/2 py-2 pr-4">
                    <div className="h-2 rounded bg-gray-100">
                      <div
                        className="h-2 rounded bg-primary"
                        style={{ width: `${c.questions ? (c.cited / c.questions) * 100 : 0}%` }}
                      />
                    </div>
                  </td>
                  <td className="whitespace-nowrap py-2 text-right text-text-secondary">
                    {c.cited} of {c.questions} cited
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {summary.rivals.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-dark">Sites cited instead</h2>
          <p className="mt-1 text-sm text-text-secondary">The websites AI search pointed buyers to most often.</p>
          <ol className="mt-3 space-y-2">
            {summary.rivals.map((rival) => (
              <li key={rival.host} className="flex items-center justify-between gap-4 text-sm">
                <span className="min-w-0 truncate text-dark">
                  {rival.host}
                  {rival.directory && (
                    <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-text-secondary">directory</span>
                  )}
                </span>
                <span className="whitespace-nowrap text-text-secondary">
                  {rival.questions} {rival.questions === 1 ? 'question' : 'questions'}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {summary.examples.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-dark">
            {full ? `Every question (${summary.examples.length})` : 'What AI search said'}
          </h2>
          <div className="mt-3 space-y-4">
            {summary.examples.map((example) => (
              <Card key={example.query} className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-text-secondary">{example.label}</span>
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${VERDICTS[example.verdict].className}`}>
                    {VERDICTS[example.verdict].label}
                  </span>
                </div>
                <p className="mt-2 font-medium text-dark">&ldquo;{example.query}&rdquo;</p>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-text-secondary">
                  {example.excerpt || "AI search didn't answer this question."}
                </p>
                {example.citedInstead.length > 0 && example.verdict !== 'cited' && (
                  <p className="mt-3 text-xs text-text-secondary">
                    Cited instead: <span className="text-dark">{example.citedInstead.join(', ')}</span>
                  </p>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      {!full && (
        <Card className="mt-10 border-primary/30 bg-primary/5">
          <h2 className="text-lg font-semibold text-dark">See the full picture</h2>
          <p className="mt-2 text-sm text-dark">The full audit from Saxon AEO covers:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-dark">
            {remaining > 0 && <li>The other {remaining} questions and every answer</li>}
            <li>ChatGPT and Claude side by side with Perplexity</li>
            <li>A plan to get your site cited</li>
          </ul>
          {cta && (
            <a
              href={cta}
              className="mt-5 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
            >
              Book a call
            </a>
          )}
        </Card>
      )}

      {!full && offersMonitor(report.requestSource) && (
        <Card className="mt-4">
          <h2 className="text-lg font-semibold text-dark">Doing the work yourself?</h2>
          <p className="mt-2 text-sm text-dark">
            A Pulse report asks your own buyer questions, written from your website, on ChatGPT, Claude, Perplexity, and
            Gemini, and shows who they cite instead and what to fix. ${PULSE_PRICE_USD} per report, no subscription.
          </p>
          <a
            href={`/monitor/interest?r=${encodeURIComponent(report.publicId)}`}
            className="mt-4 inline-flex rounded-md border border-primary px-4 py-2 text-sm font-medium text-primary hover:bg-primary/5"
          >
            See the full report
          </a>
        </Card>
      )}

      <section className="mt-10 text-xs leading-relaxed text-text-secondary">
        <h2 className="text-sm font-semibold text-dark">How this was measured</h2>
        <p className="mt-2">
          We asked {assistants} {summary.questionCount} questions that buyers ask about businesses like yours,
          on {formatDate(report.finishedAt)}, and checked whether each answer cited {siteList(report.domain, report.otherDomains, 'or')}. AI answers
          change as the models and the web change, so treat this as a snapshot rather than a ranking.
        </p>
      </section>
    </Shell>
  )
}

export default async function ReportPage({ params, searchParams }: Props) {
  const { publicId } = await params
  // The full view is for us: admins only. Anyone else asking for it, customers included, gets the customer's report.
  const session = await getSession()
  const admin = isAdmin(session)
  const full = (await searchParams).full === '1' && admin
  const report = await loadReport(publicId, full ? 'full' : 'highlights')
  if (!report) notFound()
  // Pulse and monitor reports aren't public links: clients read them in their account.
  if ((report.tier === 'pulse' || report.tier === 'monitor') && !admin) notFound()
  const crumbs = session ? crumbsFor(report, admin ? 'admin' : 'customer') : undefined

  if (report.status === 'queued' || report.status === 'running') {
    return (
      <Shell crumbs={crumbs}>
        <AutoRefresh seconds={15} />
        <Card className="mt-8 text-center">
          <h1 className="text-xl font-bold text-dark">Your report is being prepared</h1>
          <p className="mt-3 text-sm text-text-secondary">
            We&apos;re asking AI search about {report.businessName}. This usually takes a few minutes. This page
            updates on its own, and we&apos;ll email you when it&apos;s ready.
          </p>
        </Card>
      </Shell>
    )
  }

  if (report.status === 'failed' || !report.summary) {
    return (
      <Shell crumbs={crumbs}>
        <Card className="mt-8 text-center">
          <h1 className="text-xl font-bold text-dark">We couldn&apos;t finish this report</h1>
          <p className="mt-3 text-sm text-text-secondary">
            Something went wrong on our side while checking {report.domain}. We&apos;ve been notified and will look
            into it.
          </p>
        </Card>
      </Shell>
    )
  }

  return <Report report={report} summary={report.summary} full={full} admin={admin} crumbs={crumbs} />
}
