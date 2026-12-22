// The dashboard snapshot: the tracker and code host polled every minute (backing off after an error), sessions and locks every few seconds and
// on every hook. Served by /api/state and pushed to /api/events subscribers on change.
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { ACTIVITY_DAYS, type MergedPr } from './activity'
import { boardsDir, readBoards } from './boards'
import { config, repoRoot, stateDir } from './config'
import { dashboardPort } from './settings'
import { codeHost, HostError, issueTracker } from './hosts'
import { tmuxSessions } from './launch'
import { readStations } from './locks'
import { plansDir, readPlan } from './plans'
import { runnerSupports } from './runners'
import { Registry, type Session } from './sessions'
import { backlogIssues, deriveStage, keepRecentDone, onBoard, type Issue, type Pull, type PipelineIssue } from './stage'
import { workWorktrees } from './traces'
import type { BoardIssue, BoardRef, RateLimit, Snapshot, Stations } from './types'

// Every devboard and session shares the token's 5000-point hourly GraphQL budget; a poll costs about 5.
const GITHUB_POLL_MS = 60_000
// After a failed GitHub call, how long to wait when the budget is not what ran out.
const GITHUB_BACKOFF_MS = 5 * 60_000
// Lock files and tmux are local and cheap to read, so they refresh faster than GitHub.
const LOCAL_POLL_MS = 3_000
// The heatmap only needs day resolution, and its search pages through every merged PR.
const ACTIVITY_POLL_MS = 60_000
// How many done issues the Recently completed section shows.
const RECENT_DONE = 10

export const LOGIN = process.env.GITHUB_USERNAME || null

export const registry = new Registry(join(stateDir(), 'devboard-sessions.json'))
// This repo's per-user plan folder (docs/devboard.md#plans).
export const PLANS_DIR = plansDir(repoRoot())
// The last good poll's raw issues and PRs; stages are derived in build(), so plan ticks show on the local tick.
let pipeline: { fetchedAt: string | null; rateLimit: RateLimit | null; issues: Issue[]; prs: Pull[]; error?: string } = { fetchedAt: null, rateLimit: null, issues: [], prs: [] }
let stations: Stations = readStations()
let activity: { prs: MergedPr[]; error?: string } = { prs: [] }
let boards: BoardRef[] = []
// No GitHub calls before this time (ms), set after a failure.
let githubPausedUntil = 0
let snapshot: Snapshot = build()
// Change detection ignores fetchedAt, which moves on every poll.
let lastKey = ''
const listeners = new Set<(s: Snapshot) => void>()

// An open issue none of whose assignees is this dashboard's dev; with the login unknown, every assigned issue is ours.
export function isTeammate(issue: PipelineIssue, login: string | null): boolean {
  return login !== null && issue.stage !== 'done' && !issue.claimedBy.includes(login)
}

// Each on-board issue's stage, from the last poll plus this machine's plan files and live sessions.
function pipelineIssues(live: Session[]): PipelineIssue[] {
  const issues = pipeline.issues.filter(onBoard).map((i) => {
    const plan = readPlan(PLANS_DIR, String(i.number))
    const planSession = live.find((s) => s.verb === 'plan' && s.issue === String(i.number))
    return deriveStage(i, pipeline.prs, {
      plan: plan?.summary ?? null,
      planUpdatedAt: plan?.updatedAt ?? null,
      planSession: planSession ? { startedAt: planSession.startedAt } : null,
      workSession: live.some((s) => s.verb === 'work' && s.issue === String(i.number)),
      workTree: workWorktrees(String(i.number)).some((w) => existsSync(join(repoRoot(), w))),
    }, config().branchPrefix)
  })
  return keepRecentDone(issues, RECENT_DONE)
}

function build(): Snapshot {
  const live = registry.live()
  return {
    repo: basename(repoRoot()),
    boards,
    fetchedAt: pipeline.fetchedAt,
    rateLimit: pipeline.rateLimit,
    login: LOGIN,
    issues: pipelineIssues(live).map((i): BoardIssue => ({ ...i, teammate: isTeammate(i, LOGIN) })),
    backlog: backlogIssues(pipeline.issues),
    sessions: registry.list(),
    runners: runnerSupports(),
    sessionPrefix: config().sessionPrefix,
    branchPrefix: config().branchPrefix,
    stations,
    appPort: config().stations.servers?.appPort ?? null,
    activity,
    ...(pipeline.error ? { error: pipeline.error } : {}),
  }
}

export function getSnapshot(): Snapshot {
  return snapshot
}

export function subscribe(fn: (s: Snapshot) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// Rebuild from the current sources and push to subscribers if anything changed.
export function refresh() {
  snapshot = build()
  const key = JSON.stringify({ ...snapshot, fetchedAt: null })
  if (key === lastKey) return
  lastKey = key
  for (const fn of listeners) fn(snapshot)
}

// Pause GitHub calls until the budget resets when it is spent, else for the backoff; returns the error to show.
function pauseGithub(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e)
  let until = Date.now() + GITHUB_BACKOFF_MS
  if (e instanceof HostError && e.retryAt) until = Math.max(until, e.retryAt)
  githubPausedUntil = Math.max(githubPausedUntil, until)
  return `${message} (retrying at ${new Date(githubPausedUntil).toLocaleTimeString()})`
}

export async function pollGithub() {
  if (Date.now() < githubPausedUntil) return
  try {
    const [issues, prs] = await Promise.all([issueTracker().listIssues(), codeHost().listWorkPulls(config().branchPrefix)])
    const rateLimit = codeHost().budget?.() ?? null
    if (rateLimit) console.log(`GitHub rate limit: cost ${rateLimit.cost}, ${rateLimit.remaining}/${rateLimit.limit} left, resets ${rateLimit.resetAt}`)
    pipeline = { fetchedAt: new Date().toISOString(), rateLimit, issues, prs }
  } catch (e) {
    // Keep the last good issues so a GitHub hiccup does not blank the board.
    pipeline = { ...pipeline, error: pauseGithub(e) }
  }
  refresh()
}

export async function pollActivity() {
  if (Date.now() < githubPausedUntil) return
  // A day of slack, since the page buckets by local day and the search date is UTC.
  const since = new Date(Date.now() - (ACTIVITY_DAYS + 1) * 86_400_000).toISOString().slice(0, 10)
  try {
    activity = { prs: await codeHost().listMerged(since) }
  } catch (e) {
    activity = { ...activity, error: pauseGithub(e) }
  }
  refresh()
}

export async function pollLocal() {
  registry.reconcile(await tmuxSessions())
  stations = readStations()
  // A preview lists no other boards.
  boards = process.env.DEVBOARD_PREVIEW === '1' ? [] : readBoards(boardsDir(), dashboardPort())
  refresh()
}

export function startPolling() {
  void pollGithub()
  void pollLocal()
  void pollActivity()
  setInterval(pollGithub, GITHUB_POLL_MS)
  setInterval(pollActivity, ACTIVITY_POLL_MS)
  setInterval(pollLocal, LOCAL_POLL_MS)
}
