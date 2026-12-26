// How many of a board's sessions want the dev: the switcher's badge. Keep this file free of Bun/Node imports.
import { finished } from './finished'
import type { Snapshot } from './types'

// Sessions waiting on a permission or a question, plus idle plan sessions whose plan is done.
export function attention(s: Pick<Snapshot, 'sessions' | 'issues'>): number {
  return s.sessions.filter((x) => x.state === 'waiting' || (x.verb === 'plan' && finished(x, s.issues.find((i) => i.id === x.issue)))).length
}
