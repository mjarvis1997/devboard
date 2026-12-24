// The tracker and code host kinds devboard.json can declare, and what each supports; read at config load. See docs/configuration.md.

// move, comment, and assign can also be tracker moment actions; the rest are only CLI verbs (devboard issue).
export type ActionName = 'move' | 'comment' | 'assign' | 'create' | 'edit' | 'close' | 'labels'

// What a code host can write; reads are required of every host.
export type CodeActionName = 'create' | 'ready' | 'edit' | 'comment' | 'reply' | 'review'

export interface IssuesConfig {
  kind: 'github'
  // The GitHub Projects board the tracker's move writes to; absent on the defaults tier, with no board.
  project?: string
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
export interface CodeKind {
  actions: readonly CodeActionName[]
}

export const KINDS: { issues: Record<string, IssuesKind>; code: Record<string, CodeKind> } = {
  issues: { github: { actions: ['move', 'comment', 'assign', 'create', 'edit', 'close', 'labels'], keys: ['project'] } },
  code: { github: { actions: ['create', 'ready', 'edit', 'comment', 'reply', 'review'] } },
}

// The runner types a profile can declare; implementations are in src/runners.ts.
export const RUNNER_TYPES: readonly string[] = ['claude', 'antigravity']

// The launch verbs a profile's stages map to a runner.
export const STAGES = ['plan', 'work', 'serve', 'refine', 'review'] as const
export type Stage = (typeof STAGES)[number]
