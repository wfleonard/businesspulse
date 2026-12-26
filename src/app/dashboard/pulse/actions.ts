'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { readBriefForm, readBusinessForm, type BriefFormState, type BusinessFormState } from '@/lib/account/forms'
import { businessProfileSchema, confirmBriefSchema } from '@/lib/account/schema'
import { recordAudit } from '@/lib/audit'
import { confirmBriefAsAdmin, createManagedBusiness, updateBusinessAsAdmin } from '@/lib/aeo/managed-business'
import { fieldErrors } from '@/lib/aeo/request-schema'
import { queueBrief } from '@/lib/aeo/brief-jobs'
import { approvePanel, queuePanelDraft, savePanelEdits } from '@/lib/aeo/business-panel-jobs'
import { MAX_BUSINESS_QUESTIONS } from '@/lib/aeo/business-panel'
import { cleanDomains, MAX_QUESTION_LENGTH } from '@/lib/aeo/panel-content'
import { DRAFT_CATEGORIES } from '@/lib/aeo/panel-draft'
import { cancelQueuedRun, startPulseRun } from '@/lib/aeo/pulse'
import { queuePulseReport, requestMonitorReport, shareReport, unshareReport } from '@/lib/aeo/pulse-report-jobs'
import { declineFix, finishFix, quoteFix, requestFixAsAdmin, startFix } from '@/lib/aeo/fix-requests'
import { emailWaitlist } from '@/lib/aeo/monitor'
import { runMonitorNow, saveMonitorSchedule } from '@/lib/aeo/monitor-runs'
import { rescoreRun } from '@/lib/aeo/run-analysis'
import { monitorMode } from '@/lib/aeo/monitor-schedule'
import { competitorSchema, setCompetitor } from '@/lib/aeo/visibility-data'
import { requireAdmin } from '@/lib/session'

function backToChecks(notice: string, isError = false): never {
  revalidatePath('/dashboard/pulse', 'layout')
  redirect(`/dashboard/pulse/checks?${new URLSearchParams({ [isError ? 'error' : 'notice']: notice })}`)
}

const businessId = z.object({ businessId: z.uuid() })

/** Start a free Pulse run for a client business: testing, and Core prospects. Admins only. */
export async function startFreePulseRun(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = businessId.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')

  const result = await startPulseRun(parsed.data.businessId)
  if (!result.ok) backTo(parsed.data.businessId, 'checks', result.error, true)
  await recordAudit({ userId: user.id, action: 'pulse.run_started', target: result.publicId })
  backTo(parsed.data.businessId, 'checks', 'AI search report queued. It asks every question on all four assistants and usually takes 30 to 60 minutes.')
}

const cancelSchema = z.object({ runId: z.uuid(), businessId: z.uuid().optional() })

/** Cancel a Pulse or monitor run that hasn't started. Admins only. */
export async function cancelRun(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = cancelSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const result = await cancelQueuedRun(parsed.data.runId)
  if (result.ok) await recordAudit({ userId: user.id, action: 'pulse.run_canceled', target: parsed.data.runId })
  const message = result.ok ? 'Canceled.' : result.error
  if (parsed.data.businessId) backTo(parsed.data.businessId, 'checks', message, !result.ok)
  backToChecks(message, !result.ok)
}

/** Read a business's site again now, ignoring the once-a-day limit. Admins only. */
export async function rereadSite(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = businessId.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')

  const result = await queueBrief(parsed.data.businessId, { force: true })
  await recordAudit({ userId: user.id, action: 'pulse.brief_reread', target: parsed.data.businessId })
  backTo(
    parsed.data.businessId,
    'profile',
    result === 'in_progress' ? 'The site is already being read.' : 'Queued. The site is read again within a few minutes.'
  )
}

type Tab = '' | 'checks' | 'questions' | 'profile'

/** Back to the tab of the business page the action was used on. The header on every tab shows the status, so all of them refresh. */
function backTo(businessId: string, tab: Tab, message: string, isError = false): never {
  revalidatePath('/dashboard/pulse', 'layout')
  const path = `/dashboard/pulse/${businessId}${tab && `/${tab}`}`
  redirect(`${path}?${new URLSearchParams({ [isError ? 'error' : 'notice']: message })}`)
}

