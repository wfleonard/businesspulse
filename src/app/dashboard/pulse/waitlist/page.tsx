import { ClientsHeader } from '@/components/admin/ClientsHeader'
import { ConfirmSubmit } from '@/components/aeo/ConfirmSubmit'
import { Card } from '@/components/ui/Card'
import { pulseLaunchEmail } from '@/lib/access/emails'
import { waitlistRecipients } from '@/lib/aeo/monitor'
import { requireAdmin } from '@/lib/session'
import { emailMonitorWaitlist } from '../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Waitlist | BusinessPulse' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** People waiting for the one email saying Pulse is open. */
export default async function WaitlistPage({ searchParams }: Props) {
  await requireAdmin()
  const [query, waitlist] = await Promise.all([searchParams, waitlistRecipients()])

  return (
    <div className="space-y-6">
      <ClientsHeader query={query} />
    <Card>
      <p className="text-sm text-text-secondary">
        {waitlist.pending.length} waiting for the one email saying Pulse is open · {waitlist.notified} already emailed
        {waitlist.erased > 0 && ' · ' + waitlist.erased + ' can’t be reached (contact details erased after four months)'}
      </p>
      {waitlist.pending.length > 0 && (
        <>
          <p className="mt-2 text-xs text-text-secondary">
            To: {waitlist.pending.slice(0, 8).map((r) => r.email).join(', ')}
            {waitlist.pending.length > 8 && ' and ' + (waitlist.pending.length - 8) + ' more'}
          </p>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-primary">Preview the email</summary>
            <div className="mt-2 rounded-md border border-border bg-gray-50 p-3 text-xs whitespace-pre-wrap text-dark">
              {'Subject: ' + pulseLaunchEmail({ domain: waitlist.pending[0].domain }).subject + '\n\n' + pulseLaunchEmail({ domain: waitlist.pending[0].domain }).text}
            </div>
          </details>
          <form action={emailMonitorWaitlist} className="">
            <ConfirmSubmit
              message={'Email ' + waitlist.pending.length + ' people that Pulse is open? Each address gets it once; it is never repeated.'}
              className="bg-primary text-white hover:bg-primary/90"
            >
              Email the waitlist
            </ConfirmSubmit>
          </form>
        </>
      )}
    </Card>
    </div>
  )
}
