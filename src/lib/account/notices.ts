export type AccountNotice = { tone: 'success' | 'info' | 'error'; text: string }

/** Messages that a redirect back to the account asks for, by its query parameter. */
const NOTICES: Record<string, AccountNotice> = {
  welcome: { tone: 'success', text: 'Your email is confirmed and your account is ready.' },
  paid: { tone: 'success', text: 'Payment received. We’re starting your report.' },
  fixpaid: {
    tone: 'success',
    text: 'Payment received, thank you. We’ll start on your website shortly and keep you posted by email.',
  },
  fixwithdrawn: { tone: 'info', text: 'Your fix request is withdrawn.' },
  canceled: { tone: 'info', text: 'Checkout was canceled. You weren’t charged.' },
  saved: { tone: 'success', text: 'Your business is saved.' },
  confirmed: { tone: 'success', text: 'Thanks. We’ll prepare your report questions from what you confirmed.' },
}

const PAID_AND_RUNNING = 'Payment received. Your report is running, and we’ll email you when it’s ready.'

/** The messages to show for this address. `reportRunning` is whether a report just paid for has started. */
export function accountNotices(params: Record<string, string | string[] | undefined>, reportRunning = false): AccountNotice[] {
  const notices = Object.keys(NOTICES)
    .filter((key) => params[key] === '1')
    .map((key) => (key === 'paid' && reportRunning ? { ...NOTICES.paid, text: PAID_AND_RUNNING } : NOTICES[key]))
  if (typeof params.error === 'string') notices.push({ tone: 'error', text: params.error })
  return notices
}
