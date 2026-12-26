import Link from 'next/link'
import type { AccountReport } from '@/lib/account/business'
import { reportHref } from '@/lib/account/next-step'

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

const KIND: Record<AccountReport['kind'], string> = {
  pulse: 'AI search report',
  recheck: '30-day re-check',
  snapshot: 'Free snapshot',
}

function reportSummary(report: AccountReport): string {
  if (report.status === 'queued' || report.status === 'running') return 'Running now'
  if (report.status === 'failed') return 'Didn’t finish'
  return `Cited on ${report.citedCount} of ${report.questionCount} questions`
}

/** A customer's reports: what each one is, when it ran, and what it found. */
export function ReportList({ reports }: { reports: AccountReport[] }) {
  return (
    <ul className="mt-4 divide-y divide-border">
      {reports.map((report) => (
        <li key={report.publicId} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div>
            <p className="text-sm font-medium text-dark">
              {KIND[report.kind]} · {report.domain}
            </p>
            <p className="text-xs text-text-secondary">
              {dateFormat.format(report.createdAt)} · {reportSummary(report)}
            </p>
          </div>
          {report.status === 'done' && (
            <Link href={reportHref(report)} className="text-sm font-medium text-primary hover:underline">
              View report
            </Link>
          )}
        </li>
      ))}
    </ul>
  )
}
