import type { BusinessStatus, StepState } from '@/lib/admin/business-status'

const MARK: Record<StepState, { symbol: string; text: string; className: string }> = {
  done: { symbol: '✓', text: 'Done', className: 'text-success' },
  todo: { symbol: '!', text: 'Needs you', className: 'font-medium text-amber-800' },
  waiting: { symbol: '…', text: 'In progress', className: 'text-primary' },
  off: { symbol: '–', text: 'Not yet', className: 'text-text-secondary' },
}

/** Where a business stands, one step after another. A symbol and hidden text carry it, not color alone. */
export function StatusLine({ steps }: { steps: BusinessStatus['steps'] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {steps.map((s) => (
        <li key={s.key} className={MARK[s.state].className}>
          <span aria-hidden="true">{MARK[s.state].symbol}</span> <span className="sr-only">{MARK[s.state].text}: </span>
          {s.label}
        </li>
      ))}
    </ul>
  )
}
