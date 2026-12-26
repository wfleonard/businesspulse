import Link from 'next/link'
import { Card } from '@/components/ui/Card'
import { AutoRefresh } from '@/components/aeo/AutoRefresh'
import { ENGINE_LABELS, pulseCategoryLabel } from '@/lib/aeo/pulse-report'
import {
  dismissedCompetitors,
  listScoredRuns,
  loadMonitorRun,
  monitoringSummary,
  type MonitoringSummary,
  type RunDetail,
} from '@/lib/aeo/visibility-data'
import {
  answersHref,
  categoryCounts,
  citedSources,
  competitors,
  countAnswers,
  ENGINE_ORDER,
  engineParam,
  filterAnswers,
  latestState,
  NO_FILTER,
  RANGES,
  rangeParam,
  silentEngines,
  trendRows,
  type AnswerFilter,
  type LatestState,
  type Range,
  type SourceKind,
  type TrendRow,
} from '@/lib/aeo/visibility-view'
import { cn } from '@/lib/utils'
import { TrendChart } from './TrendChart'

const LIST_LENGTH = 15

function day(date: Date, timeZone: string): string {
  return date.toLocaleDateString('en-US', { timeZone, month: 'short', day: 'numeric', year: 'numeric' })
}

function list(names: string[]): string {
  return new Intl.ListFormat('en-US', { type: 'conjunction' }).format(names)
}

