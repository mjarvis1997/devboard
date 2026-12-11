// tmux session names, `<prefix>-<verb>-<issue>`. Shared with the page, so no Bun/Node imports.

const ISSUE_VERBS = ['plan', 'work', 'serve', 'refine']

export function sessionName(prefix: string, verb: string, issue: number): string {
  return `${prefix}-${verb}-${issue}`
}

export function parseSessionName(prefix: string, name: string): { verb: string | null; issue: number | null } {
  const m = new RegExp(`^${prefix}-(${ISSUE_VERBS.join('|')})-(\\d+)$`).exec(name)
  return m ? { verb: m[1], issue: Number(m[2]) } : { verb: null, issue: null }
}
