// One joined repo's board: the tracker and code host polled every minute while its page is open, else every five (backing off after an
// error), sessions and locks every few seconds and
// on every hook. Its snapshot is served by /api/state and pushed to /api/events subscribers on change. See docs/server.md.
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { ACTIVITY_DAYS, type MergedPr } from './activity'
import { pauseUntil } from './backoff'
import { HostError } from './hosts'
import { finished } from './finished'
import { stop, tmuxSessions, type Verb } from './launch'
import { pidAlive, readStations } from './locks'
import { readPlan } from './plans'
import { isRefined } from './refined'
import type { Repo } from './repo'
import { activeProfile, profileRunners } from './profiles'
import { runnerSupports } from './runners'
import { Registry, type Session } from './sessions'
import { backlogIssues, deriveStage, keepRecentDone, onBoard, type Issue, type Pull, type PipelineIssue } from './stage'
import { workWorktrees } from './traces'
import type { BoardIssue, RateLimit, Snapshot, Stations } from './types'

// Every board and session shares the token's 5000-point hourly GraphQL budget; a poll costs about 5. A repo whose page
// is open polls the tracker every minute, the others every five (the heatmap with them: it only needs day resolution).
export const VIEWED_POLL_MS = 60_000
export const UNVIEWED_POLL_MS = 300_000
// How often a board checks whether a poll is due.
const TICK_MS = 15_000
// Lock files and tmux are local and cheap to read, so they refresh faster than GitHub.
const LOCAL_POLL_MS = 3_000

// Whether a poll last started at lastPoll (ms; null: never) is due now.
export function pollDue(lastPoll: number | null, viewers: number, now: number): boolean {
  return lastPoll === null || now - lastPoll >= (viewers > 0 ? VIEWED_POLL_MS : UNVIEWED_POLL_MS)
}
// How many done issues the Recently completed section shows.
const RECENT_DONE = 10

// An open issue none of whose assignees is this dashboard's dev; with the login unknown, every assigned issue is ours.
export function isTeammate(issue: PipelineIssue, login: string | null): boolean {
  return login !== null && issue.stage !== 'done' && !issue.claimedBy.includes(login)
}

// An unreadable profiles file fails the launch with its own error; the page still lists the built-in runner.
function boardRunners(): Snapshot['profileRunners'] {
  try {
    return profileRunners(activeProfile())
  } catch {
    return profileRunners(null)
  }
}

function retrying(e: unknown, until: number): string {
  const message = e instanceof Error ? e.message : String(e)
  return `${message} (retrying at ${new Date(until).toLocaleTimeString()})`
}

export interface BoardOptions {
  login: string | null
  now?: () => number
  // Ends a finished session; defaults to the launcher's stop, as the page's Stop does.
  closeSession?: (s: Session) => Promise<void>
}

export class Board {
  readonly registry: Registry
  readonly login: string | null
  private readonly now: () => number
  private readonly closeSession: (s: Session) => Promise<void>
  // The last good poll's raw issues and PRs; stages are derived in build(), so plan ticks show on the local tick.
  private pipeline: { fetchedAt: string | null; rateLimit: RateLimit | null; issues: Issue[]; prs: Pull[]; error?: string } = { fetchedAt: null, rateLimit: null, issues: [], prs: [] }
  private stations: Stations
  private activity: { prs: MergedPr[]; error?: string } = { prs: [] }
  // No GitHub calls before this time (ms), set after a failure.
  private githubPausedUntil = 0
  // No heatmap polls before this time (ms), set after a heatmap failure that is not a spent budget.
  private activityPausedUntil = 0
  private snapshot: Snapshot
  // Change detection ignores fetchedAt, which moves on every poll.
  private lastKey = ''
  private readonly listeners = new Set<(s: Snapshot) => void>()
  private githubPoll: Promise<void> | null = null
  // When the last tracker and heatmap polls started (ms).
  private lastGithub: number | null = null
  private lastActivity: number | null = null
  // Open /api/events streams on this board.
  private viewers = 0
  private timers: ReturnType<typeof setInterval>[] = []
  private closed = false
  // Finished sessions close only after start(), so Boards built in tests never stop anything.
  private started = false
  // Sessions whose close is under way, so a refresh during it does not stop them again.
  private readonly closing = new Set<string>()

