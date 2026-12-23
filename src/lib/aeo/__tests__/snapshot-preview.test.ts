/** @jest-environment node */
jest.mock('@/lib/db', () => ({ db: {} }))

import { buildCannedPlan } from '../plan'
import { previewSnapshotQuestions } from '../snapshot-preview'

const subject = { businessName: 'Acme', domain: 'acme.com', service: 'roof repair', city: 'Red Bank', state: 'NJ' }
const panel = {
  questions: Array.from({ length: 60 }, (_, i) => ({ c: ['service-geo', 'cost', 'permits', 'problem'][i % 4], q: `{service} question ${i} in {city}, {state}` })),
  directoryDomains: [],
  referenceDomains: [],
  version: 1,
}

it('previews exactly what the worker would ask', () => {
  const preview = previewSnapshotQuestions(panel, subject, 20)
  expect(preview).toHaveLength(20)
  expect(preview).toEqual(buildCannedPlan(panel, subject, subject.domain, 20).questions)
  expect(preview[0].q).toMatch(/^roof repair question \d+ in Red Bank, New Jersey$/)
})

it('gives another website its own set', () => {
  expect(previewSnapshotQuestions(panel, { ...subject, domain: 'other.com' }, 20)).not.toEqual(previewSnapshotQuestions(panel, subject, 20))
})

it('is empty, not an error, when nothing can be filled', () => {
  expect(previewSnapshotQuestions({ ...panel, questions: [] }, subject, 20)).toEqual([])
})
