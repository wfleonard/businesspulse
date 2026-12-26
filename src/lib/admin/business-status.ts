/**
 * Where a client business stands and what the admin should do next. The
 * business page, the Clients list, and the admin home all use this, so they
 * never disagree. Pure: `business-status-data.ts` loads the facts.
 */

export type StatusFacts = {
  id: string
  name: string
  hasLogin: boolean
  briefStatus: 'queued' | 'reading' | 'ready' | 'confirmed' | 'failed' | null
  /** Questions in the approved version, or null when none is approved. */
  approvedQuestions: number | null
  monitoredQuestions: number
  draftWaiting: boolean
  drafting: boolean
  /** BP_MONITOR is on for admins at least. */
  monitoring: boolean
  scheduleOn: boolean
  checkActive: boolean
  /** The latest finished check. */
  lastCheck: { publicId: string; at: Date; score: number | null } | null
  /** The latest fix report written from a check. */
  fixReport: { publicId: string; status: 'queued' | 'writing' | 'ready' | 'failed'; shared: boolean } | null
}

export type StepState = 'done' | 'todo' | 'waiting' | 'off'
export type StatusStep = { key: 'profile' | 'questions' | 'monitoring' | 'check' | 'report'; label: string; state: StepState }
export type NextStep = { label: string; detail: string; href: string }
export type BusinessStatus = {
  steps: StatusStep[]
  /** What the admin should do, or null when nothing needs them. */
  next: NextStep | null
  /** What is happening on its own, when that is why nothing needs them. */
  waitingFor: string | null
}

const plural = (n: number) => `${n} question${n === 1 ? '' : 's'}`

function profileStep(f: StatusFacts): StatusStep {
  const key = 'profile'
  if (f.briefStatus === 'confirmed') return { key, label: 'Profile confirmed', state: 'done' }
  if (f.briefStatus === 'queued' || f.briefStatus === 'reading') return { key, label: 'Reading the website', state: 'waiting' }
  if (f.briefStatus === 'ready') return { key, label: 'Profile not confirmed', state: 'todo' }
  return { key, label: f.briefStatus === 'failed' ? 'Website could not be read' : 'No profile yet', state: 'todo' }
}

function questionsStep(f: StatusFacts): StatusStep {
  const key = 'questions'
  if (f.drafting) return { key, label: 'Drafting questions', state: 'waiting' }
  if (f.draftWaiting) return { key, label: 'Questions waiting for approval', state: 'todo' }
  if (f.approvedQuestions === null) return { key, label: 'No approved questions', state: f.briefStatus === 'confirmed' ? 'todo' : 'off' }
  const monitored = f.monitoring ? `, ${f.monitoredQuestions} monitored` : ''
  return { key, label: `${plural(f.approvedQuestions)} approved${monitored}`, state: 'done' }
}

export function businessStatus(f: StatusFacts): BusinessStatus {
  const base = `/dashboard/pulse/${f.id}`
  const steps: StatusStep[] = [profileStep(f), questionsStep(f)]
  if (f.monitoring) {
    steps.push({ key: 'monitoring', label: f.scheduleOn ? 'Monitoring on' : 'Monitoring off', state: f.scheduleOn ? 'done' : 'off' })
    steps.push(
      f.checkActive
        ? { key: 'check', label: 'Check running', state: 'waiting' }
        : f.lastCheck
          ? { key: 'check', label: f.lastCheck.score === null ? 'Last check has no score' : `Last check ${f.lastCheck.score.toFixed(1)}`, state: 'done' }
          : { key: 'check', label: 'No checks yet', state: 'off' }
    )
    steps.push(reportStep(f))
  }
  return { steps, ...nextStep(f, base) }
}

function reportStep(f: StatusFacts): StatusStep {
  const key = 'report'
  const r = f.fixReport
  if (!r) return { key, label: 'No fix report', state: 'off' }
  if (r.status === 'queued' || r.status === 'writing') return { key, label: 'Writing the fix report', state: 'waiting' }
  if (r.status === 'failed') return { key, label: 'Fix report failed', state: 'todo' }
  if (r.shared) return { key, label: 'Fix report shared', state: 'done' }
  return { key, label: 'Fix report not shared', state: f.hasLogin ? 'todo' : 'off' }
}

function nextStep(f: StatusFacts, base: string): Pick<BusinessStatus, 'next' | 'waitingFor'> {
  const todo = (label: string, detail: string, path: string) => ({ next: { label, detail, href: base + path }, waitingFor: null })
  const wait = (waitingFor: string) => ({ next: null, waitingFor })

  if (f.briefStatus === 'queued' || f.briefStatus === 'reading') return wait('The website is being read, usually within a few minutes.')
  if (f.briefStatus === 'ready') {
    return todo(
      'Confirm the business profile',
      f.hasLogin ? 'The customer can confirm it from their account, or you can do it for them.' : 'Check what we read from the website. The questions are drafted from it.',
      '/brief'
    )
  }
  if (f.briefStatus !== 'confirmed') return todo('Read the website', 'There is no business profile to draft questions from yet.', '/profile')
  if (f.drafting) return wait('The questions are being drafted, usually within a few minutes.')
  if (f.draftWaiting) return todo('Approve the questions', 'A draft is waiting for your review.', '/questions')
  if (f.approvedQuestions === null) return todo('Draft the questions', 'The profile is confirmed, but there are no questions yet.', '/questions')
  if (!f.monitoring) return { next: null, waitingFor: null }

  if (f.fixReport?.status === 'failed') {
    return {
      next: { label: 'Rewrite the fix report', detail: 'The last try at writing it failed.', href: `/dashboard/pulse/report/${f.fixReport.publicId}` },
      waitingFor: null,
    }
  }
  if (f.fixReport?.status === 'ready' && !f.fixReport.shared && f.hasLogin) {
    return {
      next: { label: 'Share the fix report', detail: 'The fix report is ready, and only admins can see it.', href: `/dashboard/pulse/report/${f.fixReport.publicId}` },
      waitingFor: null,
    }
  }
  if (f.checkActive) return wait('A check is running. It usually takes 30 to 60 minutes.')
  if (f.fixReport && (f.fixReport.status === 'queued' || f.fixReport.status === 'writing')) return wait('The fix report is being written.')
  if (f.monitoredQuestions === 0) return todo('Choose questions to monitor', 'Tick Monitor on the questions each check should ask.', '/questions')
  if (!f.lastCheck) return todo('Run the first check', 'The questions are approved and ready to ask.', '/checks')
  if (!f.fixReport) return todo('Write a fix report', 'The last check is finished. The report uses its saved answers.', `/visibility/answers?run=${f.lastCheck.publicId}`)
  if (!f.scheduleOn) return todo('Turn on scheduled checks', 'Checks only run when you start them.', '/checks')
  return { next: null, waitingFor: null }
}
