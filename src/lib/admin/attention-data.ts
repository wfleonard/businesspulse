import 'server-only'
import { and, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm'
import { listAccessRequests } from '@/lib/access/requests'
import { countFixesWaiting } from '@/lib/aeo/fix-requests'
import { CANCELED_ERROR } from '@/lib/aeo/pulse'
import { listScanRequests } from '@/lib/aeo/scan-requests'
import { db } from '@/lib/db'
import { aeoRequest, aeoRun, business, monitorSchedule } from '@/lib/db/schema'
import { attentionItems, type AttentionItem } from './attention'
import { listBusinessStatuses } from './business-status-data'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export async function loadAttention(now: Date = new Date()): Promise<AttentionItem[]> {
  const [access, scans, fixes, statuses, failedRuns] = await Promise.all([
    listAccessRequests(),
    listScanRequests(),
    countFixesWaiting(),
    listBusinessStatuses(),
    db
      .select({ id: business.id, name: business.name })
      .from(aeoRun)
      .innerJoin(business, eq(business.id, aeoRun.businessId))
      .where(
        and(
          inArray(aeoRun.tier, ['pulse', 'monitor']),
          eq(aeoRun.status, 'failed'),
          ne(sql`coalesce(${aeoRun.error}, '')`, CANCELED_ERROR),
          gte(aeoRun.finishedAt, new Date(now.getTime() - WEEK_MS))
        )
      )
      .orderBy(desc(aeoRun.finishedAt)),
  ])
  return attentionItems({
    accessRequests: access.filter((r) => r.status === 'pending').length,
    scanRequests: scans.length,
    fixesToQuote: fixes.toQuote,
    fixesToStart: fixes.toStart,
    businesses: statuses.map((s) => s.facts),
    failedRuns,
  })
}

export type HomeRun = {
  id: string
  type: string
  name: string
  href: string
  status: 'queued' | 'running' | 'done' | 'failed'
  citedCount: number
  questionCount: number
  createdAt: Date
  startedAt: Date | null
  finishedAt: Date | null
}

/** Snapshots, checks, and reports: the ones going on now, or the latest finished. */
export async function listHomeRuns(which: 'active' | 'finished', limit: number): Promise<HomeRun[]> {
  const rows = await db
    .select({
      id: aeoRun.id,
      publicId: aeoRun.publicId,
      tier: aeoRun.tier,
      businessId: aeoRun.businessId,
      name: sql<string>`coalesce(${business.name}, (select nullif(q.business_name, '') from ${aeoRequest} q where q.run_id = ${aeoRun.id} order by q.created_at limit 1), ${aeoRun.domain})`,
      status: aeoRun.status,
      citedCount: aeoRun.citedCount,
      questionCount: aeoRun.questionCount,
      createdAt: aeoRun.createdAt,
      startedAt: aeoRun.startedAt,
      finishedAt: aeoRun.finishedAt,
    })
    .from(aeoRun)
    .leftJoin(business, eq(business.id, aeoRun.businessId))
    .where(which === 'active' ? inArray(aeoRun.status, ['queued', 'running']) : eq(aeoRun.status, 'done'))
    .orderBy(which === 'active' ? aeoRun.createdAt : sql`${aeoRun.finishedAt} desc nulls last`)
    .limit(limit)

  return rows.map(({ publicId, tier, businessId, ...r }) => {
    if (tier === 'monitor' && businessId) {
      const base = `/dashboard/pulse/${businessId}`
      return { ...r, type: 'Check', href: r.status === 'done' ? `${base}/visibility/answers?run=${publicId}` : `${base}/checks` }
    }
    if (tier === 'pulse') return { ...r, type: 'AI search report', href: `/dashboard/pulse/report/${publicId}` }
    return { ...r, type: 'Free snapshot', href: `/dashboard/aeo/${r.id}` }
  })
}

/** This month's check spend against the ceiling, for each business with a schedule or any spend. */
export async function monthlySpendByBusiness(): Promise<{ id: string; name: string; spent: number; cap: number | null }[]> {
  // The same sum as monitorSpentThisMonthUsd, for every business at once.
  const spent = sql<number>`(
    select (coalesce(sum(r.cost_usd), 0) + coalesce(sum(a.cost_usd), 0))::float8
    from aeo_run r left join run_analysis a on a.run_id = r.id
    where r.business_id = ${business.id} and r.tier = 'monitor' and r.created_at >= date_trunc('month', now())
  )`
  const rows = await db
    .select({ id: business.id, name: business.name, spent, cap: monitorSchedule.monthlyCapUsd, enabled: monitorSchedule.enabled })
    .from(business)
    .leftJoin(monitorSchedule, eq(monitorSchedule.businessId, business.id))
    .orderBy(business.name)
  return rows
    .map((r) => ({ id: r.id, name: r.name, spent: Number(r.spent), cap: r.cap === null ? null : Number(r.cap), enabled: r.enabled }))
    .filter((r) => r.enabled || r.spent > 0)
    .map(({ id, name, spent, cap }) => ({ id, name, spent, cap }))
}
