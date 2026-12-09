// Derives each issue's pipeline stage from its claude/* PRs and project Status, read through traces.ts.
// The rules are the stage table in docs/devboard.md.
import { hasApproachMarker, parsePlanBranch, parseStepComment, parseWorkBranch, STATUS } from './traces'

export type Stage =
  | 'backlog'
  | 'todo'
  | 'planning'
  | 'plan_review'
  | 'ready_to_work'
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
  // The configured project's Status, or null when the issue is not on the project.
  status: string | null
}

export interface GhPull {
  number: number
  url: string
  headRefName: string
  headRefOid: string
  isDraft: boolean
  state: 'OPEN' | 'MERGED' | 'CLOSED'
  mergedAt: string | null
  closedAt: string | null
  body: string
  reviewDecision: string | null
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN'
  comments: string[]
  files: string[]
}

export interface PrRef {
  number: number
  url: string
  state: GhPull['state']
  isDraft: boolean
  // The plan's rendered OVERVIEW.md at the PR's head commit; null for work PRs and plans without one.
  overviewUrl: string | null
}

export interface PipelineIssue {
  number: number
  title: string
  url: string
  labels: GhIssue['labels']
  assignees: GhIssue['assignees']
  status: string | null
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
  planPr: PrRef | null
  workPr: PrRef | null
  // When the issue's latest plan PR was closed without merging, with no open or merged one; else null.
  planClosedAt: string | null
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

const OVERVIEW_FILE = /^plans\/todo\/[^/]+\/OVERVIEW\.md$/

// An open PR wins (a re-plan or resume in flight); otherwise the latest merged one.
function pick(prs: GhPull[]): GhPull | null {
  const open = prs.find((pr) => pr.state === 'OPEN')
  if (open) return open
  const merged = prs.filter((pr) => pr.state === 'MERGED')
  merged.sort((a, b) => (b.mergedAt ?? '').localeCompare(a.mergedAt ?? ''))
  return merged[0] ?? null
}

export function prsForIssue(issue: number, prs: GhPull[]): { plan: GhPull | null; work: GhPull | null } {
  return {
    plan: pick(prs.filter((pr) => parsePlanBranch(pr.headRefName) === issue)),
    work: pick(prs.filter((pr) => parseWorkBranch(pr.headRefName)?.issue === issue)),
  }
}

// The latest plan PR closed without merging, when no plan PR is open or merged.
export function closedPlan(issue: number, prs: GhPull[]): GhPull | null {
  const plans = prs.filter((pr) => parsePlanBranch(pr.headRefName) === issue)
  if (plans.some((pr) => pr.state !== 'CLOSED')) return null
  return plans.sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))[0] ?? null
}

// The latest "Step k/n done" comment on a work PR.
export function stepProgress(pr: GhPull): { done: number; total: number } | null {
  for (let i = pr.comments.length - 1; i >= 0; i--) {
    const step = parseStepComment(pr.comments[i])
    if (step) return { done: step.done, total: step.total }
  }
  return null
}

function stageOf(issue: GhIssue, plan: GhPull | null, work: GhPull | null, planClosed: boolean): Stage {
  if (issue.state === 'CLOSED') return 'done'
  if (work?.state === 'MERGED') return 'done'
  if (work?.state === 'OPEN') return work.isDraft ? 'working' : 'work_review'
  if (plan?.state === 'OPEN') return 'plan_review'
  // In Progress after the plan merged means /work is running before its first push.
  if (plan?.state === 'MERGED') return issue.status === STATUS.inProgress ? 'working' : 'ready_to_work'
  if (issue.status === STATUS.inProgress) return 'planning'
  // A rejected plan leaves In Review behind until devboard releases the claim.
  if (planClosed && issue.status === STATUS.inReview) return 'todo'
  if (issue.status === STATUS.todo) return 'todo'
  return 'backlog'
}

export function overviewUrl(pr: GhPull): string | null {
  const path = pr.files.find((f) => OVERVIEW_FILE.test(f))
  return path ? `${pr.url.replace(/\/pull\/\d+$/, '')}/blob/${pr.headRefOid}/${path}` : null
}

function ref(pr: GhPull | null, withOverview: boolean): PrRef | null {
  return pr && { number: pr.number, url: pr.url, state: pr.state, isDraft: pr.isDraft, overviewUrl: withOverview ? overviewUrl(pr) : null }
}

export function deriveStage(issue: GhIssue, prs: GhPull[]): PipelineIssue {
  const { plan, work } = prsForIssue(issue.number, prs)
  const rejected = closedPlan(issue.number, prs)
  const stage = stageOf(issue, plan, work, rejected !== null)
  const planOpen = plan?.state === 'OPEN'
  // The PR waiting on review; a Working card's draft is already being reworked.
  const reviewed = stage === 'plan_review' ? plan : stage === 'work_review' ? work : null
  const steps = work ? stepProgress(work) : null
  return {
    number: issue.number,
    title: issue.title,
    url: issue.url,
    labels: issue.labels,
    assignees: issue.assignees,
    status: issue.status,
    stage,
    waitingOnHuman: stage === 'plan_review' || stage === 'work_review',
    needsApproachChoice: planOpen && hasApproachMarker(plan.body),
    changesRequested: reviewed?.reviewDecision === 'CHANGES_REQUESTED',
    mergeConflict: [plan, work].some((pr) => pr?.state === 'OPEN' && pr.mergeable === 'CONFLICTING'),
    stepsDone: steps?.done ?? null,
    stepsTotal: steps?.total ?? null,
    completedAt: stage === 'done' ? (issue.closedAt ?? work?.mergedAt ?? null) : null,
    claimedBy: issue.assignees.map((a) => a.login),
    planPr: ref(plan, true),
    workPr: ref(work, false),
    planClosedAt: rejected?.closedAt ?? null,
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

// Scout reports are kept out of the pipeline: open ones are listed on their own, closed ones dropped.
export function splitScoutReports(issues: GhIssue[]): { issues: GhIssue[]; scoutReports: ScoutReport[] } {
  const isReport = (i: GhIssue) => i.labels.some((l) => l.name === SCOUT_LABEL)
  const scoutReports = issues
    .filter((i) => isReport(i) && i.state === 'OPEN')
    .map(({ number, title, url, createdAt, commentCount }) => ({ number, title, url, createdAt, commentCount }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return { issues: issues.filter((i) => !isReport(i)), scoutReports }
}
