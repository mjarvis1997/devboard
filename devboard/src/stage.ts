// Derives each issue's pipeline stage from its work PR (on the configured branch prefix), open/closed state, and this machine's sessions and plan
// file, read through traces.ts. The rules are the stage table in docs/devboard.md.
import { parseWorkBranch } from './traces'

export type Stage =
  | 'todo'
  | 'planning'
  | 'plan_review'
  | 'working'
  | 'work_review'
  | 'done'

export interface GhIssue {
  number: number
  title: string
  url: string
  state: 'OPEN' | 'CLOSED'
  createdAt: string
  closedAt: string | null
  commentCount: number
  labels: { name: string; color: string }[]
  assignees: { login: string; avatarUrl: string }[]
  updatedAt: string
}

export interface GhPull {
  number: number
  url: string
  headRefName: string
  isDraft: boolean
  state: 'OPEN' | 'MERGED' | 'CLOSED'
  mergedAt: string | null
  closedAt: string | null
  reviewDecision: string | null
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN'
}

export interface PrRef {
  number: number
  url: string
  state: GhPull['state']
  isDraft: boolean
}

export interface PlanStep {
  title: string
  done: boolean
}

// What a local plan file's checklist says (plans.ts parses it).
export interface PlanSummary {
  steps: PlanStep[]
  approachChoice: boolean
}

// What this machine knows about an issue beyond GitHub.
export interface LocalState {
  plan: PlanSummary | null
  workSession: boolean
  // Whether the checkout has the issue's work worktree, which a work session started outside devboard leaves too.
  workTree: boolean
  // A live plan session on the issue.
  planSession: { startedAt: string } | null
  // The plan file's mtime, null without one.
  planUpdatedAt: string | null
}

export interface PipelineIssue {
  number: number
  title: string
  url: string
  labels: GhIssue['labels']
  assignees: GhIssue['assignees']
  updatedAt: string
  stage: Stage
  waitingOnHuman: boolean
  needsApproachChoice: boolean
  changesRequested: boolean
  mergeConflict: boolean
  stepsDone: number | null
  stepsTotal: number | null
  // When a done issue was closed or its work PR merged; null for every other stage.
  completedAt: string | null
  claimedBy: string[]
  workPr: PrRef | null
  // Whether this machine has the issue's plan file.
  hasPlan: boolean
}

// An open `scout` report issue (docs/dev/scout.md); never a pipeline card.
export interface ScoutReport {
  number: number
  title: string
  url: string
  createdAt: string
  commentCount: number
}

export const SCOUT_LABEL = 'scout'

// An open unassigned issue, listed in Backlog for anyone to take; never a pipeline card.
export interface BacklogIssue {
  number: number
  title: string
  url: string
  labels: GhIssue['labels']
  createdAt: string
  updatedAt: string
  commentCount: number
}

// An open PR wins (a resume in flight); otherwise the latest merged one.
function pick(prs: GhPull[]): GhPull | null {
  const open = prs.find((pr) => pr.state === 'OPEN')
  if (open) return open
  const merged = prs.filter((pr) => pr.state === 'MERGED')
  merged.sort((a, b) => (b.mergedAt ?? '').localeCompare(a.mergedAt ?? ''))
  return merged[0] ?? null
}

export function workPrFor(issue: number, prs: GhPull[], prefix: string): GhPull | null {
  return pick(prs.filter((pr) => parseWorkBranch(pr.headRefName, prefix)?.issue === issue))
}

function stageOf(issue: GhIssue, work: GhPull | null, local: LocalState): Stage {
  if (issue.state === 'CLOSED') return 'done'
  if (work?.state === 'MERGED') return 'done'
  if (work?.state === 'OPEN') return work.isDraft ? 'working' : 'work_review'
  // Working signals come first, so an idle plan session left open beside a work session doesn't pull the card back.
  if (local.workSession || local.workTree || local.plan?.steps.some((s) => s.done)) return 'working'
  // Planning ends once the plan is written, not when its session ends.
  const plan = local.planSession
  if (plan && (local.planUpdatedAt === null || Date.parse(local.planUpdatedAt) < Date.parse(plan.startedAt))) return 'planning'
  if (local.plan) return 'plan_review'
  return 'todo'
}

function ref(pr: GhPull | null): PrRef | null {
  return pr && { number: pr.number, url: pr.url, state: pr.state, isDraft: pr.isDraft }
}

export function deriveStage(issue: GhIssue, prs: GhPull[], local: LocalState, prefix: string): PipelineIssue {
  const work = workPrFor(issue.number, prs, prefix)
  const stage = stageOf(issue, work, local)
  const steps = local.plan?.steps
  return {
    number: issue.number,
    title: issue.title,
    url: issue.url,
    labels: issue.labels,
    assignees: issue.assignees,
    updatedAt: issue.updatedAt,
    stage,
    waitingOnHuman: stage === 'plan_review' || stage === 'work_review',
    needsApproachChoice: stage === 'plan_review' && !!local.plan?.approachChoice,
    // A Working card's draft is already being reworked.
    changesRequested: stage === 'work_review' && work?.reviewDecision === 'CHANGES_REQUESTED',
    mergeConflict: work?.state === 'OPEN' && work.mergeable === 'CONFLICTING',
    stepsDone: steps ? steps.filter((s) => s.done).length : null,
    stepsTotal: steps ? steps.length : null,
    completedAt: stage === 'done' ? (issue.closedAt ?? work?.mergedAt ?? null) : null,
    claimedBy: issue.assignees.map((a) => a.login),
    workPr: ref(work),
    hasPlan: local.plan !== null,
  }
}

// Every in-flight issue plus the `limit` most recently completed ones.
export function keepRecentDone(issues: PipelineIssue[], limit: number): PipelineIssue[] {
  const done = issues
    .filter((i) => i.stage === 'done')
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
    .slice(0, limit)
  return [...issues.filter((i) => i.stage !== 'done'), ...done]
}

// An issue is on the board once it is closed or assigned to someone.
export function onBoard(issue: GhIssue): boolean {
  return issue.state === 'CLOSED' || issue.assignees.length > 0
}

// Open unassigned issues, most recently updated first.
export function backlogIssues(issues: GhIssue[]): BacklogIssue[] {
  return issues
    .filter((i) => i.state === 'OPEN' && i.assignees.length === 0)
    .map(({ number, title, url, labels, createdAt, updatedAt, commentCount }) => ({ number, title, url, labels, createdAt, updatedAt, commentCount }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

// Scout reports are kept out of the pipeline: open ones are listed on their own, closed ones dropped.
export function splitScoutReports(issues: GhIssue[]): { issues: GhIssue[]; scoutReports: ScoutReport[] } {
  const isReport = (i: GhIssue) => i.labels.some((l) => l.name === SCOUT_LABEL)
  const scoutReports = issues
    .filter((i) => isReport(i) && i.state === 'OPEN')
    .map(({ number, title, url, createdAt, commentCount }) => ({ number, title, url, createdAt, commentCount }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return { issues: issues.filter((i) => !isReport(i)), scoutReports }
}
