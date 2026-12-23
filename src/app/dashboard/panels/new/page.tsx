import Link from 'next/link'
import { AddPanelForm } from '@/components/aeo/PanelForms'
import { Card } from '@/components/ui/Card'
import { requireAdmin } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Add a panel | BusinessPulse' }

/** Start an industry panel, for any business of that kind. */
export default async function NewPanelPage() {
  await requireAdmin()
  return (
    <div className="max-w-2xl">
      <Link href="/dashboard/panels" className="text-sm text-primary hover:underline">
        ← Panels
      </Link>
      <h1 className="mt-2 text-2xl font-bold text-dark">Add a panel</h1>
      <p className="mt-1 text-sm text-text-secondary">
        A generic question set for a kind of business, not one company. Next, Claude drafts about 60 questions for you to
        review. Once you publish it, the industry can be picked for free snapshots and new businesses.
      </p>
      <p className="mt-1 text-sm text-text-secondary">
        Setting up one specific company?{' '}
        <Link href="/dashboard/pulse/new" className="text-primary hover:underline">
          Add a business
        </Link>{' '}
        instead.
      </p>
      <Card className="mt-6">
        <AddPanelForm />
      </Card>
    </div>
  )
}