  constructor(
    readonly repo: Repo,
    opts: BoardOptions,
  ) {
    this.login = opts.login
    this.now = opts.now ?? Date.now
    this.closeSession = opts.closeSession ?? (async (s) => {
      await stop(this.repo, s.verb as Verb, s.issue!)
      await this.pollLocal()
    })
    this.registry = new Registry({ file: join(repo.stateDir, 'devboard-sessions.json'), prefix: repo.config.sessionPrefix })
    this.stations = this.readStations()
    this.snapshot = this.build()
  }

  private readStations(): Stations {
    return readStations(this.repo.config.stations, pidAlive, this.repo.config.branchPrefix)
  }

  // Each on-board issue's stage, from the last poll plus this machine's plan files and live sessions.
  private pipelineIssues(live: Session[]): PipelineIssue[] {
    const { repo, pipeline } = this
    const issues = pipeline.issues.filter(onBoard).map((i) => {
      const id = String(i.number)
      const plan = readPlan(repo.plansDir, id)
      const planSession = live.find((s) => s.verb === 'plan' && s.issue === id)
      const reviewSession = live.find((s) => s.verb === 'review' && s.issue === id)
      return deriveStage(i, pipeline.prs, {
        plan: plan?.summary ?? null,
        planUpdatedAt: plan?.updatedAt ?? null,
        planSession: planSession ? { startedAt: planSession.startedAt } : null,
        workSession: live.some((s) => s.verb === 'work' && s.issue === id),
        reviewSession: reviewSession ? { idle: reviewSession.state === 'idle' } : null,
        workTree: workWorktrees(id).some((w) => existsSync(join(repo.root, w))),
        refined: isRefined(repo.refinedDir, id),
      }, repo.config.branchPrefix)
    })
    return keepRecentDone(issues, RECENT_DONE)
  }

  private build(): Snapshot {
    const { repo, pipeline, login } = this
    const live = this.registry.live()
    return {
      repo: basename(repo.root),
      fetchedAt: pipeline.fetchedAt,
      rateLimit: pipeline.rateLimit,
      login,
      issues: this.pipelineIssues(live).map((i): BoardIssue => ({ ...i, teammate: isTeammate(i, login) })),
      backlog: backlogIssues(pipeline.issues, (id) => isRefined(repo.refinedDir, id)),
      sessions: this.registry.list(),
      runners: runnerSupports(),
      profileRunners: boardRunners(),
      sessionPrefix: repo.config.sessionPrefix,
      branchPrefix: repo.config.branchPrefix,
      stations: this.stations,
      appPort: repo.config.stations.servers?.appPort ?? null,
      activity: this.activity,
      ...(pipeline.error ? { error: pipeline.error } : {}),
    }
  }

  getSnapshot(): Snapshot {
    return this.snapshot
  }

