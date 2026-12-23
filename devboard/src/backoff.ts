// When to retry GitHub after a failed call; state.ts keeps the pauses.
import { HostError } from './hosts'

// After a failed GitHub call, how long to wait when the budget is not what ran out.
export const GITHUB_BACKOFF_MS = 5 * 60_000

// The backoff from now, or later when a spent budget resets after that.
export function pauseUntil(e: unknown, now: number): number {
  const until = now + GITHUB_BACKOFF_MS
  return e instanceof HostError && e.retryAt ? Math.max(until, e.retryAt) : until
}
