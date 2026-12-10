// Launch/stop/release: the pre-checks (pure, tested) and the side effects around
// bin/devboard-launch.sh. The claim rules are in docs/devboard.md.
// Also markReady: a Backlog issue's Status to To Do, no session involved.
import { join } from 'node:path'
import { config, dashboardPort, repoRoot } from './config'
import { run, runOk } from './exec'
import { planClash } from './finished'
import { gh, setStatus } from './github'
import { ensurePlansDir } from './plans'
import { pluginArgs } from './plugin'
import { activeProfile, type Profile } from './profiles'
import { sessionName, type Session } from './sessions'
import type { PipelineIssue, ScoutReport } from './stage'
import { STATUS } from './traces'

export type Verb = 'plan' | 'work' | 'serve' | 'refine' | 'promote' | 'scout'
// Verbs whose launch first claims the issue for GITHUB_USERNAME.
export const CLAIMING: Verb[] = ['plan', 'work', 'refine']

const LAUNCHER = new URL('../bin/devboard-launch.sh', import.meta.url).pathname

export interface LaunchContext {
  login: string | null
  issue: PipelineIssue | undefined
  tmuxNames: string[]
  // The registry's live sessions.
  sessions: Session[]
  // Whether devboard.json configures the servers station; serve needs it.
  canServe: boolean
  // The issue the dev servers are serving, from servers.lock.
  servingIssue: number | null
  scoutReports: ScoutReport[]
}

export type Check =
  | { ok: true }
  | { ok: false; reason: string; confirm?: boolean }

// `issueNumber` is null only for scout, which runs without an issue.
export function checkLaunch(verb: Verb, issueNumber: number | null, ctx: LaunchContext, confirmed = false): Check {
  const name = sessionName(verb, issueNumber)
  if (ctx.tmuxNames.includes(name)) return { ok: false, reason: `${name} is already running` }
  if (verb === 'scout') return { ok: true }
  if (issueNumber === null) return { ok: false, reason: `${verb} needs an issue` }
  if (verb === 'promote') {
    return ctx.scoutReports.some((r) => r.number === issueNumber) ? { ok: true } : { ok: false, reason: `#${issueNumber} is not an open scout report` }
  }
  const issue = ctx.issue
  if (!issue) return { ok: false, reason: `#${issueNumber} is not an open issue on the board` }

  if (verb === 'serve') {
    if (!ctx.canServe) return { ok: false, reason: 'no dev-servers station in devboard.json, so there is nothing to serve on' }
    // Serving is last-one-wins, so replacing another issue's stack only needs a confirm.
    if (ctx.servingIssue !== null && ctx.servingIssue !== issueNumber && !confirmed) {
      return { ok: false, confirm: true, reason: `the dev servers are serving #${ctx.servingIssue}; serving #${issueNumber} replaces it` }
    }
    return { ok: true }
  }

  if (verb === 'refine' && issue.stage !== 'backlog' && issue.stage !== 'todo') {
    return { ok: false, reason: `#${issueNumber} is past refining (${issue.stage})` }
  }
  if (!ctx.login) return { ok: false, reason: 'GITHUB_USERNAME is unset, so the claim cannot be made (start with devboard start)' }
  const others = issue.claimedBy.filter((l) => l !== ctx.login)
  if (others.length) return { ok: false, reason: `#${issueNumber} is claimed by ${others.join(', ')}` }
  // In Progress with no assignee: a session someone started outside devboard.
  if (issue.status === STATUS.inProgress && issue.claimedBy.length === 0) {
    return { ok: false, reason: `#${issueNumber} is ${STATUS.inProgress} with no assignee; assign yourself on GitHub to take it over` }
  }
  const clash = planClash(verb, issueNumber, ctx.sessions)
  if (clash) return { ok: false, reason: `${clash.name} is running on #${issueNumber}'s plan; stop it or let it finish first` }
  // An open work PR can be resumed or reworked from its review feedback alone.
  if (verb === 'work' && !issue.hasPlan && issue.workPr?.state !== 'OPEN') {
    return { ok: false, reason: `no plan for #${issueNumber} on this machine; plan it here first` }
  }
  return { ok: true }
}

