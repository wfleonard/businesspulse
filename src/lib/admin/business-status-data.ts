import 'server-only'
import { sql } from 'drizzle-orm'
import { cache } from 'react'
import { monitorMode } from '@/lib/aeo/monitor-schedule'
import { getPulseBusiness } from '@/lib/aeo/pulse'
import { SCORE_VERSION } from '@/lib/aeo/visibility'
import { db } from '@/lib/db'
import { businessStatus, type BusinessStatus, type StatusFacts } from './business-status'

type Row = {
  id: string
  name: string
  has_login: boolean
  brief_status: StatusFacts['briefStatus']
  approved: number | null
  monitored: number | null
  draft_waiting: boolean
  drafting: boolean
  schedule_on: boolean | null
  check_active: boolean
  check_id: string | null
  check_ms: number | null
  check_score: number | null
  report_id: string | null
  report_status: NonNullable<StatusFacts['fixReport']>['status'] | null
  report_shared: boolean | null
}

async function loadFacts(businessId?: string): Promise<StatusFacts[]> {
  const monitoring = monitorMode() !== 'off'
  const result = await db.execute<Row>(sql`
    select b.id, b.name, b.user_id is not null as has_login, bb.status as brief_status,
      jsonb_array_length(p.questions) as approved,
      (select count(*)::int from jsonb_array_elements(p.questions) q where (q->>'baseline')::boolean) as monitored,
      exists (select 1 from business_panel d where d.business_id = b.id and d.status = 'draft') as draft_waiting,
      exists (select 1 from business_panel d where d.business_id = b.id and d.status in ('queued', 'drafting')) as drafting,
      s.enabled as schedule_on,
      exists (select 1 from aeo_run r where r.business_id = b.id and r.tier = 'monitor' and r.status in ('queued', 'running')) as check_active,
      c.public_id as check_id, c.ms as check_ms, c.score as check_score,
      f.public_id as report_id, f.status as report_status, f.shared as report_shared
    from business b
    left join business_brief bb on bb.business_id = b.id
    left join business_panel p on p.business_id = b.id and p.status = 'approved'
    left join monitor_schedule s on s.business_id = b.id
    left join lateral (
      select r.public_id, (extract(epoch from r.created_at) * 1000)::float8 as ms, v.score::float8 as score
      from aeo_run r
      left join visibility_score v on v.run_id = r.id and v.slice = 'overall' and v.score_version = ${SCORE_VERSION}
      where r.business_id = b.id and r.tier = 'monitor' and r.status = 'done'
      order by r.created_at desc limit 1
    ) c on true
    left join lateral (
      select r.public_id, pr.status, pr.shared_at is not null as shared
      from pulse_report pr join aeo_run r on r.id = pr.run_id
      where r.business_id = b.id and r.tier = 'monitor'
      order by r.created_at desc limit 1
    ) f on true
    ${businessId ? sql`where b.id = ${businessId}::uuid` : sql``}
    order by b.name
  `)
  return result.rows.map((r) => ({
    id: r.id,
    name: r.name,
    hasLogin: r.has_login,
    briefStatus: r.brief_status,
    approvedQuestions: r.approved === null ? null : Number(r.approved),
    monitoredQuestions: Number(r.monitored ?? 0),
    draftWaiting: r.draft_waiting,
    drafting: r.drafting,
    monitoring,
    scheduleOn: r.schedule_on === true,
    checkActive: r.check_active,
    lastCheck: r.check_id ? { publicId: r.check_id, at: new Date(Number(r.check_ms)), score: r.check_score === null ? null : Number(r.check_score) } : null,
    fixReport: r.report_id && r.report_status ? { publicId: r.report_id, status: r.report_status, shared: r.report_shared === true } : null,
  }))
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** One business with its owner and profile, or null. Cached for the request. */
export const loadBusiness = cache(async (businessId: string) => (UUID.test(businessId) ? getPulseBusiness(businessId) : null))

/** One business's status. Cached for the request: the layout and the page both ask. */
export const getBusinessStatus = cache(async (businessId: string): Promise<BusinessStatus | null> => {
  const [facts] = await loadFacts(businessId)
  return facts ? businessStatus(facts) : null
})

/** Every client's status, by name. */
export async function listBusinessStatuses(): Promise<{ facts: StatusFacts; status: BusinessStatus }[]> {
  return (await loadFacts()).map((facts) => ({ facts, status: businessStatus(facts) }))
}
