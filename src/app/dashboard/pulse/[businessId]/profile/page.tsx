import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { Card } from '@/components/ui/Card'
import { QueryNotice } from '@/components/ui/Notice'
import { loadBusiness } from '@/lib/admin/business-status-data'
import { SCOPE_LABEL, type ServiceScope } from '@/lib/aeo/brief'
import { requireAdmin } from '@/lib/session'
import { rereadSite } from '../../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Business profile | BusinessPulse' }

type Props = {
  params: Promise<{ businessId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function scopeLabel(scope: string): string {
  return SCOPE_LABEL[scope as ServiceScope] ?? scope
}

function Sources({ urls }: { urls: string[] }) {
  if (urls.length === 0) return <span className="text-xs text-amber-700"> (no page cited)</span>
  return (
    <span className="text-xs text-text-secondary">
      {' '}
      ({urls.map((u) => new URL(u).pathname).join(', ')})
    </span>
  )
}

/** What the website says the business sells, what the client changed when confirming, and the pages read. */
export default async function BusinessProfilePage({ params, searchParams }: Props) {
  await requireAdmin()
  const { businessId } = await params
  const row = await loadBusiness(businessId)
  if (!row) notFound()
  const { business: biz, brief: briefRow } = row
  const brief = briefRow?.brief ?? null
  const confirmed = briefRow?.confirmed ?? null
  const removed = brief && confirmed ? brief.offerings.map((o) => o.name).filter((n) => !confirmed.offerings.includes(n)) : []
  const added = brief && confirmed ? confirmed.offerings.filter((n) => !brief.offerings.some((o) => o.name === n)) : []

  return (
    <div className="space-y-8">
      <QueryNotice query={await searchParams} />
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-dark">Business profile</h2>
            <p className="mt-1 text-sm text-text-secondary">
              {briefRow
                ? `${briefRow.status}${briefRow.readAt ? ` · read ${briefRow.readAt.toLocaleString('en-US', { timeZone: 'America/New_York' })}` : ''} · ${briefRow.pages.length} pages (${briefRow.crawlSource ?? 'not read yet'}) · $${Number(briefRow.costUsd).toFixed(2)}${brief ? ` · ${brief.model}` : ''}`
                : 'No profile yet.'}
            </p>
            {briefRow?.error && <p className="mt-1 text-sm text-danger">{briefRow.error}</p>}
          </div>
          <div className="flex flex-wrap gap-3">
            {brief && (briefRow?.status === 'ready' || briefRow?.status === 'confirmed') && (
              <Link
                href={`/dashboard/pulse/${biz.id}/brief`}
                className={
                  briefRow.status === 'ready'
                    ? 'rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90'
                    : 'rounded-md border border-border bg-white px-4 py-2 text-sm font-medium text-dark hover:bg-gray-50'
                }
              >
                {briefRow.status === 'ready' ? 'Confirm profile' : 'Edit profile'}
              </Link>
            )}
            <form action={rereadSite}>
              <input type="hidden" name="businessId" value={biz.id} />
              <ConfirmSubmit
                message={`Read ${biz.domain} again and write a new business profile? It has to be confirmed again. About $1 in AI spend.`}
                className="border border-border bg-white text-dark hover:bg-gray-50"
              >
                Read site again
              </ConfirmSubmit>
            </form>
          </div>
        </div>

        {brief && (
          <div className="mt-6 space-y-5 text-sm">
            {!brief.siteRead && (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-800">
                The site couldn&apos;t be read; this is from the business details alone.
              </p>
            )}
            <p className="text-dark">{brief.summary}</p>

            <div>
              <h3 className="font-semibold text-dark">Sells</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {brief.offerings.map((o) => (
                  <li key={o.name} className={removed.includes(o.name) ? 'text-text-secondary line-through' : 'text-dark'}>
                    {o.main && <strong>Main: </strong>}
                    {o.name}
                    {o.detail && <span className="text-text-secondary">: {o.detail}</span>}
                    <Sources urls={o.sources} />
                  </li>
                ))}
                {added.map((name) => (
                  <li key={name} className="text-success">
                    {name} <span className="text-xs">(added by client)</span>
                  </li>
                ))}
              </ul>
            </div>

            {brief.notOffered.length > 0 && (
              <div>
                <h3 className="font-semibold text-dark">Doesn&apos;t offer</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-dark">
                  {brief.notOffered.map((n) => (
                    <li key={n.name}>
                      {n.name}
                      {n.reason && <span className="text-text-secondary">: {n.reason}</span>}
                      <Sources urls={n.sources} />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h3 className="font-semibold text-dark">Buyers</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-dark">
                {brief.buyers.map((b) => (
                  <li key={b.type} className={confirmed && !confirmed.buyers.includes(b.type) ? 'text-text-secondary line-through' : ''}>
                    {b.type}
                    {b.detail && <span className="text-text-secondary">: {b.detail}</span>}
                  </li>
                ))}
                {confirmed?.buyers
                  .filter((b) => !brief.buyers.some((x) => x.type === b))
                  .map((b) => (
                    <li key={b} className="text-success">
                      {b} <span className="text-xs">(added by client)</span>
                    </li>
                  ))}
              </ul>
            </div>

            <div>
              <h3 className="font-semibold text-dark">Service area</h3>
              <p className="mt-1 text-dark">
                {scopeLabel(brief.serviceArea.scope)}
                {confirmed && confirmed.scope !== brief.serviceArea.scope && (
                  <span className="text-success"> → client says: {scopeLabel(confirmed.scope)}</span>
                )}
                . {brief.serviceArea.detail}
              </p>
              <p className="mt-1 text-text-secondary">
                {[
                  brief.serviceArea.sellsOnline && 'sells online',
                  brief.serviceArea.visitsCustomers && 'visits customers',
                  brief.serviceArea.hasStorefront && 'has a storefront',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <p className="mt-1 text-dark">Places: {(confirmed?.places ?? brief.serviceArea.places).join('; ') || '-'}</p>
            </div>

            {brief.differentiators.length > 0 && (
              <div>
                <h3 className="font-semibold text-dark">Sets it apart</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-dark">
                  {brief.differentiators.map((d) => (
                    <li key={d.text}>
                      {d.text}
                      <Sources urls={d.sources} />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h3 className="font-semibold text-dark">Question libraries to draw on</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-dark">
                {brief.industryPanels.length === 0 && <li>None fit.</li>}
                {brief.industryPanels.map((p) => (
                  <li key={p.slug}>
                    <strong>{p.slug}</strong> ({p.fit}): {p.reason}
                  </li>
                ))}
              </ul>
            </div>

            {brief.gaps.length > 0 && (
              <div>
                <h3 className="font-semibold text-dark">Asked the client</h3>
                <ul className="mt-1 list-disc space-y-2 pl-5 text-dark">
                  {brief.gaps.map((g) => {
                    const answer = confirmed?.answers?.find((a) => a.question === g)?.answer
                    return (
                      <li key={g}>
                        {g}
                        <p className={answer ? 'mt-0.5 whitespace-pre-wrap text-success' : 'mt-0.5 text-text-secondary'}>
                          {answer ? 'Client: ' + answer : confirmed ? 'Not answered' : 'Waiting for the client to confirm'}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {confirmed?.notes && (
              <div>
                <h3 className="font-semibold text-dark">Client&apos;s notes</h3>
                <p className="mt-1 whitespace-pre-wrap text-dark">{confirmed.notes}</p>
              </div>
            )}
          </div>
        )}
      </Card>

      {briefRow && briefRow.pages.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold text-dark">Pages read</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {briefRow.pages.map((p) => (
              <li key={p.url}>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                  {new URL(p.url).pathname}
                </a>{' '}
                <span className="text-text-secondary">{p.title}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
