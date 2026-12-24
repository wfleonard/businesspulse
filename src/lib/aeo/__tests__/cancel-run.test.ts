/** @jest-environment node */
jest.mock('server-only', () => ({}))
jest.mock('@/lib/db', () => {
  const { drizzle } = jest.requireActual('drizzle-orm/node-postgres')
  return { db: drizzle.mock() }
})

import { cancelQueuedRunQuery } from '../pulse'

it('cancels only a queued Pulse or monitor run that nobody paid for', () => {
  const { sql, params } = cancelQueuedRunQuery('run-1').toSQL()
  const where = sql.slice(sql.indexOf(' where '))
  expect(where).toContain('"aeo_run"."id" =')
  expect(where).toContain('"aeo_run"."status" =')
  expect(where).toContain('"aeo_run"."tier" in')
  expect(where).toMatch(/not exists \(select .* from "pulse_order" where "pulse_order"."run_id" = "aeo_run"."id"\)/)
  expect(params).toEqual(expect.arrayContaining(['run-1', 'queued', 'pulse', 'monitor', 'failed']))
})
