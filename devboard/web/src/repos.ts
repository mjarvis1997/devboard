// The switcher's rows from /_devboard/repos. Keep free of DOM access. See docs/board.md.

export interface RepoRow {
  key: string
  name: string
  root: string
  state: 'up' | 'failed' | 'gone'
  error?: string
  attention: number
}

// The button's badge: what the other repos want from you.
export function othersAttention(rows: RepoRow[], current: string): number {
  return rows.filter((r) => r.key !== current).reduce((n, r) => n + r.attention, 0)
}

// The dim word beside a repo that isn't serving, with its error as the tooltip; null for one that is up.
export function rowStatus(r: RepoRow): { word: string; title: string } | null {
  if (r.state === 'up') return null
  if (r.state === 'gone') return { word: 'gone', title: `${r.root} is gone` }
  return { word: 'failed', title: r.error ?? 'failed to open' }
}
