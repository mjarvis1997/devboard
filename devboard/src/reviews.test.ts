import { afterAll, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readReviews, shouldAutoReview, writeReviews } from './reviews'

const dir = mkdtempSync(join(tmpdir(), 'devboard-reviews-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

test('off never, always every time, once per work PR', () => {
  const record = [{ issue: '56', pr: 89, at: '' }]
  expect(shouldAutoReview('off', [], '56', 89)).toBe(false)
  expect(shouldAutoReview('always', record, '56', 89)).toBe(true)
  expect(shouldAutoReview('once', [], '56', 89)).toBe(true)
  expect(shouldAutoReview('once', record, '56', 89)).toBe(false)
  // A new work PR for the issue, after the first was closed, gets its own review.
  expect(shouldAutoReview('once', record, '56', 90)).toBe(true)
  expect(shouldAutoReview('once', record, '57', 89)).toBe(true)
})

test('the record round-trips; a missing or bad file reads as empty', () => {
  const file = join(dir, 'sub', 'devboard-reviews.json')
  expect(readReviews(file)).toEqual([])
  writeReviews(file, [{ issue: '56', pr: 89, at: 't' }])
  expect(readReviews(file)).toEqual([{ issue: '56', pr: 89, at: 't' }])
  writeFileSync(file, 'nope')
  expect(readReviews(file)).toEqual([])
  writeFileSync(file, JSON.stringify([{ issue: 56, pr: 89 }, { issue: '7', pr: 1, at: '' }]))
  expect(readReviews(file)).toEqual([{ issue: '7', pr: 1, at: '' }])
})
