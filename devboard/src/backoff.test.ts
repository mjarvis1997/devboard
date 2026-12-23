import { describe, expect, test } from 'bun:test'
import { GITHUB_BACKOFF_MS, pauseUntil } from './backoff'
import { HostError } from './hosts'

describe('pauseUntil', () => {
  const now = 1_000_000

  test('backs off for five minutes after a plain error', () => {
    expect(pauseUntil(new Error('boom'), now)).toBe(now + GITHUB_BACKOFF_MS)
  })

  test('waits for a spent budget to reset when that is later', () => {
    const retryAt = now + GITHUB_BACKOFF_MS + 60_000
    expect(pauseUntil(new HostError('rate-limited', 'spent', retryAt), now)).toBe(retryAt)
  })

  test('keeps the backoff when the budget resets sooner', () => {
    expect(pauseUntil(new HostError('rate-limited', 'spent', now + 1_000), now)).toBe(now + GITHUB_BACKOFF_MS)
  })
})
