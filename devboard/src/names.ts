// tmux session names, `<prefix>-<verb>-<issue>` or `<prefix>-scout`. Shared with the page, so no Bun/Node imports.

// The one session devboard launches without an issue.
export const ISSUELESS_VERB = 'scout'
const ISSUE_VERBS = ['plan', 'work', 'serve', 'refine', 'promote']

export function sessionName(prefix: string, verb: string, issue: number | null): string {
  return issue === null ? `${prefix}-${verb}` : `${prefix}-${verb}-${issue}`
}

export function parseSessionName(prefix: string, name: string): { verb: string | null; issue: number | null } {
  if (name === sessionName(prefix, ISSUELESS_VERB, null)) return { verb: ISSUELESS_VERB, issue: null }
  const m = new RegExp(`^${prefix}-(${ISSUE_VERBS.join('|')})-(\\d+)$`).exec(name)
  return m ? { verb: m[1], issue: Number(m[2]) } : { verb: null, issue: null }
}
