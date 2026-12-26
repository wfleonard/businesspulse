import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BusinessPanelEditor } from '@/components/aeo/BusinessPanelEditor'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { SnapshotQuestions } from '@/components/aeo/SnapshotQuestions'
import { Card } from '@/components/ui/Card'
import { QueryNotice } from '@/components/ui/Notice'
import { loadBusiness } from '@/lib/admin/business-status-data'
import { PULSE_COST_PER_QUESTION_USD } from '@/lib/aeo/business-panel'
import { listBusinessPanels } from '@/lib/aeo/business-panel-jobs'
import { PULSE_ENGINES, workerConfig } from '@/lib/aeo/config'
import { estimateMonitorRunUsd, MONITOR_PLANS, monitorMode } from '@/lib/aeo/monitor-schedule'
import { getPanel } from '@/lib/aeo/panel-admin'
import { DRAFT_CATEGORIES } from '@/lib/aeo/panel-draft'
import { categoryLabel } from '@/lib/aeo/report'
import { latestSnapshotRun, previewSnapshotQuestions } from '@/lib/aeo/snapshot-preview'
import { requireAdmin } from '@/lib/session'
import { redraftPanel, saveBusinessPanel } from '../../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Questions | BusinessPulse' }

type Props = {
  params: Promise<{ businessId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

type PanelRow = Awaited<ReturnType<typeof listBusinessPanels>>[number]

function panelSummary(drafting: boolean, editable: PanelRow | null, briefStatus: string | undefined): string {
  if (drafting) return 'Drafting a new version from the confirmed business profile. This page updates on its own.'
  if (!editable) return briefStatus === 'confirmed' ? 'No questions yet.' : 'Drafted once the business profile is confirmed.'
  const parts = [
    'Version ' + editable.version + ', ' + (editable.status === 'draft' ? 'waiting for your review' : 'approved'),
  ]
  if (editable.sourcePanels.length) parts.push('library: ' + editable.sourcePanels.join(', '))
  if (editable.model) parts.push(editable.model)
  parts.push('drafting cost $' + Number(editable.costUsd).toFixed(2))
  return parts.join(' · ')
}

function versionLabel(p: PanelRow): string {
  let label = 'v' + p.version + ' ' + p.status
  if (p.status === 'approved' && p.approvedAt) label += ' ' + p.approvedAt.toLocaleDateString('en-US')
  if (p.error) label += ' (' + p.error + ')'
  return label
}

/** The questions this business is asked: its own set to review and approve, then the free snapshot's. */
export default async function BusinessQuestionsPage({ params, searchParams }: Props) {
  await requireAdmin()
  const { businessId } = await params
  const row = await loadBusiness(businessId)
  if (!row) notFound()
  const { business: biz, brief: briefRow } = row
  const [panels, industryPanel, lastSnapshot] = await Promise.all([
    listBusinessPanels(biz.id),
    biz.panelSlug ? getPanel(biz.panelSlug) : null,
    latestSnapshotRun(biz.domain),
  ])
  const snapshot = industryPanel
    ? previewSnapshotQuestions(
        industryPanel,
        { businessName: biz.name, domain: biz.domain, service: biz.service, city: biz.city, state: biz.state },
        workerConfig().snapshotQuestions
      )
    : null
  // The version to review: a draft if one waits, else the approved one.
  const editable = panels.find((p) => p.status === 'draft') ?? panels.find((p) => p.status === 'approved') ?? null
  const drafting = panels.some((p) => p.status === 'queued' || p.status === 'drafting')
  const monitoring = monitorMode() !== 'off'

  return (
    <div className="space-y-8">
      <QueryNotice query={await searchParams} />
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-dark">Questions</h2>
            <p className="mt-1 text-sm text-text-secondary">{panelSummary(drafting, editable, briefRow?.status)}</p>
            {panels.length > 0 && (
              <p className="mt-1 text-xs text-text-secondary">
                Versions: {panels.map((p) => versionLabel(p)).join(' · ')}
              </p>
            )}
          </div>
          {briefRow?.status === 'confirmed' && !drafting && (
            <form action={redraftPanel}>
              <input type="hidden" name="businessId" value={biz.id} />
              <ConfirmSubmit
                message="Draft new questions from the confirmed business profile? Your edits to an unapproved draft are replaced. About $0.50 in AI spend."
                className="border border-border bg-white text-dark hover:bg-gray-50"
              >
                {editable ? 'Draft again' : 'Draft questions'}
              </ConfirmSubmit>
            </form>
          )}
        </div>
        {editable && !drafting && (
          <div className="mt-6">
            <BusinessPanelEditor
              key={editable.id + '-' + editable.updatedAt.getTime()}
              businessId={biz.id}
              panelId={editable.id}
              status={editable.status}
              questions={editable.questions}
              directoryDomains={editable.directoryDomains}
              referenceDomains={editable.referenceDomains}
              note={editable.note}
              categories={DRAFT_CATEGORIES.map((value) => ({ value, label: categoryLabel(value) }))}
              offerings={briefRow?.confirmed?.offerings ?? []}
              costPerQuestion={PULSE_COST_PER_QUESTION_USD}
              monitorCostPerQuestion={estimateMonitorRunUsd(1, PULSE_ENGINES.length)}
              monitorTarget={monitoring ? MONITOR_PLANS.professional.questions : undefined}
              action={saveBusinessPanel}
            />
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold text-dark">Free snapshot questions</h2>
        <p className="mt-1 text-sm text-text-secondary">
          {snapshot && industryPanel
            ? `The ${snapshot.length} questions a free snapshot asks this business, from the ${industryPanel.name} library and the details above.`
            : `No question library fits this business, so Claude writes its ${workerConfig().snapshotQuestions} questions when a snapshot runs.`}
        </p>
        {lastSnapshot && (
          <p className="mt-1 text-sm text-text-secondary">
            Last snapshot: cited on {lastSnapshot.citedCount} of {lastSnapshot.questionCount}.{' '}
            <Link href={`/dashboard/aeo/${lastSnapshot.id}`} className="text-primary hover:underline">
              See its questions and answers
            </Link>
          </p>
        )}
        {snapshot && (
          <div className="mt-4">
            <SnapshotQuestions questions={snapshot} />
          </div>
        )}
      </Card>
    </div>
  )
}
