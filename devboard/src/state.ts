// The dashboard snapshot: GitHub polled every minute (backing off after an error), sessions and locks every few seconds and
// on every hook. Served by /api/state and pushed to /api/events subscribers on change.
import { basename, join } from 'node:path'
import { ACTIVITY_DAYS, type MergedPr } from './activity'
import { boardsDir, readBoards } from './boards'
import { config, dashboardPort, repoRoot, stateDir } from './config'
import { fetchMerged, fetchPipeline, fetchRateLimit } from './github'
import { release, stop, tmuxSessions } from './launch'
import { readStations } from './locks'
import { Registry, type Session } from './sessions'
import { closedPlanActions } from './finished'
import { deriveStage, keepRecentDone, splitScoutReports, type PipelineIssue, type ScoutReport } from './stage'
import { STATUS } from './traces'
import type { BoardRef, RateLimit, Snapshot, Stations } from './types'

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
let pipeline: { fetchedAt: string | null; rateLimit: RateLimit | null; issues: PipelineIssue[]; scoutReports: ScoutReport[]; error?: string } = { fetchedAt: null, rateLimit: null, issues: [], scoutReports: [] }
let stations: Stations = readStations()
let activity: { prs: MergedPr[]; error?: string } = { prs: [] }
let boards: BoardRef[] = []
// No GitHub calls before this time (ms), set after a failure.
let githubPausedUntil = 0
// Plan closures already acted on, as `<issue>@<closedAt>`, so a failed release is not retried every poll.
const handledClosures = new Set<string>()
let snapshot: Snapshot = build()
// Change detection ignores fetchedAt, which moves on every poll.
let lastKey = ''
const listeners = new Set<(s: Snapshot) => void>()

// In Progress, claimed by this dashboard's dev, and no live session of ours on it.
export function isClaimStale(issue: PipelineIssue, login: string | null, live: Session[]): boolean {
  return (
    login !== null &&
    issue.status === STATUS.inProgress &&
    issue.claimedBy.includes(login) &&
    !live.some((s) => s.issue === issue.number)
  )
}

async function handleClosedPlans() {
  let released = false
  for (const issue of pipeline.issues) {
    const key = `${issue.number}@${issue.planClosedAt}`
    if (!issue.planClosedAt || handledClosures.has(key)) continue
    handledClosures.add(key)
    const { stopPlan, release: rel } = closedPlanActions(issue, LOGIN, registry.live())
    try {
      if (stopPlan) await stop('plan', issue.number)
      if (rel && LOGIN) await release(issue.number, LOGIN)
      released ||= rel
    } catch (e) {
      console.error(`closed plan PR for #${issue.number}: ${e instanceof Error ? e.message : e}`)
    }
  }
  if (released) void pollGithub()
}

function build(): Snapshot {
  const live = registry.live()
  return {
    repo: basename(repoRoot()),
    boards,
    fetchedAt: pipeline.fetchedAt,
    rateLimit: pipeline.rateLimit,
    login: LOGIN,
    issues: pipeline.issues.map((i) => ({ ...i, claimStale: isClaimStale(i, LOGIN, live) })),
    scoutReports: pipeline.scoutReports,
    sessions: registry.list(),
    sessionPrefix: config().sessionPrefix,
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
async function pauseGithub(e: unknown): Promise<string> {
  const message = e instanceof Error ? e.message : String(e)
  let until = Date.now() + GITHUB_BACKOFF_MS
  try {
    const { remaining, resetAt } = await fetchRateLimit()
    if (remaining === 0) until = Math.max(until, Date.parse(resetAt))
  } catch {
    // Keep the plain backoff.
  }
  githubPausedUntil = Math.max(githubPausedUntil, until)
  return `${message} (retrying at ${new Date(githubPausedUntil).toLocaleTimeString()})`
}

export async function pollGithub() {
  if (Date.now() < githubPausedUntil) return
  try {
    const { issues: all, prs, rateLimit } = await fetchPipeline()
    console.log(`GitHub rate limit: cost ${rateLimit.cost}, ${rateLimit.remaining}/${rateLimit.limit} left, resets ${rateLimit.resetAt}`)
    const { issues, scoutReports } = splitScoutReports(all)
    pipeline = { fetchedAt: new Date().toISOString(), rateLimit, issues: keepRecentDone(issues.map((i) => deriveStage(i, prs)), RECENT_DONE), scoutReports }
    await handleClosedPlans()
  } catch (e) {
    // Keep the last good issues so a GitHub hiccup does not blank the board.
    pipeline = { ...pipeline, error: await pauseGithub(e) }
  }
  refresh()
}

export async function pollActivity() {
  if (Date.now() < githubPausedUntil) return
  // A day of slack, since the page buckets by local day and the search date is UTC.
  const since = new Date(Date.now() - (ACTIVITY_DAYS + 1) * 86_400_000).toISOString().slice(0, 10)
  try {
    activity = { prs: await fetchMerged(since) }
  } catch (e) {
    activity = { ...activity, error: await pauseGithub(e) }
  }
  refresh()
}

export async function pollLocal() {
  registry.reconcile(await tmuxSessions())
  stations = readStations()
  // A preview lists no other boards.
  boards = process.env.DEVBOARD_PREVIEW === '1' ? [] : readBoards(boardsDir(), dashboardPort(config()))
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
