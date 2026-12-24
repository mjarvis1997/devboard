// tmux session names: `<prefix>-<verb>-<issue>`, and `<prefix>-session-<n>` for a free session. Shared with the page, so no Bun/Node imports.

import { ISSUE_ID_SOURCE, type IssueId } from './issueId'

const ISSUE_VERBS = ['plan', 'work', 'serve', 'refine', 'review']

// A free session's verb: not an issue verb, so its names never clash with a ticket session's.
export const FREE_VERB = 'session'

export function sessionName(prefix: string, verb: string, issue: IssueId): string {
  return `${prefix}-${verb}-${issue}`
}

export function freeSessionName(prefix: string, n: string): string {
  return `${prefix}-${FREE_VERB}-${n}`
}

// A free session's number, or null for any other name.
export function parseFreeSession(prefix: string, name: string): string | null {
  return new RegExp(`^${prefix}-${FREE_VERB}-([1-9][0-9]*)$`).exec(name)?.[1] ?? null
}

// A free session carries no issue, so its number is never read as one.
export function parseSessionName(prefix: string, name: string): { verb: string | null; issue: IssueId | null } {
  if (parseFreeSession(prefix, name) !== null) return { verb: FREE_VERB, issue: null }
  const m = new RegExp(`^${prefix}-(${ISSUE_VERBS.join('|')})-(${ISSUE_ID_SOURCE})$`).exec(name)
  return m ? { verb: m[1], issue: m[2] } : { verb: null, issue: null }
}

// The smallest free-session number whose name is not taken.
export function nextFreeNumber(prefix: string, taken: string[]): string {
  const used = new Set(taken)
  let n = 1
  while (used.has(freeSessionName(prefix, String(n)))) n++
  return String(n)
}
