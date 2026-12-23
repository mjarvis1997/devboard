// The /api/state shape, shared with the page (web/). Keep this file free of Bun/Node imports.
import type { MergedPr } from './activity'
import type { IssueId } from './issueId'
import type { RunnerSupports } from './runners'
import type { Session } from './sessions'
import type { BacklogIssue, PipelineIssue } from './stage'

export type { MergedPr } from './activity'
export type { Session, SessionState } from './sessions'
export type { BacklogIssue, PipelineIssue, PlanStep, PrRef, Stage } from './stage'

export interface LockEntry {
  pid: number
  issue: IssueId | null
  branch: string | null
  since: string | null
  // The checkout being served (servers.lock only).
  root: string | null
}

// A station devboard.json does not configure is null.
export interface Stations {
  testdb: { holder: LockEntry | null; waiters: LockEntry[] } | null
  servers: { holder: LockEntry | null } | null
}

// GitHub's GraphQL budget for the profile's token, as of the last pipeline poll.
export interface RateLimit {
  cost: number
  limit: number
  remaining: number
  resetAt: string
}

export interface BoardIssue extends PipelineIssue {
  // Open and assigned, but not to this dashboard's dev: shown in Teammates, not the lanes.
  teammate: boolean
}

export interface BoardRef {
  name: string
  port: number
}

export interface Snapshot {
  // This board's repo: the served checkout's directory name.
  repo: string
  // The other devboards running on this machine; always empty on a preview.
  boards: BoardRef[]
  fetchedAt: string | null
  rateLimit: RateLimit | null
  login: string | null
  issues: BoardIssue[]
  // Open unassigned issues, most recently updated first; never in `issues`.
  backlog: BacklogIssue[]
  sessions: Session[]
  // What each runner type supports, so the page shows a session's Join link or its tmux fallback.
  runners: Record<string, RunnerSupports>
  // The board profile's runner names, for a free session's runner; the built-in claude with no profile.
  profileRunners: { names: string[]; default: string }
  // devboard.json's sessionPrefix, for session names the page builds.
  sessionPrefix: string
  // devboard.json's branchPrefix, for telling work PRs apart in the page.
  branchPrefix: string
  stations: Stations
  // The served app's port, null without the servers station.
  appPort: number | null
  // PRs merged in the last ~30 days, for the activity heatmap.
  activity: { prs: MergedPr[]; error?: string }
  error?: string
}