/** Back to the check's answers, where the action was used. */
function backToCheck(businessId: string, publicId: string, message: string, isError = false): never {
  revalidatePath('/dashboard/pulse', 'layout')
  const query = new URLSearchParams({ run: publicId, [isError ? 'error' : 'notice']: message })
  redirect(`/dashboard/pulse/${businessId}/visibility/answers?${query}`)
}

/** Add a business with no customer login. Admins only. */
export async function addManagedBusiness(_prev: BusinessFormState, formData: FormData): Promise<BusinessFormState> {
  const { user } = await requireAdmin()
  const values = readBusinessForm(formData)
  const parsed = businessProfileSchema.safeParse(values)
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values }
  const result = await createManagedBusiness(parsed.data)
  if (!result.ok) return { errors: { [result.field]: result.error }, values }
  await recordAudit({ userId: user.id, action: 'pulse.business_added', target: result.business.id })
  backTo(result.business.id, '', 'Client added. Its site is being read, usually within a few minutes. Then confirm the business profile here.')
}

/** Edit any business, with a customer login or without. Admins only. */
export async function editBusiness(id: string, _prev: BusinessFormState, formData: FormData): Promise<BusinessFormState> {
  const { user } = await requireAdmin()
  const target = z.uuid().parse(id)
  const values = readBusinessForm(formData)
  const parsed = businessProfileSchema.safeParse(values)
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values }
  const result = await updateBusinessAsAdmin(target, parsed.data)
  if (!result.ok) return { errors: { [result.field]: result.error }, values }
  await recordAudit({ userId: user.id, action: 'pulse.business_edited', target })
  backTo(target, 'profile', 'Saved. If the website, industry, or service changed, the site is read again and the business profile needs confirming. If the names changed, rescore past checks to count them.')
}

/** Confirm a business's brief for it, which drafts its question panel. Admins only. */
export async function confirmBriefForBusiness(id: string, _prev: BriefFormState, formData: FormData): Promise<BriefFormState> {
  const { user } = await requireAdmin()
  const target = z.uuid().parse(id)
  const values = readBriefForm(formData)
  const parsed = confirmBriefSchema.safeParse(values)
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values }
  const result = await confirmBriefAsAdmin(target, parsed.data)
  if (!result.ok) return { errors: { form: result.error }, values }
  await recordAudit({ userId: user.id, action: 'pulse.brief_confirmed', target })
  backTo(target, 'profile', 'Business profile confirmed. If anything changed, the questions are being drafted, usually within a few minutes.')
}

/** Draft the business's panel again from its confirmed brief. Admins only. */
export async function redraftPanel(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = businessId.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const result = await queuePanelDraft(parsed.data.businessId)
  await recordAudit({ userId: user.id, action: 'pulse.panel_redraft', target: parsed.data.businessId })
  if (result === 'no_brief') backTo(parsed.data.businessId, 'questions', 'The business profile needs to be confirmed first.', true)
  backTo(
    parsed.data.businessId,
    'questions',
    result === 'in_progress' ? 'A draft is already being written.' : 'Queued. The new draft is usually ready within a few minutes.'
  )
}

const panelEditSchema = z.object({
  businessId: z.uuid(),
  panelId: z.uuid(),
  intent: z.enum(['save', 'approve']),
  payload: z.string().max(200_000),
})

const payloadSchema = z.object({
  questions: z
    .array(
      z.object({
        c: z.enum(DRAFT_CATEGORIES),
        q: z.string().trim().min(8, 'A question is too short').max(MAX_QUESTION_LENGTH, `Keep questions under ${MAX_QUESTION_LENGTH} characters`),
        offering: z.string().trim().max(120).default('general'),
        why: z.string().trim().max(200).default(''),
        origin: z.enum(['library', 'new', 'admin']).default('admin'),
        baseline: z.boolean().default(false),
      })
    )
    .min(1, 'Keep at least one question')
    .max(MAX_BUSINESS_QUESTIONS, `At most ${MAX_BUSINESS_QUESTIONS} questions`),
  directoryDomains: z.string().max(5000),
  referenceDomains: z.string().max(5000),
  note: z.string().trim().max(1000).default(''),
})

