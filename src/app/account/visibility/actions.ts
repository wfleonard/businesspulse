'use server'

import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { getBusiness } from '@/lib/account/business'
import { canSeeVisibility } from '@/lib/aeo/monitor-schedule'
import { competitorSchema, setCompetitor } from '@/lib/aeo/visibility-data'
import { isAdmin, requireSession } from '@/lib/session'

/** Remove a site from the signed-in business's competitor list, or put it back. */
export async function updateCompetitor(formData: FormData): Promise<void> {
  const session = await requireSession()
  const { user } = session
  if (!canSeeVisibility(isAdmin(session))) notFound()
  const owned = await getBusiness(user.id)
  if (!owned) redirect('/account')
  const parsed = competitorSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) throw new Error('Invalid request')
  await setCompetitor(owned.id, parsed.data)
  revalidatePath('/account/visibility')
  // Only this page's own filters are carried back, so the form can't send anyone elsewhere.
  const back = String(formData.get('back') ?? '')
  redirect(`/account/visibility${/^\?[\w=&-]{1,300}$/.test(back) ? back : ''}`)
}
