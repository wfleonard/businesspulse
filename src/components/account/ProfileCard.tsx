import Link from 'next/link'
import { Card } from '@/components/ui/Card'
import type { AccountBrief } from '@/lib/account/brief'

/** What we read from the customer's website, and where to check it. */
export function ProfileCard({ brief, questions }: { brief: AccountBrief; questions: number | null }) {
  return (
    <Card className="mt-6">
      <h2 className="text-lg font-semibold text-dark">Business profile</h2>
      {(brief.status === 'queued' || brief.status === 'reading') && (
        <p className="mt-2 text-sm text-text-secondary">
          We&apos;re reading your website to learn what you sell and where you work. This usually takes a minute or two,
          and this page updates on its own.
        </p>
      )}
      {brief.status === 'ready' && (
        <>
          <p className="mt-2 text-sm text-text-secondary">Please check what we found. Your report questions are built from it.</p>
          <Link
            href="/account/brief"
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
          >
            Review and confirm
          </Link>
        </>
      )}
      {brief.status === 'confirmed' && brief.confirmed && (
        <>
          <p className="mt-2 text-sm text-text-secondary">
            {questions !== null
              ? `Confirmed. Your report asks ${questions} questions written for your business.`
              : 'Confirmed. We’re preparing your report questions from it.'}
          </p>
          <p className="mt-2 text-sm text-dark">{brief.confirmed.offerings.slice(0, 6).join(' · ')}</p>
          <Link href="/account/brief" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
            Make changes
          </Link>
        </>
      )}
      {brief.status === 'failed' && (
        <p className="mt-2 text-sm text-text-secondary">
          We couldn&apos;t finish reading your website. We&apos;ve been told and will follow up by email.
        </p>
      )}
    </Card>
  )
}