const domainList = (text: string) => cleanDomains(text.split(/[\s,;]+/).filter(Boolean))

/** Save the admin's edits to a business panel, and approve it if asked. Admins only. */
export async function saveBusinessPanel(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const form = panelEditSchema.safeParse(Object.fromEntries(formData))
  if (!form.success) throw new Error('Invalid request')
  const { businessId: bizId, panelId, intent } = form.data

  let raw: unknown
  try {
    raw = JSON.parse(form.data.payload)
  } catch {
    backTo(bizId, 'questions', 'The edits could not be read. Reload and try again.', true)
  }
  const parsed = payloadSchema.safeParse(raw)
  if (!parsed.success) backTo(bizId, 'questions', parsed.error.issues[0]?.message ?? 'Check the questions and try again.', true)

  const seen = new Set<string>()
  const questions = parsed.data.questions.filter((q) => {
    const key = q.q.toLowerCase().replace(/\s+/g, ' ')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const saved = await savePanelEdits(panelId, {
    questions,
    directoryDomains: domainList(parsed.data.directoryDomains),
    referenceDomains: domainList(parsed.data.referenceDomains),
    note: parsed.data.note,
  })
  if (!saved.ok) backTo(bizId, 'questions', saved.error, true)
  await recordAudit({ userId: user.id, action: 'pulse.panel_edited', target: saved.panelId })

  if (saved.baselineOnly) {
    backTo(bizId, 'questions', `Saved the monitored questions (${questions.filter((q) => q.baseline).length}). The approved version is unchanged otherwise.`)
  }

  if (intent === 'approve') {
    const approved = await approvePanel(saved.panelId, user.id)
    if (!approved.ok) backTo(bizId, 'questions', approved.error, true)
    await recordAudit({ userId: user.id, action: 'pulse.panel_approved', target: saved.panelId })
    backTo(bizId, 'questions', `Approved with ${questions.length} questions. Reports and checks for this business now use them.`)
  }
  backTo(bizId, 'questions', saved.panelId === panelId ? 'Saved.' : 'Saved as a new draft version. Approve it to use it.')
}

const runForBusiness = z.object({ runId: z.uuid(), businessId: z.uuid(), publicId: z.string().min(10).max(64) })

/** Write a fix report for a finished monitor run from its saved answers. Admins only. */
export async function writeFixReport(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = runForBusiness.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const result = await requestMonitorReport(parsed.data.runId)
  if (!result.ok) backToCheck(parsed.data.businessId, parsed.data.publicId, result.error, true)
  await recordAudit({ userId: user.id, action: 'monitor.fix_report', target: parsed.data.runId })
  revalidatePath('/dashboard/pulse', 'layout')
  redirect(`/dashboard/pulse/report/${result.publicId}`)
}

const rewriteSchema = z.object({ runId: z.uuid(), publicId: z.string().min(10).max(64) })

/** Check the site again and rewrite a Pulse report's fix list. Admins only. */
export async function rewriteFixes(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = rewriteSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  await queuePulseReport(parsed.data.runId)
  await recordAudit({ userId: user.id, action: 'pulse.fixes_rewrite', target: parsed.data.runId })
  const path = `/dashboard/pulse/report/${parsed.data.publicId}`
  revalidatePath('/dashboard/pulse', 'layout')
  redirect(`${path}?${new URLSearchParams({ notice: 'Queued. The new fix list is written after any check in progress.' })}`)
}

/** Share a monitor run's fix report with the client, or stop sharing it. Admins only. */
export async function shareReportAction(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = rewriteSchema.extend({ share: z.enum(['yes', 'no']) }).safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const { runId, publicId, share } = parsed.data
  let message: Record<string, string>
  if (share === 'yes') {
    const result = await shareReport(runId)
    message = !result.ok
      ? { error: result.error }
      : { notice: result.emailed ? 'Shared. The client was emailed a link.' : 'Shared. It’s in the client’s account; no email was sent.' }
    if (result.ok) await recordAudit({ userId: user.id, action: 'monitor.report_shared', target: runId })
  } else {
    await unshareReport(runId)
    await recordAudit({ userId: user.id, action: 'monitor.report_unshared', target: runId })
    message = { notice: 'No longer shared. Only admins can see this report.' }
  }
  const path = `/dashboard/pulse/report/${publicId}`
  revalidatePath('/dashboard/pulse', 'layout')
  redirect(`${path}?${new URLSearchParams(message)}`)
}

/* ---------------------------- Fix requests --------------------------- */

const fixId = z.object({ fixId: z.uuid() })

function backToFix(id: string, message: string, isError = false): never {
  const path = `/dashboard/pulse/fix/${id}`
  revalidatePath('/dashboard/pulse', 'layout')
  redirect(`${path}?${new URLSearchParams({ [isError ? 'error' : 'notice']: message })}`)
}

const reportId = z.object({ publicId: z.string().min(10).max(64) })

/** Open a fix request from a client's report on their behalf. Admins only. */
export async function requestFixForClient(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = reportId.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const result = await requestFixAsAdmin(parsed.data.publicId)
  if (!result.ok) {
    redirect(`/dashboard/pulse/report/${parsed.data.publicId}?${new URLSearchParams({ error: result.error })}`)
  }
  await recordAudit({ userId: user.id, action: 'fix.requested_by_admin', target: result.id })
  backToFix(result.id, 'Fix request opened. The client is emailed when you send the scope and amount.')
}

const quoteSchema = fixId.extend({
  scope: z.string().trim().min(10, 'Describe what’s included').max(4000),
  amount: z.coerce.number().min(1, 'Enter an amount').max(100_000),
})

/** Confirm a fix's scope and amount; the client is emailed to pay. Admins only. */
export async function quoteFixAction(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = quoteSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) {
    const id = String(formData.get('fixId') ?? '')
    if (!z.uuid().safeParse(id).success) throw new Error('Invalid request')
    backToFix(id, parsed.error.issues[0]?.message ?? 'Check the scope and amount.', true)
  }
  const { fixId: id, scope, amount } = parsed.data
  const result = await quoteFix(id, scope, Math.round(amount * 100))
  if (!result.ok) backToFix(id, result.error, true)
  await recordAudit({ userId: user.id, action: 'fix.quoted', target: id })
  backToFix(id, 'Sent. The client is emailed to review the scope and pay from their account.')
}

const noteSchema = fixId.extend({ note: z.string().trim().max(4000).default('') })

export async function declineFixAction(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = noteSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const result = await declineFix(parsed.data.fixId, parsed.data.note)
  if (!result.ok) backToFix(parsed.data.fixId, result.error, true)
  await recordAudit({ userId: user.id, action: 'fix.declined', target: parsed.data.fixId })
  backToFix(parsed.data.fixId, 'Declined. The client is emailed.')
}

export async function startFixAction(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = fixId.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const result = await startFix(parsed.data.fixId)
  if (!result.ok) backToFix(parsed.data.fixId, result.error, true)
  await recordAudit({ userId: user.id, action: 'fix.started', target: parsed.data.fixId })
  backToFix(parsed.data.fixId, 'Marked in progress. The client sees it in their account.')
}

export async function finishFixAction(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = noteSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const result = await finishFix(parsed.data.fixId, parsed.data.note)
  if (!result.ok) backToFix(parsed.data.fixId, result.error, true)
  await recordAudit({ userId: user.id, action: 'fix.done', target: parsed.data.fixId })
  backToFix(parsed.data.fixId, 'Marked done. The client is emailed.')
}

/** Send the one launch email to the Monitor waitlist. Never repeats an address. Admins only. */
export async function emailMonitorWaitlist(): Promise<void> {
  const { user } = await requireAdmin()
  const result = await emailWaitlist()
  await recordAudit({ userId: user.id, action: 'pulse.waitlist_emailed', target: `${result.sent} sent, ${result.failed} failed` })
  revalidatePath('/dashboard/pulse/waitlist')
  redirect(
    `/dashboard/pulse/waitlist?${new URLSearchParams({
      [result.failed ? 'error' : 'notice']: `Waitlist email: ${result.sent} sent${result.failed ? `, ${result.failed} failed (press again to retry those)` : ''}.`,
    })}`
  )
}

/* ---------------------------- Monitoring ---------------------------- */

const scheduleSchema = z.object({
  businessId: z.uuid(),
  plan: z.enum(['monitor', 'professional']),
  cadence: z.enum(['weekly', 'monthly']),
  enabled: z.literal('on').optional(),
  timezone: z.string().trim().min(1).max(64),
  weekday: z.coerce.number().int(),
  monthDay: z.coerce.number().int(),
  localTime: z.string().trim(),
  monthlyCapUsd: z.coerce.number(),
})

/** Save a business's monitoring schedule (the beta, before subscriptions). Admins only. */
export async function saveMonitorScheduleAction(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  if (monitorMode() === 'off') throw new Error('Monitoring is off')
  const parsed = scheduleSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) {
    const id = String(formData.get('businessId') ?? '')
    if (!z.uuid().safeParse(id).success) throw new Error('Invalid request')
    backTo(id, 'checks', 'Check the schedule fields and try again.', true)
  }
  const { businessId: bizId, enabled, ...rest } = parsed.data
  const result = await saveMonitorSchedule(bizId, { ...rest, enabled: enabled === 'on' })
  if (!result.ok) backTo(bizId, 'checks', result.error, true)
  await recordAudit({ userId: user.id, action: enabled ? 'monitor.schedule_on' : 'monitor.schedule_off', target: bizId })
  backTo(
    bizId,
    'checks',
    result.nextDueAt
      ? `Monitoring on. Next check ${result.nextDueAt.toLocaleString('en-US', { timeZone: rest.timezone, dateStyle: 'medium', timeStyle: 'short' })}.`
      : 'Saved. Monitoring is off for this business.'
  )
}

