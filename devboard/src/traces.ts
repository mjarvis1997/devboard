// The traces the workflow skills leave and devboard reads (the work branch, the project Status, the approach marker): each
// has one formatter (used by the `devboard` helpers) and one reader (used by stage.ts and plans.ts), so they cannot drift. See docs/devboard.md#traces.
// Shared with the page, so no Bun/Node imports.

import { ISSUE_ID_SOURCE, type IssueId } from './issueId'

// The Status option names setup renames a board to for the standard tracker mapping; `devboard status` checks against them.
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

// The worktree a work session enters, under the checkout; its presence says work has started on this machine.
export function workWorktree(issue: IssueId): string {
  return `.claude/worktrees/work-${issue}`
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
