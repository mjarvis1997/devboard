// The tracker and code host kinds devboard.json can declare, and what each supports; read at config load. See docs/devboard.md#configuration.

export type ActionName = 'move' | 'comment' | 'assign'

export interface IssuesConfig {
  kind: 'github'
  // The GitHub Projects board the tracker's move writes to.
  project: string
}

export interface CodeConfig {
  kind: 'github'
}

export interface IssuesKind {
  actions: readonly ActionName[]
  // Keys besides kind that the kind requires, each a non-empty string.
  keys: readonly string[]
}

// Known at config load without importing implementations, so an unsupported action is a config error.
export const KINDS: { issues: Record<string, IssuesKind>; code: Record<string, Record<string, never>> } = {
  issues: { github: { actions: ['move', 'comment', 'assign'], keys: ['project'] } },
  code: { github: {} },
}