function signed(n: number): string {
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}`
}

const sectionId = (title: string) => title.toLowerCase().replace(/\W+/g, '-')

function Section({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={sectionId(title)} className="mt-10 scroll-mt-6">
      <h2 className="text-xl font-semibold text-dark">{title}</h2>
      {intro && <p className="mt-1 text-sm text-text-secondary">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** A count that opens the answers behind it. */
function Count({ n, href, of }: { n: number; href: string; of?: number }) {
  const text = of === undefined ? String(n) : `${n} of ${of}`
  return n > 0 ? (
    <Link href={href} className="font-medium text-primary hover:underline">
      {text}
    </Link>
  ) : (
    <span className="text-text-secondary">{text}</span>
  )
}

function Pills({ label, items }: { label: string; items: { text: string; href: string; on: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-1.5 text-sm">
      {items.map((i) => (
        <Link
          key={i.text}
          href={i.href}
          scroll={false}
          aria-current={i.on ? 'true' : undefined}
          className={cn(
            'rounded-full border px-3 py-1',
            i.on ? 'border-primary bg-primary text-white' : 'border-border bg-white text-dark hover:bg-gray-50'
          )}
        >
          {i.text}
        </Link>
      ))}
    </nav>
  )
}

function StateNotice({ state, schedule }: { state: LatestState; schedule: MonitoringSummary | null }) {
  if (state === 'running' || state === 'scoring') {
    return (
      <p className="mt-6 rounded-md bg-primary/10 px-3 py-2 text-sm text-dark">
        {state === 'running'
          ? 'A new check is running: we’re asking the AI assistants your questions. It usually takes 30 to 60 minutes, and this page updates on its own.'
          : 'The latest check is finished and being scored. This page updates on its own.'}
      </p>
    )
  }
  if (state === 'failed') {
    return (
      <p className="mt-6 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
        The latest check didn&apos;t finish, so it has no score.
        {schedule?.enabled && schedule.nextDueAt ? ` The next one is set for ${day(schedule.nextDueAt, schedule.timezone)}.` : ''}
      </p>
    )
  }
  return null
}

const KIND_LABEL: Record<SourceKind, string> = {
  yours: 'Your site',
  directory: 'Directory or marketplace',
  reference: 'Reference',
  other: 'Other site',
}

const cell = 'py-2 pr-4'
const head = 'py-2 pr-4 font-medium'

function TrendSection({
  rows,
  timeZone,
  selected,
  hrefFor,
}: {
  rows: TrendRow[]
  timeZone: string
  selected: string
  hrefFor: (run: string) => string
}) {
  const scored = rows.filter((r) => r.score !== null)
  const oldestFirst = [...rows].reverse()
  return (
    <>
      <Card>
        {scored.length >= 2 ? (
          <TrendChart
            label={`Line chart of the visibility score over ${rows.length} checks. The table below has the same numbers.`}
            points={oldestFirst.map((r) => ({
              at: r.at.getTime(),
              date: day(r.at, timeZone),
              score: r.score,
              change: r.change,
              newBaseline: r.newBaseline,
              segment: r.segment,
            }))}
          />
        ) : (
          <p className="text-sm text-text-secondary">
            {rows.length === 0 ? 'No checks in this date range.' : 'The trend line starts once two checks have a score.'}
          </p>
        )}
        {rows.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-secondary">
                <tr>
                  <th className={head}>Check</th>
                  <th className={head}>Score</th>
                  <th className={head}>Change</th>
                  <th className={head}>Answers used</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={cn('border-t border-border', r.publicId === selected && 'bg-gray-50')}>
                    <td className={cell}>
                      {r.publicId === selected ? (
                        <span className="font-medium text-dark">{day(r.at, timeZone)} (shown)</span>
                      ) : (
                        <Link href={hrefFor(r.publicId)} className="text-primary hover:underline">
                          {day(r.at, timeZone)}
                        </Link>
                      )}
                    </td>
                    <td className={cn(cell, r.score === null ? 'text-text-secondary' : 'font-medium text-dark')}>
                      {r.score === null ? 'Not enough data' : r.score.toFixed(1)}
                    </td>
                    <td className={cn(cell, 'text-text-secondary')}>
                      {r.newBaseline ? 'New baseline' : r.change === null ? '-' : signed(r.change)}
                    </td>
                    <td className={cn(cell, 'text-text-secondary')}>
                      {r.usable} of {r.planned}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {rows.some((r) => r.newBaseline) && (
        <p className="mt-2 text-xs text-text-secondary">
          A new baseline starts when your questions or an assistant&apos;s model change. Scores from before and after it
          aren&apos;t compared.
        </p>
      )}
    </>
  )
}

function CompetitorForm({
  host,
  intent,
  back,
  action,
}: {
  host: string
  intent: 'dismiss' | 'restore'
  back: string
  action: (formData: FormData) => Promise<void>
}) {
  return (
    <form action={action} className="inline">
      <input type="hidden" name="host" value={host} />
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="back" value={back} />
      <button
        type="submit"
        aria-label={`${intent === 'dismiss' ? 'Remove' : 'Put back'} ${host}`}
        className="text-xs text-text-secondary hover:text-dark hover:underline"
      >
        {intent === 'dismiss' ? 'Remove' : 'Put back'}
      </button>
    </form>
  )
}

function RunSections({
  run,
  engine,
  base,
  seller,
  back,
  dismissed,
  competitorAction,
}: {
  run: RunDetail
  engine: string | null
  base: string
  seller: boolean
  back: string
  dismissed: string[]
  competitorAction: (formData: FormData) => Promise<void>
}) {
  const rows = filterAnswers(run.answers, { ...NO_FILTER, engine })
  const counts = countAnswers(rows)
  const link = (f: Partial<AnswerFilter>) => answersHref(base, run.publicId, { engine, ...f })
  const rivals = competitors(rows, new Set(dismissed))
  const sources = citedSources(rows, run)
  const tiles = [
    { label: 'Mention you', n: counts.mentioned, show: 'mentioned', note: 'The answer names your business' },
    { label: 'Recommend you', n: counts.recommended, show: 'recommended', note: 'It suggests you as a choice' },
    { label: 'Rank you in the top 3', n: counts.top, show: 'top', note: 'You’re among the first three businesses named' },
    { label: 'Link to your site', n: counts.cited, show: 'cited', note: 'Your website is a cited source' },
  ] as const

  return (
    <>
      <Section title="What the answers say" intro={`From ${counts.usable} usable answers. Select any number to read the answers behind it.`}>
        <div className="grid gap-4 sm:grid-cols-2">
          {tiles.map((t) => (
            <Card key={t.show} className="p-4">
              <p className="text-sm text-text-secondary">{t.label}</p>
              <p className="mt-1 text-2xl font-semibold">
                <Count n={t.n} of={counts.usable} href={link({ show: t.show })} />
              </p>
              <p className="mt-1 text-xs text-text-secondary">{t.note}</p>
            </Card>
          ))}
        </div>
      </Section>

      {!engine && (
        <Section title="By assistant">
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-secondary">
                <tr>
                  <th className={head}>Assistant</th>
                  <th className={head}>Score</th>
                  <th className={head}>Mention you</th>
                  <th className={head}>Recommend you</th>
                  <th className={head}>Link to you</th>
                  <th className={head}>Answers used</th>
                </tr>
              </thead>
              <tbody>
                {ENGINE_ORDER.filter((e) => run.engines.includes(e)).map((e) => {
                  const c = countAnswers(filterAnswers(run.answers, { ...NO_FILTER, engine: e }))
                  const s = run.slices.get(`engine:${e}`)
                  const to = (show: AnswerFilter['show']) => answersHref(base, run.publicId, { engine: e, show })
                  return (
                    <tr key={e} className="border-t border-border">
                      <td className={cn(cell, 'font-medium text-dark')}>{ENGINE_LABELS[e]}</td>
                      <td className={cn(cell, s?.score == null && 'text-text-secondary')}>
                        {s?.score == null ? 'Not enough data' : s.score.toFixed(1)}
                      </td>
                      <td className={cell}>
                        <Count n={c.mentioned} href={to('mentioned')} />
                      </td>
                      <td className={cell}>
                        <Count n={c.recommended} href={to('recommended')} />
                      </td>
                      <td className={cell}>
                        <Count n={c.cited} href={to('cited')} />
                      </td>
                      <td className={cn(cell, 'text-text-secondary')}>
                        {c.usable} of {s?.planned ?? c.usable}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
        </Section>
      )}

      <Section title="By type of question">
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-text-secondary">
              <tr>
                <th className={head}>Type</th>
                <th className={head}>Mention you</th>
                <th className={head}>Recommend you</th>
                <th className={head}>Link to you</th>
                <th className={head}>Answers used</th>
              </tr>
            </thead>
            <tbody>
              {categoryCounts(rows).map((c) => (
                <tr key={c.category} className="border-t border-border">
                  <td className={cn(cell, 'text-dark')}>{pulseCategoryLabel(c.category, seller)}</td>
                  <td className={cell}>
                    <Count n={c.mentioned} href={link({ category: c.category, show: 'mentioned' })} />
                  </td>
                  <td className={cell}>
                    <Count n={c.recommended} href={link({ category: c.category, show: 'recommended' })} />
                  </td>
                  <td className={cell}>
                    <Count n={c.cited} href={link({ category: c.category, show: 'cited' })} />
                  </td>
                  <td className={cn(cell, 'text-text-secondary')}>{c.usable}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Section>

      <Section
        title="Competitors"
        intro="Other businesses’ websites in the same answers. Remove any that don’t compete with you; your score doesn’t change."
      >
        <Card className="overflow-x-auto">
          {rivals.length === 0 ? (
            <p className="text-sm text-text-secondary">No competitor sites in these answers.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-secondary">
                <tr>
                  <th className={head}>Website</th>
                  <th className={head}>Recommended</th>
                  <th className={head}>Recommended without you</th>
                  <th className={head}>Linked</th>
                  <th className={head} aria-label="Remove" />
                </tr>
              </thead>
              <tbody>
                {rivals.slice(0, LIST_LENGTH).map((r) => (
                  <tr key={r.host} className="border-t border-border">
                    <td className={cn(cell, 'text-dark')}>{r.host}</td>
                    <td className={cell}>
                      <Count n={r.recommended} href={link({ host: r.host, as: 'recommended' })} />
                    </td>
                    <td className={cell}>
                      <Count n={r.instead} href={link({ host: r.host, as: 'instead' })} />
                    </td>
                    <td className={cell}>
                      <Count n={r.cited} href={link({ host: r.host, as: 'cited' })} />
                    </td>
                    <td className={cn(cell, 'text-right')}>
                      <CompetitorForm host={r.host} intent="dismiss" back={back} action={competitorAction} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {rivals.length > LIST_LENGTH && (
            <p className="mt-3 text-xs text-text-secondary">
              Showing the top {LIST_LENGTH} of {rivals.length}.
            </p>
          )}
          {dismissed.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-xs text-text-secondary">Removed ({dismissed.length})</summary>
              <ul className="mt-2 space-y-1">
                {dismissed.map((h) => (
                  <li key={h} className="text-dark">
                    {h} <CompetitorForm host={h} intent="restore" back={back} action={competitorAction} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>
      </Section>

      <Section title="Sites the answers link to" intro="Where the assistants say their information came from.">
        <Card className="overflow-x-auto">
          {sources.length === 0 ? (
            <p className="text-sm text-text-secondary">These answers don&apos;t link to any website.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-secondary">
                <tr>
                  <th className={head}>Website</th>
                  <th className={head}>Type</th>
                  <th className={head}>Answers</th>
                </tr>
              </thead>
              <tbody>
                {sources.slice(0, LIST_LENGTH).map((s) => (
                  <tr key={s.host} className="border-t border-border">
                    <td className={cn(cell, s.kind === 'yours' ? 'font-medium text-dark' : 'text-dark')}>{s.host}</td>
                    <td className={cn(cell, 'text-text-secondary')}>{KIND_LABEL[s.kind]}</td>
                    <td className={cell}>
                      <Count n={s.answers} href={link({ host: s.host })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {sources.length > LIST_LENGTH && (
            <p className="mt-3 text-xs text-text-secondary">
              Showing the top {LIST_LENGTH} of {sources.length}.
            </p>
          )}
        </Card>
      </Section>
    </>
  )
}

/**
 * The visibility dashboard (docs/bp2/bp2-build-plan.md, M3), shared by the
 * customer's account and the admin's business page. The caller has already
 * proved the business id; `base` is this page's path, which the links build on.
 */
export async function VisibilityView({
  business,
  base,
  params,
  competitorAction,
}: {
  business: { id: string; name: string; seller: boolean }
  base: string
  params: Record<string, string | string[] | undefined>
  competitorAction: (formData: FormData) => Promise<void>
}) {
  const engine = engineParam(params)
  const range = rangeParam(params)
  const [schedule, runs, dismissed] = await Promise.all([
    monitoringSummary(business.id),
    listScoredRuns(business.id, engine ? `engine:${engine}` : 'overall'),
    dismissedCompetitors(business.id),
  ])
  const timeZone = schedule?.timezone ?? 'America/New_York'
  const state = latestState(runs)
  const wanted = typeof params.run === 'string' ? params.run : null
  const all = trendRows(runs, 'all')
  const shown = all.find((r) => r.publicId === wanted) ?? all[0] ?? null
  const run = shown ? await loadMonitorRun(business.id, shown.publicId) : null

  const href = (over: { engine?: string | null; range?: Range; run?: string | null }) => {
    const next = { engine, range, run: wanted && shown?.publicId === wanted ? wanted : null, ...over }
    const q = new URLSearchParams()
    if (next.engine) q.set('engine', next.engine)
    if (next.range !== '12m') q.set('range', next.range)
    if (next.run) q.set('run', next.run)
    return q.size ? `${base}?${q}` : base
  }

  const title = (
    <>
      <p className="text-sm font-medium text-primary">AI visibility</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-dark">{business.name}</h1>
    </>
  )
  const waiting = state === 'running' || state === 'scoring'

  if (!shown || !run) {
    return (
      <div>
        {waiting && <AutoRefresh seconds={30} />}
        {title}
        {state === 'none' ? (
          <Card className="mt-8">
            <h2 className="text-lg font-semibold text-dark">No checks yet</h2>
            <p className="mt-2 text-sm text-text-secondary">
              {schedule?.enabled && schedule.nextDueAt
                ? `Your first check is set for ${day(schedule.nextDueAt, timeZone)}. We’ll ask ChatGPT, Claude, Perplexity, and Gemini your buyer questions, and your score will show up here.`
                : 'Your score will show up here after the first check of your buyer questions.'}
            </p>
          </Card>
        ) : (
          <StateNotice state={state} schedule={schedule} />
        )}
      </div>
    )
  }

  const silent = silentEngines(run.answers, engine ? [engine] : run.engines)
  const missing = (shown.planned ?? 0) - (shown.usable ?? 0)

  return (
    <div>
      {waiting && <AutoRefresh seconds={30} />}
      {title}
      <p className="mt-2 text-sm text-text-secondary">
        Check of {day(shown.at, timeZone)}
        {shown.publicId !== all[0].publicId && (
          <>
            {' · '}
            <Link href={href({ run: null })} className="text-primary hover:underline">
              Show the latest
            </Link>
          </>
        )}
        {schedule?.enabled && schedule.nextDueAt && ` · Next check ${day(schedule.nextDueAt, timeZone)}`}
      </p>
      <StateNotice state={state} schedule={schedule} />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Pills
          label="Assistant"
          items={[
            { text: 'All assistants', href: href({ engine: null }), on: !engine },
            ...ENGINE_ORDER.map((e) => ({ text: ENGINE_LABELS[e], href: href({ engine: e }), on: engine === e })),
          ]}
        />
        <Pills
          label="Date range"
          items={(Object.keys(RANGES) as Range[]).map((r) => ({ text: RANGES[r], href: href({ range: r }), on: range === r }))}
        />
      </div>
      <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {['Score over time', 'What the answers say', ...(engine ? [] : ['By assistant']), 'By type of question', 'Competitors', 'Sites the answers link to'].map((t) => (
          <a key={t} href={`#${sectionId(t)}`} className="text-primary hover:underline">
            {t}
          </a>
        ))}
      </nav>

      <Card className="mt-6">
        <p className="text-sm text-text-secondary">
          AI visibility score{engine ? ` on ${ENGINE_LABELS[engine]}` : ''}
        </p>
        {shown.score === null ? (
          <>
            <p className="mt-1 text-2xl font-bold text-dark">Not enough data</p>
            <p className="mt-2 text-sm text-text-secondary">
              Only {shown.usable} of {shown.planned} answers could be used. A score needs at least 10 answers and 70% of
              those we ask for.
            </p>
          </>
        ) : (
          <p className="mt-1 text-4xl font-bold text-dark">
            {shown.score.toFixed(1)} <span className="text-base font-normal text-text-secondary">out of 100</span>
          </p>
        )}
        {shown.newBaseline ? (
          <p className="mt-2 text-sm text-text-secondary">
            This check started a new baseline, so it isn&apos;t compared with earlier ones.
          </p>
        ) : (
          shown.change !== null && (
            <p
              className={cn(
                'mt-2 text-sm font-medium',
                shown.change > 0 ? 'text-success' : shown.change < 0 ? 'text-danger' : 'text-dark'
              )}
            >
              {shown.change === 0 ? 'No change' : `${shown.change > 0 ? 'Up' : 'Down'} ${Math.abs(shown.change).toFixed(1)}`} from
              the last comparable check
            </p>
          )
        )}
        {missing > 0 && shown.score !== null && (
          <p className="mt-2 text-sm text-amber-800">
            <Link href={answersHref(base, run.publicId, { engine, show: 'unusable' })} className="underline">
              {missing} of {shown.planned} answers
            </Link>{' '}
            couldn&apos;t be used, so this check is partial.
          </p>
        )}
        {silent.length > 0 && <p className="mt-1 text-sm text-amber-800">No usable answers from {list(silent)} this time.</p>}
        <p className="mt-3 text-xs text-text-secondary">
          Combines how often answers mention you (33%), recommend you (28%), and link to your site (22%), and how high they
          place you (17%). Each assistant counts equally.
        </p>
      </Card>

      <Section title="Score over time">
        <TrendSection
          rows={trendRows(runs, range)}
          timeZone={timeZone}
          selected={shown.publicId}
          hrefFor={(publicId) => href({ run: publicId })}
        />
      </Section>

      <RunSections
        run={run}
        engine={engine}
        base={base}
        seller={business.seller}
        back={href({}).slice(base.length)}
        dismissed={dismissed}
        competitorAction={competitorAction}
      />

      <p className="mt-10 text-xs leading-relaxed text-text-secondary">
        Based on one answer per question from each assistant&apos;s API on the day of the check. Answers vary from person to
        person and change as the models and the web change, so follow the trend rather than any single answer.
      </p>
    </div>
  )
}
