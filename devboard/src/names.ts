// tmux session names, `<prefix>-<verb>-<issue>`. Shared with the page, so no Bun/Node imports.

import { ISSUE_ID_SOURCE, type IssueId } from './issueId'

const ISSUE_VERBS = ['plan', 'work', 'serve', 'refine']

export function sessionName(prefix: string, verb: string, issue: IssueId): string {
  return `${prefix}-${verb}-${issue}`
}

export function parseSessionName(prefix: string, name: string): { verb: string | null; issue: IssueId | null } {
  const m = new RegExp(`^${prefix}-(${ISSUE_VERBS.join('|')})-(${ISSUE_ID_SOURCE})$`).exec(name)
  return m ? { verb: m[1], issue: m[2] } : { verb: null, issue: null }
}
