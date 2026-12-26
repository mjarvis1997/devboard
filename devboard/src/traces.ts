// The traces the workflow skills leave and devboard reads (the work branch, the project Status, the approach marker): each
// has one formatter (used by the `devboard` helpers) and one reader (used by stage.ts and plans.ts), so they cannot drift. See docs/trackers.md#traces.
// Shared with the page, so no Bun/Node imports.

import { ISSUE_ID_SOURCE, type IssueId } from './issueId'

// The Status option names `devboard status` accepts when setting an issue's Status by hand.
export const STATUS = { backlog: 'Backlog', todo: 'To Do', inProgress: 'In Progress', inReview: 'In Review' } as const
export type Status = (typeof STATUS)[keyof typeof STATUS]

export function isStatus(s: string): s is Status {
  return (Object.values(STATUS) as string[]).includes(s)
}

const SLUG_MAX = 40

// Lower-case words joined by `-`, at most 40 characters.
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/, '')
}

// Work branches are <prefix><id>-<slug>, the prefix being the config's branchPrefix; devboard ignores PRs without it.
export function workBranch(issue: IssueId, title: string, prefix: string): string {
  const slug = slugify(title)
  if (!slug) throw new Error('a work branch needs a title with at least one letter or digit')
  return `${prefix}${issue}-${slug}`
}

export function parseWorkBranch(ref: string, prefix: string): { issue: IssueId; slug: string } | null {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = new RegExp(`^${escaped}(${ISSUE_ID_SOURCE})-(.+)$`).exec(ref)
  return m ? { issue: m[1], slug: m[2] } : null
}

// Session worktrees live here under the checkout, made by `devboard worktree add`; see docs/trackers.md#worktrees.
export const WORKTREES_DIR = '.devboard/worktrees'
// Where Claude Code's EnterWorktree put them before; still read so sessions started before the move stay on the board.
export const LEGACY_WORKTREES_DIR = '.claude/worktrees'

const SESSION_WORKTREE = /^(?:work|plan|serve|review|no-plan)-[A-Za-z0-9._-]+$/

export function isSessionWorktree(name: string): boolean {
  return SESSION_WORKTREE.test(name) && !name.includes('..')
}

// A session's worktree, relative to the checkout; refuses any other name, so nothing is written outside the folder.
export function sessionWorktree(name: string): string {
  if (!isSessionWorktree(name)) throw new Error(`not a session worktree name: ${name} (work-, plan-, serve-, review- or no-plan- and letters, digits, ., _, -)`)
  return `${WORKTREES_DIR}/${name}`
}

// The worktree a work session enters, under the checkout; its presence says work has started on this machine.
export function workWorktree(issue: IssueId): string {
  return sessionWorktree(`work-${issue}`)
}

// The work worktree in the new folder and the old one: either says work has started.
export function workWorktrees(issue: IssueId): string[] {
  return [workWorktree(issue), `${LEGACY_WORKTREES_DIR}/work-${issue}`]
}

// The board's page for an issue's local plan.
export function planPath(issue: IssueId): string {
  return `/plan/${encodeURIComponent(issue)}`
}

// In a plan file's Decisions: the plan offers approaches, and the pick is given when work starts.
export const APPROACH_MARKER = 'Choose an approach when work starts'

export function hasApproachMarker(body: string): boolean {
  return body.includes(APPROACH_MARKER)
}