  subscribe(fn: (s: Snapshot) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  // Rebuild from the current sources and push to subscribers if anything changed.
  refresh() {
    this.snapshot = this.build()
    this.autoClose()
    const key = JSON.stringify({ ...this.snapshot, fetchedAt: null })
    if (key === this.lastKey) return
    this.lastKey = key
    for (const fn of this.listeners) fn(this.snapshot)
  }

  // Ends each session whose skill is done (docs/sessions.md#states); a failed close is retried on the next refresh.
  private autoClose() {
    if (!this.started || this.closed) return
    for (const s of this.registry.live()) {
      if (s.issue === null || this.closing.has(s.name)) continue
      if (!finished(s, this.snapshot.issues.find((i) => i.id === s.issue))) continue
      this.closing.add(s.name)
      void this.closeSession(s)
        .catch((e) => console.error(`${this.repo.key}: could not close ${s.name}: ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => this.closing.delete(s.name))
    }
  }

  // Pause GitHub calls until the budget resets when it is spent, else for the backoff; returns the error to show.
  private pauseGithub(e: unknown): string {
    this.githubPausedUntil = Math.max(this.githubPausedUntil, pauseUntil(e, this.now()))
    return retrying(e, this.githubPausedUntil)
  }

  pollGithub(): Promise<void> {
    this.githubPoll ??= this.fetchGithub().finally(() => {
      this.githubPoll = null
    })
    return this.githubPoll
  }

  // A poll that starts after this call, not one already in flight that may predate a change just made on GitHub.
  async pollGithubFresh() {
    await this.githubPoll
    await this.pollGithub()
  }

  private async fetchGithub() {
    if (this.closed || this.now() < this.githubPausedUntil) return
    this.lastGithub = this.now()
    const { hosts, config } = this.repo
    try {
      const [issues, prs] = await Promise.all([hosts.issues.listIssues(), hosts.code.listWorkPulls(config.branchPrefix)])
      const rateLimit = hosts.code.budget?.() ?? null
      if (rateLimit) console.log(`${this.repo.key}: GitHub rate limit: cost ${rateLimit.cost}, ${rateLimit.remaining}/${rateLimit.limit} left, resets ${rateLimit.resetAt}`)
      this.pipeline = { fetchedAt: new Date(this.now()).toISOString(), rateLimit, issues, prs }
    } catch (e) {
      // Keep the last good issues so a GitHub hiccup does not blank the board.
      this.pipeline = { ...this.pipeline, error: this.pauseGithub(e) }
    }
    this.refresh()
  }

  async pollActivity() {
    if (this.closed || this.now() < Math.max(this.githubPausedUntil, this.activityPausedUntil)) return
    // A day of slack, since the page buckets by local day and the search date is UTC.
    this.lastActivity = this.now()
    const since = new Date(this.now() - (ACTIVITY_DAYS + 1) * 86_400_000).toISOString().slice(0, 10)
    try {
      this.activity = { prs: await this.repo.hosts.code.listMerged(since) }
    } catch (e) {
      // Only a spent budget pauses the issue poll too; any other heatmap failure backs off the heatmap alone.
      if (e instanceof HostError && e.reason === 'rate-limited') {
        this.activity = { ...this.activity, error: this.pauseGithub(e) }
      } else {
        this.activityPausedUntil = pauseUntil(e, this.now())
        this.activity = { ...this.activity, error: retrying(e, this.activityPausedUntil) }
      }
    }
    this.refresh()
  }

  async pollLocal() {
    if (this.closed) return
    this.registry.reconcile(await tmuxSessions())
    this.stations = this.readStations()
    this.refresh()
  }

  // An open page counts as a viewer; the first one polls at once when the last poll is older than a viewed board's interval.
  setViewers(n: number) {
    const was = this.viewers
    this.viewers = Math.max(0, n)
    if (was === 0 && this.viewers > 0 && !this.closed) this.tick()
  }

  getViewers(): number {
    return this.viewers
  }

  // The polls that are due.
  tick() {
    const now = this.now()
    if (pollDue(this.lastGithub, this.viewers, now)) void this.pollGithub()
    if (pollDue(this.lastActivity, this.viewers, now)) void this.pollActivity()
  }

  start() {
    this.started = true
    void this.pollLocal()
    this.tick()
    this.timers.push(
      setInterval(() => this.tick(), TICK_MS),
      setInterval(() => void this.pollLocal(), LOCAL_POLL_MS),
    )
  }

  // Stops its polls and drops its listeners; its sessions keep running.
  close() {
    this.closed = true
    this.started = false
    for (const t of this.timers) clearInterval(t)
    this.timers = []
    this.listeners.clear()
  }
}
