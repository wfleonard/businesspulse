import 'server-only'
import { eq, sql } from 'drizzle-orm'
import { applyConfirmation, type AccountBrief, type ConfirmResult } from '@/lib/account/brief'
import { profileChanged, profileValues, type SaveResult } from '@/lib/account/business'
import type { BusinessProfileInput, ConfirmBriefInput } from '@/lib/account/schema'
import { db } from '@/lib/db'
import { business, businessBrief } from '@/lib/db/schema'
import { queueBrief } from './brief-jobs'

/**
 * What the admin does for a business: add one with no customer login
 * (business.user_id is null), such as Saxon's own, and edit or confirm any
 * business, with a login or without. Unlike src/lib/account, these functions
 * take a business id: every caller must be behind requireAdmin().
 */

const invalid = (field: string, error: string): SaveResult => ({ ok: false, field, error })

/** Add a business with no login, and queue the read of its site. */
export async function createManagedBusiness(input: BusinessProfileInput): Promise<SaveResult> {
  const values = await profileValues(input)
  if (!values) return invalid('industry', 'Choose an industry from the list')

  const result = await db.transaction(async (tx): Promise<SaveResult> => {
    // One at a time per website, so a double submit adds one business.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`managed_business:${values.domain}`}))`)
    const [existing] = await tx.select({ name: business.name }).from(business).where(eq(business.domain, values.domain)).limit(1)
    if (existing) return invalid('website', `${existing.name} already uses this website. Open it from the Clients page.`)
    const [row] = await tx.insert(business).values({ userId: null, ...values }).returning()
    return { ok: true, business: row }
  })
  if (result.ok) await queueBrief(result.business.id)
  return result
}

/** Edit any business. A customer's login stays attached; only the profile changes. */
export async function updateBusinessAsAdmin(businessId: string, input: BusinessProfileInput): Promise<SaveResult> {
  const values = await profileValues(input)
  if (!values) return invalid('industry', 'Choose an industry from the list')
  const [before] = await db.select().from(business).where(eq(business.id, businessId)).limit(1)
  if (!before) return invalid('name', 'This business no longer exists.')
  if (before.domain !== values.domain) {
    const [taken] = await db.select({ name: business.name }).from(business).where(eq(business.domain, values.domain)).limit(1)
    if (taken) return invalid('website', `${taken.name} already uses this website.`)
  }
  const [row] = await db.update(business).set({ ...values, updatedAt: new Date() }).where(eq(business.id, businessId)).returning()
  if (!row) return invalid('name', 'This business no longer exists.')
  // The admin asked for this change, so the once-a-day limit doesn't apply.
  if (profileChanged(before, row)) await queueBrief(row.id, { force: true })
  return { ok: true, business: row }
}

export async function getBriefForAdmin(businessId: string): Promise<AccountBrief | null> {
  const [row] = await db
    .select({ brief: businessBrief, businessName: business.name, businessId: business.id })
    .from(businessBrief)
    .innerJoin(business, eq(business.id, businessBrief.businessId))
    .where(eq(business.id, businessId))
    .limit(1)
  return row ? { ...row.brief, businessName: row.businessName, businessId: row.businessId } : null
}

/** Confirm a brief as the admin, which queues the panel draft. */
export async function confirmBriefAsAdmin(businessId: string, input: ConfirmBriefInput): Promise<ConfirmResult> {
  const result = await applyConfirmation(await getBriefForAdmin(businessId), input)
  return result.ok ? { ok: true } : result
}
