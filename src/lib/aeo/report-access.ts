import { sql } from 'drizzle-orm'
import { aeoRun } from '@/lib/db/schema'

/**
 * Which runs a client may read as a report: every Pulse run they paid for,
 * and a monitor run only once an admin has shared its fix report. This says
 * nothing about whose run it is; callers still check the owner.
 */
export const clientReportRun = sql`(${aeoRun.tier} = 'pulse' or (${aeoRun.tier} = 'monitor' and exists (
  select 1 from pulse_report shared where shared.run_id = ${aeoRun.id} and shared.shared_at is not null
)))`
