// How many of a board's sessions want the dev: the switcher's badge. Keep this file free of Bun/Node imports.
import type { Snapshot } from './types'

// Sessions waiting on a permission or a question; finished ones close by themselves.
export function attention(s: Pick<Snapshot, 'sessions'>): number {
  return s.sessions.filter((x) => x.state === 'waiting').length
}
