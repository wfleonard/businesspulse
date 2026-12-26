/** Dates and money as the admin pages show them. */

export function formatDate(date: Date | null): string {
  if (!date) return '-'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  }).format(date)
}

export function money(cents: number): string {
  return '$' + (cents / 100).toFixed(2)
}
