import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { onWorkReady, readReviews, shouldAutoReview, writeReviews, type ReviewRecord, type WorkReadyDeps } from './reviews'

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

describe('onWorkReady', () => {
  // A board in memory: autoReview, the work PR after the poll, the launch check and result.
  function board(over: Partial<WorkReadyDeps> = {}) {
    let record: ReviewRecord[] = []
    const calls: string[] = []
    const logs: string[] = []
    let launched: (r: { ok: true } | { ok: false; error: string }) => void = () => {}
    const deps: WorkReadyDeps = {
      mode: () => 'once',
      poll: async () => void calls.push('poll'),
      workPr: () => ({ number: 89 }),
      check: async () => ({ ok: true }),
      run: () => {
        calls.push('run')
        return new Promise((res) => (launched = res))
      },
      read: () => record,
      write: (r) => void (record = r),
      log: (l) => void logs.push(l),
      now: () => new Date('2026-12-24T00:00:00Z'),
      ...over,
    }
    return { deps, calls, logs, record: () => record, setRecord: (r: ReviewRecord[]) => (record = r), launch: (r: Parameters<typeof launched>[0]) => launched(r) }
  }
  const tick = () => new Promise((r) => setTimeout(r, 0))

  test('off does nothing, not even a poll', async () => {
    const b = board({ mode: () => 'off' })
    expect(await onWorkReady('56', b.deps)).toBeNull()
    expect(b.calls).toEqual([])
  })

  test('once starts a review after a fresh poll and records it; a second ready on the same PR is skipped', async () => {
    const b = board()
    expect(await onWorkReady('56', b.deps)).toBe('#56 review started (autoReview once)')
    expect(b.calls).toEqual(['poll', 'run'])
    expect(b.record()).toEqual([{ issue: '56', pr: 89, at: '2026-12-24T00:00:00.000Z' }])
    b.launch({ ok: true })
    expect(await onWorkReady('56', b.deps)).toBe('#56 already reviewed once on PR #89 (autoReview once); no review started')
    expect(b.calls).toEqual(['poll', 'run', 'poll'])
  })

  test('always starts one on every ready', async () => {
    const b = board({ mode: () => 'always' })
    await onWorkReady('56', b.deps)
    await onWorkReady('56', b.deps)
    expect(b.calls.filter((c) => c === 'run')).toHaveLength(2)
    expect(b.record()).toHaveLength(1)
  })

  test('a refused check starts nothing and records nothing', async () => {
    const b = board({ check: async () => ({ ok: false, reason: '#56 is a teammate\'s issue' }) })
    expect(await onWorkReady('56', b.deps)).toBe('#56 is a teammate\'s issue; no review started')
    expect(b.calls).toEqual(['poll'])
    expect(b.record()).toEqual([])
  })

  test('a launch that fails takes its record back out, keeping the others', async () => {
    const b = board()
    await onWorkReady('56', b.deps)
    // Another issue's work-ready wrote meanwhile.
    b.setRecord([...b.record(), { issue: '57', pr: 90, at: '' }])
    b.launch({ ok: false, error: 'boom' })
    await tick()
    expect(b.record()).toEqual([{ issue: '57', pr: 90, at: '' }])
    expect(b.logs).toEqual(['automatic review of #56 failed to start: boom'])
  })

  test('the record is read again before writing, so a concurrent write is kept', async () => {
    const b = board()
    b.deps.check = async () => {
      b.setRecord([{ issue: '57', pr: 90, at: '' }])
      return { ok: true }
    }
    await onWorkReady('56', b.deps)
    expect(b.record().map((r) => r.issue)).toEqual(['57', '56'])
  })

  test('an unreadable profiles file says so instead of silently staying off', async () => {
    const b = board({ mode: () => { throw new Error('profiles.json: bad JSON') } })
    expect(await onWorkReady('56', b.deps)).toBe('autoReview not read (profiles.json: bad JSON); no review started for #56')
    expect(b.logs).toHaveLength(1)
    expect(b.calls).toEqual([])
  })
})
