// Derives each issue's pipeline stage from its work PR (on the configured branch prefix), open/closed state, and this machine's sessions and plan
// file, read through traces.ts. The rules are the stage table in docs/board.md#pipeline.
import type { IssueId } from './issueId'
import { parseWorkBranch } from './traces'

export type Stage =
  | 'todo'
  | 'planning'
  | 'plan_review'
  | 'working'
  | 'work_review'
  | 'done'

export interface Issue {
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

export interface Pull {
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
  state: Pull['state']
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
  // This machine recorded a refine that left the issue ready to plan.
  refined: boolean
  // A live review session on the issue; idle once it has posted or given up.
  reviewSession: { idle: boolean } | null
}

export interface PipelineIssue {
  id: IssueId
  title: string
  url: string
  labels: Issue['labels']
  assignees: Issue['assignees']
  updatedAt: string
  stage: Stage
  // Out of Waiting on you while a review session works on the ready PR.
  waitingOnHuman: boolean
  // A review session is working on the ready work PR.
  reviewing: boolean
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
  // This machine recorded a refine that left the issue ready to plan.
  refined: boolean
}

// An open unassigned issue, listed in Backlog for anyone to take; never a pipeline card.
export interface BacklogIssue {
  id: IssueId
  title: string
  url: string
  labels: Issue['labels']
  createdAt: string
  updatedAt: string
  commentCount: number
  refined: boolean
}

// An open PR wins (a resume in flight); otherwise the latest merged one.
function pick(prs: Pull[]): Pull | null {
  const open = prs.find((pr) => pr.state === 'OPEN')
  if (open) return open
  const merged = prs.filter((pr) => pr.state === 'MERGED')
  merged.sort((a, b) => (b.mergedAt ?? '').localeCompare(a.mergedAt ?? ''))
  return merged[0] ?? null
}

export function workPrFor(issue: IssueId, prs: Pull[], prefix: string): Pull | null {
  return pick(prs.filter((pr) => parseWorkBranch(pr.headRefName, prefix)?.issue === issue))
}

function stageOf(issue: Issue, work: Pull | null, local: LocalState): Stage {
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

function ref(pr: Pull | null): PrRef | null {
  return pr && { number: pr.number, url: pr.url, state: pr.state, isDraft: pr.isDraft }
}

export function deriveStage(issue: Issue, prs: Pull[], local: LocalState, prefix: string): PipelineIssue {
  const work = workPrFor(String(issue.number), prs, prefix)
  const stage = stageOf(issue, work, local)
  const steps = local.plan?.steps
  const reviewing = stage === 'work_review' && local.reviewSession !== null && !local.reviewSession.idle
  return {
    id: String(issue.number),
    title: issue.title,
    url: issue.url,
    labels: issue.labels,
    assignees: issue.assignees,
    updatedAt: issue.updatedAt,
    stage,
    waitingOnHuman: (stage === 'plan_review' || stage === 'work_review') && !reviewing,
    reviewing,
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
    refined: local.refined,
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
export function onBoard(issue: Issue): boolean {
  return issue.state === 'CLOSED' || issue.assignees.length > 0
}

// Open unassigned issues, most recently updated first.
export function backlogIssues(issues: Issue[], refined: (id: IssueId) => boolean = () => false): BacklogIssue[] {
  return issues
    .filter((i) => i.state === 'OPEN' && i.assignees.length === 0)
    .map(({ number, title, url, labels, createdAt, updatedAt, commentCount }) => ({ id: String(number), title, url, labels, createdAt, updatedAt, commentCount, refined: refined(String(number)) }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}
