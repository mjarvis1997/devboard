// The GitHub traces the workflow skills leave and devboard reads: each has one formatter (used by the
// `devboard` helpers) and one parser (used by stage.ts), so writers and reader cannot drift. See docs/devboard.md#traces.
// Shared with the page, so no Bun/Node imports.

// The project's Status values the stages read, plus Backlog, which refine and scout promote file into.
export const STATUS = { backlog: 'Backlog', todo: 'To Do', inProgress: 'In Progress', inReview: 'In Review' } as const
export type Status = (typeof STATUS)[keyof typeof STATUS]

export function isStatus(s: string): s is Status {
  return (Object.values(STATUS) as string[]).includes(s)
}

// Every branch a session pushes starts with this; devboard ignores other PRs.
export const BRANCH_PREFIX = 'claude/'
const PLAN_BRANCH = /^claude\/plan-(\d+)$/
const WORK_BRANCH = /^claude\/(\d+)-(.+)$/
const SLUG_MAX = 40

export function planBranch(issue: number): string {
  return `${BRANCH_PREFIX}plan-${issue}`
}

export function parsePlanBranch(ref: string): number | null {
  const m = PLAN_BRANCH.exec(ref)
  return m ? Number(m[1]) : null
}

// Lower-case words joined by `-`, at most 40 characters.
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/, '')
}

export function workBranch(issue: number, title: string): string {
  const slug = slugify(title)
  if (!slug) throw new Error('a work branch needs a title with at least one letter or digit')
  return `${BRANCH_PREFIX}${issue}-${slug}`
}

export function parseWorkBranch(ref: string): { issue: number; slug: string } | null {
  const m = WORK_BRANCH.exec(ref)
  return m ? { issue: Number(m[1]), slug: m[2] } : null
}

// The first line of a work PR comment that reports a finished step; any body follows a blank line.
export function stepComment(done: number, total: number, title: string, body?: string): string {
  const head = `Step ${done}/${total} done: ${title}`
  return body?.trim() ? `${head}\n\n${body.trim()}` : head
}

// The title is optional so older hand-written comments still count.
const STEP_COMMENT = /^Step (\d+)\/(\d+) done(?::\s*(.*))?/

export function parseStepComment(text: string): { done: number; total: number; title: string | null } | null {
  const m = STEP_COMMENT.exec(text)
  return m ? { done: Number(m[1]), total: Number(m[2]), title: m[3]?.trim() || null } : null
}

// In a plan file's Decisions: the plan offers approaches, and the pick is given when work starts.
export const APPROACH_MARKER = 'Choose an approach when work starts'

export function hasApproachMarker(body: string): boolean {
  return body.includes(APPROACH_MARKER)
}
