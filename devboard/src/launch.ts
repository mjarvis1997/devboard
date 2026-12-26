// Launch/stop: the pre-checks (pure, tested) and the side effects around
// bin/devboard-launch.sh. The claim rules are in docs/server.md#launching-claims-and-release.
import { join } from 'node:path'
import { LEGACY_SERVE_PREFIX } from './config'
import { dashboardPort } from './settings'
import { run, runOk } from './exec'
import { planClash } from './finished'
import { HostError } from './hosts'
import { ISSUE_ID_SOURCE, issueRef, type IssueId } from './issueId'
import type { Stage } from './kinds'
import { FREE_VERB, freeSessionName } from './names'
import { pluginDir } from './plugin'
import { activeProfile, runnerForStage, type NamedRunner, type Profile } from './profiles'
import type { Repo } from './repo'
import { runnerFor } from './runners'
import { sessionName, type Session } from './sessions'
import type { BacklogIssue, PipelineIssue } from './stage'

export type Verb = Stage
// Verbs whose launch first claims the issue for GITHUB_USERNAME.
export const CLAIMING: Verb[] = ['plan', 'work', 'refine']

const LAUNCHER = new URL('../bin/devboard-launch.sh', import.meta.url).pathname

export interface LaunchContext {
  // The repo's sessionPrefix.
  prefix: string
  login: string | null
  issue: PipelineIssue | undefined
  tmuxNames: string[]
  // The registry's live sessions.
  sessions: Session[]
  // Whether devboard.json configures the servers station; serve needs it.
  canServe: boolean
  // The issue the dev servers are serving, from servers.lock.
  servingIssue: IssueId | null
}

export type Check =
  | { ok: true }
  | { ok: false; reason: string; confirm?: boolean }

// The issue's live review session that has not gone idle: it is still reading the PR or posting.
function activeReview(issueId: IssueId, live: Session[]): Session | undefined {
  return live.find((s) => s.verb === 'review' && s.issue === issueId && s.state !== 'ended' && s.state !== 'idle')
}

// Not claiming: only your own ready work PR. An idle review session is let through, for the launch to replace.
function checkReview(issueId: IssueId, ctx: LaunchContext): Check {
  const name = sessionName(ctx.prefix, 'review', issueId)
  const ref = issueRef(issueId)
  if (activeReview(issueId, ctx.sessions)) return { ok: false, reason: `already reviewing ${ref}` }
  const idle = ctx.sessions.some((s) => s.name === name && s.state === 'idle')
  if (!idle && ctx.tmuxNames.includes(name)) return { ok: false, reason: `${name} is already running` }
  const issue = ctx.issue
  if (!issue) return { ok: false, reason: `${ref} is not an open issue on the board` }
  if (issue.stage !== 'work_review') return { ok: false, reason: `${ref} has no work PR ready for review (${issue.stage})` }
  if (!ctx.login) return { ok: false, reason: 'GITHUB_USERNAME is unset, so whose issue it is cannot be told (start with devboard start)' }
  if (!issue.claimedBy.includes(ctx.login)) return { ok: false, reason: `${ref} is not yours: reviews run only on your own issues` }
  return { ok: true }
}

export function checkLaunch(verb: Verb, issueId: IssueId, ctx: LaunchContext, confirmed = false): Check {
  if (verb === 'review') return checkReview(issueId, ctx)
  const name = sessionName(ctx.prefix, verb, issueId)
  const ref = issueRef(issueId)
  if (ctx.tmuxNames.includes(name)) return { ok: false, reason: `${name} is already running` }
  const issue = ctx.issue
  if (!issue) return { ok: false, reason: `${ref} is not an open issue on the board` }

  if (verb === 'serve') {
    if (!ctx.canServe) return { ok: false, reason: 'no dev-servers station in devboard.json, so there is nothing to serve on' }
    // Serving is last-one-wins, so replacing another issue's stack only needs a confirm.
    if (ctx.servingIssue !== null && ctx.servingIssue !== issueId && !confirmed) {
      return { ok: false, confirm: true, reason: `the dev servers are serving ${issueRef(ctx.servingIssue)}; serving ${ref} replaces it` }
    }
    return { ok: true }
  }

  if (verb === 'refine' && issue.stage !== 'todo') {
    return { ok: false, reason: `${ref} is past refining (${issue.stage})` }
  }
  if (!ctx.login) return { ok: false, reason: 'GITHUB_USERNAME is unset, so the claim cannot be made (start with devboard start)' }
  const others = issue.claimedBy.filter((l) => l !== ctx.login)
  if (others.length) return { ok: false, reason: `${ref} is claimed by ${others.join(', ')}` }
  const clash = planClash(verb, issueId, ctx.sessions)
  if (clash?.verb === 'review') return { ok: false, reason: `${clash.name} is reviewing ${ref}'s work PR; let it finish first` }
  if (clash) return { ok: false, reason: `${clash.name} is running on ${ref}'s plan; stop it or let it finish first` }
  // An open work PR can be resumed or reworked from its review feedback alone.
  if (verb === 'work' && !issue.hasPlan && issue.workPr?.state !== 'OPEN') {
    return { ok: false, reason: `no plan for ${ref} on this machine; plan it here first` }
  }
  return { ok: true }
}

export async function tmuxSessions(): Promise<string[]> {
  // Exits non-zero with "no server running" when there are no sessions at all.
  const { code, stdout } = await run(['tmux', 'list-sessions', '-F', '#{session_name}'], process.cwd())
  return code === 0 ? stdout.split('\n').filter(Boolean) : []
}

