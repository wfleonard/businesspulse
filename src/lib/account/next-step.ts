import type { AccountReport } from './business'

/**
 * The one thing the account's Overview asks the customer to do next. Pure, so
 * every state is unit-tested.
 */

export type NextStepFacts = {
  hasBusiness: boolean
  briefStatus: 'queued' | 'reading' | 'ready' | 'confirmed' | 'failed' | null
  reports: Pick<AccountReport, 'publicId' | 'kind' | 'status'>[]
  /** What the business can do about an AI search report right now (`pulseState`). */
  order: 'reading' | 'confirm_brief' | 'preparing' | 'running' | 'too_soon' | 'ready' | null
  paymentsReady: boolean
  /** The customer can open their visibility page, and it has checks. */
  monitored: boolean
}

export type AccountNextStep = {
  title: string
  detail: string
  /** Nothing to press while something is running on its own. */
  action: { label: string; href: string } | null
}

export function reportHref(report: Pick<AccountReport, 'publicId' | 'kind'>): string {
  return report.kind === 'pulse' ? `/account/reports/${report.publicId}` : `/report/${report.publicId}`
}

export function nextStep(f: NextStepFacts): AccountNextStep {
  if (!f.hasBusiness) {
    return {
      title: 'Set up your business',
      detail: 'Tell us your website, industry, and service area. Your reports are built from it.',
      action: { label: 'Set up your business', href: '/account/business' },
    }
  }
  if (f.briefStatus === 'queued' || f.briefStatus === 'reading') {
    return {
      title: 'We’re reading your website',
      detail: 'We’re learning what you sell and where you work. This usually takes a minute or two, and this page updates on its own.',
      action: null,
    }
  }
  if (f.briefStatus === 'ready') {
    return {
      title: 'Review your business profile',
      detail: 'Please check what we found. Your report questions are built from it.',
      action: { label: 'Review and confirm', href: '/account/brief' },
    }
  }
  if (f.monitored) {
    return {
      title: 'See your visibility',
      detail: 'Your score over time, who AI assistants recommend instead, and the answers behind every number.',
      action: { label: 'See your visibility', href: '/account/visibility' },
    }
  }
  if (f.order === 'running') {
    return {
      title: 'Your report is running',
      detail: 'It usually takes 30 to 60 minutes, and we’ll email you when it’s ready.',
      action: null,
    }
  }
  const latest = f.reports.find((r) => r.status === 'done' && r.kind === 'pulse')
  if (latest) {
    return {
      title: 'Read your AI search report',
      detail: 'See who AI assistants cite instead of you, and what to fix.',
      action: { label: 'Open your report', href: reportHref(latest) },
    }
  }
  const snapshot = f.reports.find((r) => r.status === 'done')
  if (!snapshot && f.reports.some((r) => r.status === 'queued' || r.status === 'running')) {
    return { title: 'Your snapshot is running', detail: 'It usually takes a few minutes. We’ll email you when it’s ready.', action: null }
  }
  if (!snapshot) {
    return {
      title: 'Get your free snapshot',
      detail: 'See which buyer questions cite your website, and who is cited instead.',
      action: { label: 'Get a free snapshot', href: '/' },
    }
  }
  if (f.order === 'ready' && f.paymentsReady) {
    return {
      title: 'Order your AI search report',
      detail: 'Your questions are ready. The report asks them on ChatGPT, Claude, Perplexity, and Gemini, and shows what to fix.',
      action: { label: 'See the report and price', href: '/account/reports' },
    }
  }
  if (f.order === 'preparing' && f.briefStatus !== 'failed') {
    return {
      title: 'We’re preparing your buyer questions',
      detail: 'This usually takes 1 to 2 business days. You can buy a report as soon as they’re ready.',
      action: { label: 'Open your snapshot', href: reportHref(snapshot) },
    }
  }
  return {
    title: 'Read your free snapshot',
    detail: 'See which buyer questions cite your website, and who is cited instead.',
    action: { label: 'Open your snapshot', href: reportHref(snapshot) },
  }
}
