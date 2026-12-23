import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { aeoRun, type aeoPanel } from '@/lib/db/schema'
import { buildCannedPlan, PermanentRunError } from './plan'
import type { PanelQuestion } from './questions'

/** What a customer enters on the free snapshot form that decides their questions. */
export type SnapshotSubject = { businessName: string; domain: string; service: string; city: string; state: string }

type Panel = Pick<typeof aeoPanel.$inferSelect, 'questions' | 'directoryDomains' | 'referenceDomains' | 'version'>

/**
 * The questions a free snapshot would ask this business, from the same plan
 * the worker builds, so the preview can't drift from what customers get.
 */
export function previewSnapshotQuestions(panel: Panel, subject: SnapshotSubject, count: number): PanelQuestion[] {
  try {
    return buildCannedPlan(panel, subject, subject.domain, count).questions
  } catch (err) {
    if (err instanceof PermanentRunError) return []
    throw err
  }
}

/** The newest finished free snapshot of a website, if any. */
export async function latestSnapshotRun(domain: string) {
  const [run] = await db
    .select({ id: aeoRun.id, finishedAt: aeoRun.finishedAt, citedCount: aeoRun.citedCount, questionCount: aeoRun.questionCount })
    .from(aeoRun)
    .where(and(eq(aeoRun.domain, domain), eq(aeoRun.tier, 'snapshot'), eq(aeoRun.status, 'done')))
    .orderBy(desc(aeoRun.finishedAt))
    .limit(1)
  return run ?? null
}