/** Queue a monitor run now, outside the schedule. Admins only; the monthly ceiling still applies. */
export async function runMonitorNowAction(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  if (monitorMode() === 'off') throw new Error('Monitoring is off')
  const parsed = businessId.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const tab = formData.get('tab') === 'checks' ? 'checks' : ''
  const result = await runMonitorNow(parsed.data.businessId)
  if (!result.queued) backTo(parsed.data.businessId, tab, `Not queued: ${result.reason}`, true)
  await recordAudit({ userId: user.id, action: 'monitor.run_now', target: result.publicId })
  backTo(parsed.data.businessId, tab, 'Check queued. It starts after any report in progress.')
}

/** Score a finished monitor run again from its saved answers. Admins only. */
export async function rescoreRunAction(formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = runForBusiness.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  const result = await rescoreRun(parsed.data.runId)
  if (!result.ok) backToCheck(parsed.data.businessId, parsed.data.publicId, result.error, true)
  await recordAudit({ userId: user.id, action: 'monitor.rescore', target: parsed.data.runId })
  backToCheck(parsed.data.businessId, parsed.data.publicId, 'Rescoring from the saved answers, usually within a few minutes.')
}

/** Remove a site from a business's competitor list, or put it back. Admins only. */
export async function updateCompetitorAction(id: string, formData: FormData): Promise<void> {
  const { user } = await requireAdmin()
  if (monitorMode() === 'off') throw new Error('Monitoring is off')
  const target = z.uuid().parse(id)
  const parsed = competitorSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  await setCompetitor(target, parsed.data)
  await recordAudit({ userId: user.id, action: `monitor.competitor_${parsed.data.intent}`, target: `${target} ${parsed.data.host}` })
  const path = `/dashboard/pulse/${target}/visibility`
  revalidatePath(path)
  // Only the page's own filters are carried back.
  const back = String(formData.get('back') ?? '')
  redirect(`${path}${/^\?[\w=&-]{1,300}$/.test(back) ? back : ''}`)
}
