import 'server-only'
import { and, desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { aeoResult, aeoRun, businessCompetitor, businessPanel, runAnalysis, visibilityScore } from '@/lib/db/schema'
import { linksToOwn } from './links'
import { getMonitorSchedule } from './monitor-runs'
import { SCORE_VERSION } from './visibility'
import { orderAnswers, type AnswerRow, type RunRow } from './visibility-view'

/**
 * Reads for the visibility dashboard. Each takes a business id that the caller
 * has already proved: the session user's own business, or any for an admin. A
 * run's public id comes from the URL, so it is only looked up within the business.
 */

/** Monitor runs with their score for one slice (overall or engine:claude), newest first. */
export async function listScoredRuns(businessId: string, slice: string, limit = 260): Promise<RunRow[]> {
  const rows = await db
    .select({
      id: aeoRun.id,
      publicId: aeoRun.publicId,
      status: aeoRun.status,
      slotAt: aeoRun.slotAt,
      createdAt: aeoRun.createdAt,
      analysisStatus: runAnalysis.status,
      cohortKey: visibilityScore.cohortKey,
      score: visibilityScore.score,
      usable: visibilityScore.usable,
      planned: visibilityScore.planned,
    })
    .from(aeoRun)
    .leftJoin(runAnalysis, eq(runAnalysis.runId, aeoRun.id))
    .leftJoin(
      visibilityScore,
      and(eq(visibilityScore.runId, aeoRun.id), eq(visibilityScore.slice, slice), eq(visibilityScore.scoreVersion, SCORE_VERSION))
    )
    .where(and(eq(aeoRun.businessId, businessId), eq(aeoRun.tier, 'monitor')))
    .orderBy(desc(aeoRun.createdAt))
    .limit(limit)
  return rows.map(({ slotAt, createdAt, score, ...r }) => ({
    ...r,
    at: slotAt ?? createdAt,
    score: score === null ? null : Number(score),
  }))
}

export function monitorRunQuery(businessId: string, publicId: string) {
  return db
    .select({
      id: aeoRun.id,
      publicId: aeoRun.publicId,
      domain: aeoRun.domain,
      otherDomains: aeoRun.otherDomains,
      engines: aeoRun.engines,
      slotAt: aeoRun.slotAt,
      createdAt: aeoRun.createdAt,
      directories: businessPanel.directoryDomains,
      references: businessPanel.referenceDomains,
    })
    .from(aeoRun)
    .leftJoin(businessPanel, eq(businessPanel.id, aeoRun.businessPanelId))
    .where(
      and(eq(aeoRun.businessId, businessId), eq(aeoRun.publicId, publicId), eq(aeoRun.tier, 'monitor'), eq(aeoRun.status, 'done'))
    )
    .limit(1)
}

export type RunDetail = {
  publicId: string
  at: Date
  engines: string[]
  own: string[]
  directories: string[]
  references: string[]
  answers: AnswerRow[]
  slices: Map<string, { score: number | null; usable: number; planned: number }>
}

/** One finished monitor run of this business with its answers and scores, or null. */
export async function loadMonitorRun(businessId: string, publicId: string): Promise<RunDetail | null> {
  const [run] = await monitorRunQuery(businessId, publicId)
  if (!run) return null
  const [rows, slices] = await Promise.all([
    db
      .select({
        id: aeoResult.id,
        engine: aeoResult.engine,
        category: aeoResult.category,
        query: aeoResult.query,
        model: aeoResult.model,
        answer: aeoResult.answer,
        error: aeoResult.error,
        nameMentioned: aeoResult.nameMentioned,
        recommended: aeoResult.recommended,
        recStance: aeoResult.recStance,
        recPosition: aeoResult.recPosition,
        recExcerpt: aeoResult.recExcerpt,
        recRivals: aeoResult.recRivals,
        rivals: aeoResult.rivals,
        sources: aeoResult.sources,
      })
      .from(aeoResult)
      .where(eq(aeoResult.runId, run.id)),
    db
      .select({ slice: visibilityScore.slice, score: visibilityScore.score, usable: visibilityScore.usable, planned: visibilityScore.planned })
      .from(visibilityScore)
      .where(and(eq(visibilityScore.runId, run.id), eq(visibilityScore.scoreVersion, SCORE_VERSION))),
  ])
  const own = [run.domain, ...run.otherDomains]
  return {
    publicId: run.publicId,
    at: run.slotAt ?? run.createdAt,
    engines: run.engines,
    own,
    directories: run.directories ?? [],
    references: run.references ?? [],
    answers: orderAnswers(rows.map((r) => ({ ...r, ownCited: linksToOwn(r, own) }))),
    slices: new Map(slices.map(({ slice, score, ...s }) => [slice, { ...s, score: score === null ? null : Number(score) }])),
  }
}

/** Competitor sites the business removed from its list. */
export async function dismissedCompetitors(businessId: string): Promise<string[]> {
  const rows = await db
    .select({ host: businessCompetitor.host })
    .from(businessCompetitor)
    .where(and(eq(businessCompetitor.businessId, businessId), eq(businessCompetitor.status, 'dismissed')))
    .orderBy(businessCompetitor.host)
  return rows.map((r) => r.host)
}

/** The Remove and Put back buttons. The host is all the form supplies: never a business id. */
export const competitorSchema = z.object({
  host: z
    .string()
    .trim()
    .toLowerCase()
    .max(253)
    .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/),
  intent: z.enum(['dismiss', 'restore']),
})

export async function setCompetitor(businessId: string, input: z.infer<typeof competitorSchema>): Promise<void> {
  const status = input.intent === 'dismiss' ? 'dismissed' : 'suggested'
  await db
    .insert(businessCompetitor)
    .values({ businessId, host: input.host, status })
    .onConflictDoUpdate({ target: [businessCompetitor.businessId, businessCompetitor.host], set: { status, updatedAt: new Date() } })
}

export type MonitoringSummary = { timezone: string; nextDueAt: Date | null; enabled: boolean }

export async function monitoringSummary(businessId: string): Promise<MonitoringSummary | null> {
  const s = await getMonitorSchedule(businessId)
  return s ? { timezone: s.timezone, nextDueAt: s.nextDueAt, enabled: s.enabled } : null
}

/** Whether the business has a schedule turned on or any monitor run to show. */
export async function hasMonitoring(businessId: string): Promise<boolean> {
  const [schedule, [run]] = await Promise.all([
    monitoringSummary(businessId),
    db
      .select({ id: aeoRun.id })
      .from(aeoRun)
      .where(and(eq(aeoRun.businessId, businessId), eq(aeoRun.tier, 'monitor')))
      .limit(1),
  ])
  return Boolean(schedule?.enabled || run)
}
