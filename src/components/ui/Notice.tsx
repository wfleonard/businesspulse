import { cn } from '@/lib/utils'

const TONE = {
  success: 'bg-success/10 text-success',
  error: 'bg-danger/10 text-danger',
  info: 'bg-gray-100 text-text-secondary',
}

/** One line about what just happened. */
export function Notice({ tone = 'success', children, className }: { tone?: keyof typeof TONE; children: React.ReactNode; className?: string }) {
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded-md px-3 py-2 text-sm print:hidden', TONE[tone], className)}>
      {children}
    </p>
  )
}

/** The `notice` or `error` a server action sent back in the address. */
export function QueryNotice({ query, className }: { query: Record<string, string | string[] | undefined>; className?: string }) {
  return (
    <>
      {typeof query.notice === 'string' && <Notice className={className}>{query.notice}</Notice>}
      {typeof query.error === 'string' && (
        <Notice tone="error" className={className}>
          {query.error}
        </Notice>
      )}
    </>
  )
}