// Ready only moves a Backlog issue forward, so a stale page cannot knock a later one around.
export function checkReady(issue: PipelineIssue | undefined, n: number): Check {
  return issue?.stage === 'backlog' ? { ok: true } : { ok: false, reason: `#${n} is not in Backlog` }
}

export async function tmuxSessions(): Promise<string[]> {
  // Exits non-zero with "no server running" when there are no sessions at all.
  const { code, stdout } = await run(['tmux', 'list-sessions', '-F', '#{session_name}'])
  return code === 0 ? stdout.split('\n').filter(Boolean) : []
}

export async function claim(issue: PipelineIssue, login: string) {
  if (!issue.claimedBy.includes(login)) await gh(['issue', 'edit', String(issue.number), '--add-assignee', login])
}

// `args` is the scout focus, passed through to /devboard:scout code.
export async function launch(verb: Verb, issue: number | null, args = '') {
  const rest = verb === 'scout' ? (args ? [args] : []) : [String(issue)]
  const { code, stdout, stderr } = await run([LAUNCHER, verb, ...rest], undefined, launcherEnv())
  if (code !== 0) throw new Error(stderr.trim() || stdout.trim() || `devboard-launch.sh exit ${code}`)
}

export async function stop(verb: Verb, issue: number | null) {
  await runOk([LAUNCHER, 'stop', verb, ...(issue === null ? [] : [String(issue)])], launcherEnv())
}

// What the launcher reads from devboard.json and the board's profile, passed in its environment. The Claude
// args start with the bundled plugin, so every session the board starts has the skills and hooks, then the
// plan folder, so sessions can edit plans outside the checkout.
export function launcherEnv(profile: Profile | null = activeProfile(), plugin: string[] = pluginArgs(), plans: string = ensurePlansDir(repoRoot())): Record<string, string> {
  const c = config()
  return {
    DEVBOARD_ROOT: repoRoot(),
    DEVBOARD_PREFIX: c.sessionPrefix,
    DEVBOARD_ENV_FILE: profile?.envFile ?? '',
    DEVBOARD_CLAUDE_ARGS: JSON.stringify([...plugin, '--add-dir', plans, ...c.claudeArgs, ...(profile?.claudeArgs ?? [])]),
    // The sessions' hooks post here, so they reach this board and not another repo's.
    DEVBOARD_PORT: String(dashboardPort(c)),
  }
}

// The served checkout, if it is a /serve worktree devboard may remove; never anything else.
export function serveWorktree(root: string | null): string | null {
  const prefix = config().stations.servers?.serveWorktreePrefix
  if (!prefix) return null
  return root?.startsWith(join(repoRoot(), prefix)) && !root.includes('..') ? root : null
}

// Stop serving: end every <prefix>-serve-* session, take the dev servers down, and remove the
// serve worktree they ran from. A serve session and its stack live and die together.
export async function stopServing(root: string | null) {
  const servers = config().stations.servers
  if (!servers) throw new Error('no dev-servers station in devboard.json')
  const serveSession = new RegExp(`^${config().sessionPrefix}-serve-\\d+$`)
  for (const name of (await tmuxSessions()).filter((n) => serveSession.test(n))) {
    await run(['tmux', 'kill-session', '-t', `=${name}`])
  }
  await runOk(['sh', '-c', servers.down])
  const worktree = serveWorktree(root)
  // Twice --force: Claude Code locks the worktrees it creates.
  if (worktree) await runOk(['git', 'worktree', 'remove', '--force', '--force', worktree])
}

export async function release(issue: number, login: string) {
  await gh(['issue', 'edit', String(issue), '--remove-assignee', login])
  await setStatus(issue, STATUS.todo)
}

export async function markReady(issue: number) {
  await setStatus(issue, STATUS.todo)
}
