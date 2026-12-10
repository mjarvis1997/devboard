// `devboard rc`: a Claude Code session as one of your profiles, steerable from the Claude app, with this
// repo's devboard brought up first. Replaces the per-repo claude-remote.sh. See docs/devboard.md#rc.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { accessLines, checkAccess, githubApi, githubRepo } from './access'
import { CONFIG_FILE, dashboardPort, findRepoRoot, type Config } from './config'
import { run } from './exec'
import { openFlag } from './open'
import { ensurePlansDir } from './plans'
import { pluginArgs } from './plugin'
import { profilesFile, type Profile } from './profiles'
import { tailnetHost } from './tailnet'

const CLI = new URL('./cli.ts', import.meta.url).pathname
// Long enough for op's Touch ID prompt in the board's own `op run`.
const BOARD_WAIT_S = 120
// How long stop waits for the port to go quiet after killing the board's tmux session.
const STOP_WAIT_MS = 5000
const STOP_POLL_MS = 250

// KEY=value lines, as `op run --env-file` and Bun read them: # comments, optional quotes.
export function parseEnvFile(text: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line)
    if (!m) continue
    env[m[1]] = m[2].trim().replace(/^(['"])(.*)\1$/, '$2')
  }
  return env
}

// What a session is launched with: a profile's env file (absolute) and the Claude args.
type Launch = Pick<Profile, 'envFile' | 'secrets' | 'claudeArgs'>

type ReadEnv = (path: string) => string
const readFile: ReadEnv = (p) => readFileSync(p, 'utf8')

// The claude command line, and any env it needs on top of ours. `plugin` loads the bundled plugin, and `plans`
// lets the session edit the plan folder. The passed args come last so a one-off --model/--effort wins over the claudeArgs pin.
function launchCommand(l: Launch, args: string[], has: (cmd: string) => boolean, readEnv: ReadEnv, plugin: string[], plans: string | null) {
  const addDir = plans ? ['--add-dir', plans] : []
  let cmd = ['claude', '--permission-mode', 'auto', '--remote-control', ...plugin, ...addDir, ...l.claudeArgs, ...args]
  // --no-masking keeps stdin a TTY, otherwise Claude Code falls into --print mode.
  if (l.secrets === 'op') cmd = ['op', 'run', `--env-file=${l.envFile}`, '--no-masking', '--', ...cmd]
  // -i blocks idle sleep, -s system sleep on AC; neither survives a closed lid without an external display.
  if (has('caffeinate')) cmd = ['caffeinate', '-is', ...cmd]
  const env: Record<string, string> = l.envFile && l.secrets === 'none' ? parseEnvFile(readEnv(l.envFile)) : {}
  return { cmd, env }
}

// A set-up repo's session: the repo's Claude args then the profile's, DEVBOARD_PORT so the session's hooks
// reach its board, and DEVBOARD_PROFILE so a devboard started from the session runs as the same profile.
export function rcCommand(c: Config, p: Profile, args: string[], has: (cmd: string) => boolean, readEnv: ReadEnv = readFile, plugin: string[] = pluginArgs(), plans: string | null = null) {
  const { cmd, env } = launchCommand({ ...p, claudeArgs: [...c.claudeArgs, ...p.claudeArgs] }, args, has, readEnv, plugin, plans)
  const withBoard: Record<string, string> = { DEVBOARD_PORT: String(dashboardPort(c)), DEVBOARD_PROFILE: p.name, ...env }
  return { cmd, env: withBoard }
}

// A profile's session where there is no devboard.json: no board, so no DEVBOARD_PORT either.
export function profileCommand(p: Profile, args: string[], has: (cmd: string) => boolean, readEnv: ReadEnv = readFile, plugin: string[] = pluginArgs(), plans: string | null = null) {
  return launchCommand(p, args, has, readEnv, plugin, plans)
}

// The board runs in its own tmux session, outside <prefix>-*, so the board doesn't adopt it as a ticket session.
export const boardSession = (c: Config) => `devboard-${c.sessionPrefix}`

export async function serving(port: number): Promise<boolean> {
  try {
    await fetch(`http://localhost:${port}`, { signal: AbortSignal.timeout(1000) })
    return true
  } catch {
    return false
  }
}

// What stop touches outside the process, stubbed in tests.
export interface StopDeps {
  // Kill the tmux session; false when there was none (or no tmux).
  kill: (session: string) => Promise<boolean>
  serving: (port: number) => Promise<boolean>
  sleep: (ms: number) => Promise<void>
}

const realStopDeps: StopDeps = {
  kill: async (session) => {
    try {
      // = makes tmux match the name exactly.
      return (await run(['tmux', 'kill-session', '-t', `=${session}`])).code === 0
    } catch {
      return false
    }
  },
  serving,
  sleep: (ms) => Bun.sleep(ms),
}

// `devboard stop`: kill the board's tmux session, never whatever else holds the port. See docs/devboard.md#stop.
export async function stopBoard(c: Config, deps: StopDeps = realStopDeps): Promise<{ line: string; code: number }> {
  const session = boardSession(c)
  const port = dashboardPort(c)
  if (!(await deps.kill(session))) {
    if (!(await deps.serving(port))) return { line: `No devboard is running for this repo (no tmux session ${session}, nothing on port ${port})`, code: 0 }
    return { line: `devboard is serving on port ${port}, but not in tmux session ${session}, so rc did not start it; stop it with Ctrl-C where devboard start runs`, code: 1 }
  }
  for (let waited = 0; ; waited += STOP_POLL_MS) {
    if (!(await deps.serving(port))) return { line: `Stopped devboard on port ${port} (tmux session ${session})`, code: 0 }
    if (waited >= STOP_WAIT_MS) break
    await deps.sleep(STOP_POLL_MS)
  }
  return { line: `warning: killed tmux session ${session}, but something is still serving on port ${port}`, code: 1 }
}

// tmux runs the command in its server's environment, so pass what devboard start needs as -e flags.
export function boardEnv(profile: Profile, env: Record<string, string | undefined>): string[] {
  const passed = ['PATH', 'GITHUB_USERNAME', 'TMPDIR', 'HOME', 'XDG_CONFIG_HOME'].flatMap((k) => (env[k] ? ['-e', `${k}=${env[k]}`] : []))
  // The board runs as the session's profile, so both act as the same account.
  return [...passed, '-e', `DEVBOARD_PROFILE=${profile.name}`, '-e', `DEVBOARD_OPEN=${openFlag(env)}`]
}

async function ensureBoard(c: Config, root: string, port: number, profile: Profile) {
  if (await serving(port)) {
    console.log(`devboard is already serving on port ${port}`)
  } else {
    const env = boardEnv(profile, process.env)
    const start = `${process.execPath} ${CLI} start`
    const r = Bun.spawnSync(['tmux', 'new-session', '-d', '-s', boardSession(c), '-c', root, ...env, start], { stderr: 'pipe' })
    if (r.exitCode !== 0) {
      console.error(`warning: could not start devboard in tmux: ${r.stderr.toString().trim()}`)
      return
    }
    console.log(`Starting devboard in tmux session ${boardSession(c)}${profile.secrets === 'op' ? ' (approve the 1Password prompt if one appears)' : ''}...`)
    for (let i = 0; i < BOARD_WAIT_S && !(await serving(port)); i++) await Bun.sleep(1000)
    if (!(await serving(port))) {
      console.error(`warning: devboard did not come up on port ${port} within ${BOARD_WAIT_S}s; see tmux attach -t ${boardSession(c)}`)
      return
    }
  }
  const host = await tailnetHost()
  console.log(`local:   http://localhost:${port}`)
  if (host) console.log(`tailnet: http://${host}:${port}`)
  console.log()
}

async function runClaude(cmd: string[], env: Record<string, string>, cwd: string): Promise<number> {
  const proc = Bun.spawn(cmd, { cwd, env: { ...process.env, ...env }, stdio: ['inherit', 'inherit', 'inherit'] })
  // Ctrl-C reaches claude through the terminal's process group, so this process only waits for it.
  process.on('SIGINT', () => {})
  process.on('SIGTERM', () => proc.kill('SIGTERM'))
  return proc.exited
}


// The profile's GH_TOKEN, read from 1Password when it is a reference; null when there is none to check with.
function profileToken(p: Profile): string | null {
  if (!p.envFile) return null
  const value = parseEnvFile(readFile(p.envFile)).GH_TOKEN
  if (!value || p.secrets !== 'op' || !value.startsWith('op://')) return value || null
  const r = Bun.spawnSync(['op', 'read', value], { stderr: 'ignore' })
  return r.exitCode === 0 ? r.stdout.toString().trim() || null : null
}

// Never blocks the launch: a check that cannot run (no GitHub remote, no token, offline) prints nothing.
async function reportAccess(p: Profile, root: string) {
  try {
    const remote = Bun.spawnSync(['git', 'remote', 'get-url', 'origin'], { cwd: root, stderr: 'ignore' })
    const repo = remote.exitCode === 0 ? githubRepo(remote.stdout.toString()) : null
    const token = repo && profileToken(p)
    if (!repo || !token) return
    const lines = accessLines(repo, await checkAccess(repo, githubApi(token)), token.startsWith('github_pat_'))
    for (const line of lines) console.log(line)
    if (!lines.length) return
    // Claude Code takes over the terminal, so hold the message on screen; Ctrl-C here cancels the launch.
    if (process.stdin.isTTY) prompt('Press Enter to start Claude Code, or Ctrl-C to cancel.')
    console.log()
  } catch {}
}

export async function rc(c: Config, root: string, p: Profile, argv: string[]): Promise<number> {
  const noBoard = argv.includes('--no-devb')
  const args = argv.filter((a) => a !== '--no-devb')
  console.log(`Claude Code with profile "${p.name}" in ${root}`)
  console.log()
  await reportAccess(p, root)
  if (!noBoard) await ensureBoard(c, root, dashboardPort(c), p)
  const { cmd, env } = rcCommand(c, p, args, (x) => Bun.which(x) !== null, undefined, undefined, ensurePlansDir(root))
  return runClaude(cmd, env, root)
}

// A session from a user profile, with no board: at the repo root, or where you are outside a checkout.
export async function rcProfile(p: Profile, argv: string[], cwd: string = process.cwd()): Promise<number> {
  let root = cwd
  let plans: string | null = null
  try {
    root = findRepoRoot(cwd)
    plans = ensurePlansDir(root)
  } catch {}
  console.log(`Claude Code with profile "${p.name}", no devboard, in ${root}`)
  console.log()
  await reportAccess(p, root)
  const { cmd, env } = profileCommand(p, argv.filter((a) => a !== '--no-devb'), (x) => Bun.which(x) !== null, undefined, undefined, plans)
  return runClaude(cmd, env, root)
}

// The session that sets a repo up, with the bundled plugin loaded so /devboard:setup exists.
export const setupCommand = (plugin: string[] = pluginArgs()) => ['claude', ...plugin, '/devboard:setup']

// What to tell someone running rc in a checkout that isn't set up, and whether rc can launch /devboard:setup for them.
export function setupAdvice(cwd: string, root: string | null, plugin: string[] = pluginArgs()): { lines: string[]; canRun: boolean } {
  if (!root) {
    return {
      lines: [
        `${cwd} is not a git checkout, so devboard has nothing to serve.`,
        'The devboard workflow needs a GitHub repo: git init, push it to GitHub, then run devboard rc again to set it up.',
      ],
      canRun: false,
    }
  }
  const lines = [`${root} is not set up for the devboard workflow (no ${CONFIG_FILE}).`, '', 'To set it up:', `  ${setupCommand(plugin).join(' ')}`, '  devboard doctor', '  devboard rc']
  return { lines, canRun: true }
}

// A prompt's answer: Enter or y/yes is a yes; no terminal answer is a no.
function yes(answer: string | null): boolean {
  return ['', 'y', 'yes'].includes((answer ?? 'n').trim().toLowerCase())
}

// rc's path for a checkout without a devboard.json: explain the setup and, at a terminal, offer to start it.
export async function offerSetup(cwd: string = process.cwd()): Promise<number> {
  let root: string | null = null
  try {
    root = findRepoRoot(cwd)
  } catch {}
  const { lines, canRun } = setupAdvice(cwd, root)
  for (const line of lines) console.log(line)
  console.log()
  console.log(`Sessions take their GitHub token from a profile: add one to ${profilesFile()} (docs/devboard.md#profiles). With one, devboard rc also starts a session here before the repo is set up.`)
  if (!canRun || !process.stdin.isTTY) return 1
  console.log()
  if (!yes(prompt('Start Claude Code with /devboard:setup now?', 'y'))) return 1
  // As you, not a profile: setup changes repo and board settings a profile's token often can't.
  const proc = Bun.spawn(setupCommand(), { cwd: root!, stdio: ['inherit', 'inherit', 'inherit'] })
  process.on('SIGINT', () => {})
  return proc.exited
}

// Whether rc can serve this checkout, or must offer setup first. Only a missing devboard.json counts; a broken one is an error.
export function isSetUp(cwd: string = process.cwd()): boolean {
  try {
    return existsSync(join(findRepoRoot(cwd), CONFIG_FILE))
  } catch {
    return false
  }
}