export async function claim(repo: Repo, issue: PipelineIssue, login: string) {
  if (!issue.claimedBy.includes(login)) await assign(repo, issue.id, login)
}

// Assigning from Backlog: only an issue the board currently lists as unassigned and open, so a stale page can't take a claim.
export function checkAssign(issueId: IssueId, ctx: { login: string | null; backlog: BacklogIssue[] }): Check {
  if (!ctx.login) return { ok: false, reason: 'GITHUB_USERNAME is unset, so the issue cannot be assigned (start with devboard start)' }
  if (!ctx.backlog.some((i) => i.id === issueId)) return { ok: false, reason: `${issueRef(issueId)} is not an unassigned open issue` }
  return { ok: true }
}

export async function assign(repo: Repo, issue: IssueId, login: string) {
  const t = repo.hosts.issues
  if (!t.assign) throw new HostError('unsupported', `the ${t.kind} tracker can't assign issues`)
  await t.assign(issue, login)
}

export async function launch(repo: Repo, verb: Verb, issue: IssueId) {
  runnerFor(runnerForStage(activeProfile(), verb).type).prepare({ plugin: pluginDir(), root: repo.root })
  const { code, stdout, stderr } = await run([LAUNCHER, verb, issue], repo.root, launcherEnv(repo, { verb, issue }))
  if (code !== 0) throw new Error(stderr.trim() || stdout.trim() || `devboard-launch.sh exit ${code}`)
}

export async function stop(repo: Repo, verb: Verb, issue: IssueId) {
  await runOk([LAUNCHER, 'stop', verb, issue], repo.root, launcherEnv(repo, null))
}

// A free session: no issue and no prompt, at the repo root, with a runner picked by name.
export async function launchFree(repo: Repo, n: string, runner: NamedRunner) {
  runnerFor(runner.type).prepare({ plugin: pluginDir(), root: repo.root })
  const { code, stdout, stderr } = await run([LAUNCHER, FREE_VERB, n], repo.root, launcherEnv(repo, { free: n, runner }))
  if (code !== 0) throw new Error(stderr.trim() || stdout.trim() || `devboard-launch.sh exit ${code}`)
}

export async function stopFree(repo: Repo, n: string) {
  await runOk([LAUNCHER, 'stop', FREE_VERB, n], repo.root, launcherEnv(repo, null))
}

// The planning skill is named p, since the built-in /plan would shadow a bare plan.
const SKILLS: Record<Verb, string> = { plan: 'p', work: 'work', serve: 'serve', refine: 'refine', review: 'review' }

// What the launcher reads from devboard.json and the board's profile, passed in its environment; with a launch,
// also the stage's runner's command (bundled plugin first, so every session has the skills and hooks) and its prompt.
// A free launch names its runner and has no prompt.
export function launcherEnv(repo: Pick<Repo, 'key' | 'root' | 'config'>, launch: { verb: Verb; issue: IssueId } | { free: string; runner: NamedRunner } | null, profile: Profile | null = activeProfile(), plugin: string | null = pluginDir()): Record<string, string> {
  const c = repo.config
  const env: Record<string, string> = {
    DEVBOARD_ROOT: repo.root,
    DEVBOARD_PREFIX: c.sessionPrefix,
    DEVBOARD_ENV_FILE: profile?.envFile ?? '',
    // The sessions' hooks post to this server, at this repo's prefix.
    DEVBOARD_PORT: String(dashboardPort()),
    DEVBOARD_REPO: repo.key,
  }
  if (!launch) return env
  const free = 'free' in launch
  const chosen = free ? launch.runner : runnerForStage(profile, launch.verb)
  const runner = runnerFor(chosen.type)
  const prompt = free ? '' : runner.prompt(SKILLS[launch.verb], launch.issue)
  const args = [...(c.runnerArgs[chosen.type] ?? []), ...chosen.args]
  const name = free ? freeSessionName(c.sessionPrefix, launch.free) : sessionName(c.sessionPrefix, launch.verb, launch.issue)
  const { cmd, ready } = runner.session({ name, prompt, args, plugin, root: repo.root })
  return { ...env, DEVBOARD_CMD: JSON.stringify(cmd), DEVBOARD_PROMPT: prompt, DEVBOARD_READY: ready ?? '', DEVBOARD_RUNNER: runner.type }
}

// The served checkout, if it is a /serve worktree devboard may remove; never anything else.
export function serveWorktree(repo: Pick<Repo, 'root' | 'config'>, root: string | null): string | null {
  const prefix = repo.config.stations.servers?.serveWorktreePrefix
  if (!prefix || !root || root.includes('..')) return null
  return [prefix, LEGACY_SERVE_PREFIX].some((p) => root.startsWith(join(repo.root, p))) ? root : null
}

// Stop serving: end every <prefix>-serve-* session, take the dev servers down, and remove the
// serve worktree they ran from. A serve session and its stack live and die together.
export async function stopServing(repo: Repo, root: string | null) {
  const servers = repo.config.stations.servers
  if (!servers) throw new Error('no dev-servers station in devboard.json')
  const serveSession = new RegExp(`^${repo.config.sessionPrefix}-serve-(?:${ISSUE_ID_SOURCE})$`)
  for (const name of (await tmuxSessions()).filter((n) => serveSession.test(n))) {
    await run(['tmux', 'kill-session', '-t', `=${name}`], repo.root)
  }
  await runOk(['sh', '-c', servers.down], repo.root)
  const worktree = serveWorktree(repo, root)
  // Twice --force: a worktree may be locked (Claude Code's EnterWorktree locks the ones it creates).
  if (worktree) await runOk(['git', 'worktree', 'remove', '--force', '--force', worktree], repo.root)
}
