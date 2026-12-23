import Link from 'next/link'
import { Card } from '@/components/ui/Card'
import { ENGINE_LABELS, pulseCategoryLabel } from '@/lib/aeo/pulse-report'
import { cleanAnswer } from '@/lib/aeo/report'
import { monitoringSummary, type RunDetail } from '@/lib/aeo/visibility-data'
import { isUsable, mentions } from '@/lib/aeo/visibility'
import { linkedHosts } from '@/lib/aeo/links'
import {
  answersHref,
  filterAnswers,
  readAnswerFilter,
  SHOWS,
  type AnswerFilter,
  type AnswerRow,
  type Show,
} from '@/lib/aeo/visibility-view'
import { cn } from '@/lib/utils'

const SHOW_LABEL: Record<Show, string> = {
  all: 'All answers',
  mentioned: 'Mention you',
  recommended: 'Recommend you',
  top: 'Top 3',
  cited: 'Link to your site',
  missed: 'Leave you out',
  unusable: 'Not usable',
}

function badges(r: AnswerRow): { text: string; className: string }[] {
  const good = 'bg-success/10 text-success'
  const mid = 'bg-amber-100 text-amber-800'
  const quiet = 'bg-gray-100 text-text-secondary'
  if (!isUsable(r)) return [{ text: r.error || !r.answer?.trim() ? 'No answer' : 'Couldn’t be read', className: quiet }]
  const out: { text: string; className: string }[] = []
  if (r.recommended) out.push({ text: r.recPosition ? `Recommends you, #${r.recPosition}` : 'Recommends you', className: good })
  else if (r.recStance === 'negative') out.push({ text: 'Unfavorable', className: 'bg-danger/10 text-danger' })
  else if (mentions(r)) out.push({ text: 'Mentions you', className: mid })
  if (r.ownCited) out.push({ text: 'Links to your site', className: good })
  return out.length ? out : [{ text: 'Leaves you out', className: quiet }]
}

function hostNote(f: AnswerFilter): string | null {
  if (!f.host) return null
  if (f.as === 'recommended') return `that recommend ${f.host}`
  if (f.as === 'instead') return `that recommend ${f.host} and not you`
  return `that link to ${f.host}`
}

/** The answers behind a number on the dashboard, with the same filter that counted them. */
export async function AnswersView({
  business,
  run,
  base,
  params,
}: {
  business: { id: string; seller: boolean }
  run: RunDetail
  base: string
  params: Record<string, string | string[] | undefined>
}) {
  const filter = readAnswerFilter(params)
  const rows = filterAnswers(run.answers, filter)
  const timeZone = (await monitoringSummary(business.id))?.timezone ?? 'America/New_York'
  const date = run.at.toLocaleDateString('en-US', { timeZone, month: 'long', day: 'numeric', year: 'numeric' })
  const back = new URLSearchParams({ run: run.publicId, ...(filter.engine && { engine: filter.engine }) })
  const about = [
    filter.engine && `from ${ENGINE_LABELS[filter.engine]}`,
    filter.category && `to “${pulseCategoryLabel(filter.category, business.seller)}” questions`,
    hostNote(filter),
  ].filter(Boolean)

  return (
    <div>
      <Link href={`${base}?${back}`} className="text-sm text-primary hover:underline">
        Back to the dashboard
      </Link>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-dark">Answers from {date}</h1>
      <nav aria-label="Answers to show" className="mt-4 flex flex-wrap gap-1.5 text-sm">
        {SHOWS.map((s) => (
          <Link
            key={s}
            href={answersHref(base, run.publicId, { ...filter, show: s })}
            aria-current={filter.show === s ? 'true' : undefined}
            className={cn(
              'rounded-full border px-3 py-1',
              filter.show === s ? 'border-primary bg-primary text-white' : 'border-border bg-white text-dark hover:bg-gray-50'
            )}
          >
            {SHOW_LABEL[s]}
          </Link>
        ))}
      </nav>
      <p className="mt-4 text-sm text-text-secondary">
        {rows.length} {rows.length === 1 ? 'answer' : 'answers'} {about.join(' ')}
        {about.length > 0 && (
          <>
            {' · '}
            <Link href={answersHref(base, run.publicId, { show: filter.show })} className="text-primary hover:underline">
              Clear
            </Link>
          </>
        )}
      </p>

      {rows.length === 0 ? (
        <Card className="mt-4">
          <p className="text-sm text-text-secondary">No answers match.</p>
        </Card>
      ) : (
        <ul className="mt-4 space-y-2">
          {rows.map((r) => {
            const linked = linkedHosts(r)
            return (
              <li key={r.id}>
                <details className="rounded-lg border border-border bg-white">
                  <summary className="cursor-pointer list-none px-4 py-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-dark">“{r.query}”</span>
                      <span className="text-xs text-text-secondary">{ENGINE_LABELS[r.engine] ?? r.engine}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {badges(r).map((b) => (
                        <span key={b.text} className={cn('rounded px-2 py-0.5 text-xs', b.className)}>
                          {b.text}
                        </span>
                      ))}
                    </div>
                    {isUsable(r) && r.recExcerpt && (
                      <p className="mt-2 border-l-2 border-border pl-3 text-sm text-text-secondary">{cleanAnswer(r.recExcerpt, 300)}</p>
                    )}
                  </summary>
                  <div className="border-t border-border px-4 py-3">
                    <p className="whitespace-pre-line text-sm text-text-secondary">
                      {cleanAnswer(r.answer ?? '', Number.POSITIVE_INFINITY) || 'The assistant didn’t return an answer.'}
                    </p>
                    {r.recRivals.length > 0 && (
                      <p className="mt-3 text-xs text-text-secondary">Also recommends: {r.recRivals.join(', ')}</p>
                    )}
                    {linked.length > 0 && <p className="mt-1 text-xs text-text-secondary">Links to: {linked.join(', ')}</p>}
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
