// `devboard rc`: an interactive session of the profile's default runner, as one of your profiles, with this
// repo's devboard brought up first. Replaces the per-repo claude-remote.sh. See docs/cli.md#rc.
import { readFileSync } from 'node:fs'
import { hostsFor, type CodeHost } from './hosts'
import { CONFIG_FILE, configSource, findRepoRoot, repoRoot, userConfigFile, type Config } from './config'
import { run } from './exec'
import { openFlag } from './open'
import { pluginDir } from './plugin'
import { defaultRunnerOf, profilesFile, type Profile } from './profiles'
import { runnerFor, type Runner } from './runners'
import { dashboardPort, loadSettings, remoteBase } from './settings'
import { error, headline, paintFor, urlLines, warn, type Paint } from './style'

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

// What a session is launched with: a profile's env file (absolute), and the args pinned for its runner.
type Launch = Pick<Profile, 'envFile' | 'secrets'> & { pinned: string[] }

type ReadEnv = (path: string) => string
const readFile: ReadEnv = (p) => readFileSync(p, 'utf8')

// The runner's command line, and any env it needs on top of ours. `plugin` is the bundled plugin's folder, `root` the
// set-up repo's checkout (null outside one). The passed args come last so a one-off --model/--effort wins over the pinned args.
function launchCommand(runner: Runner, l: Launch, args: string[], has: (cmd: string) => boolean, readEnv: ReadEnv, plugin: string | null, root: string | null) {
  let cmd = runner.interactive({ args: [...l.pinned, ...args], plugin, root })
  // --no-masking keeps stdin a TTY, otherwise Claude Code falls into --print mode.
  if (l.secrets === 'op') cmd = ['op', 'run', `--env-file=${l.envFile}`, '--no-masking', '--', ...cmd]
  // -i blocks idle sleep, -s system sleep on AC; neither survives a closed lid without an external display.
  if (has('caffeinate')) cmd = ['caffeinate', '-is', ...cmd]
  const env: Record<string, string> = l.envFile && l.secrets === 'none' ? parseEnvFile(readEnv(l.envFile)) : {}
  return { cmd, env }
}

// A set-up repo's session, with the profile's default runner: the repo's runnerArgs for its type then the runner's own,
// DEVBOARD_PORT so the session's hooks reach its board, and DEVBOARD_PROFILE so a devboard started from it runs as the same profile.
export function rcCommand(c: Config, port: number, p: Profile, args: string[], has: (cmd: string) => boolean, readEnv: ReadEnv = readFile, plugin: string | null = pluginDir(), root: string | null = null) {
  const r = defaultRunnerOf(p)
  const { cmd, env } = launchCommand(runnerFor(r.type), { ...p, pinned: [...(c.runnerArgs[r.type] ?? []), ...r.args] }, args, has, readEnv, plugin, root)
  const withBoard: Record<string, string> = { DEVBOARD_PORT: String(port), DEVBOARD_PROFILE: p.name, ...env }
  return { cmd, env: withBoard }
}

// A profile's session where there is no devboard.json: no board, so no DEVBOARD_PORT either.
export function profileCommand(p: Profile, args: string[], has: (cmd: string) => boolean, readEnv: ReadEnv = readFile, plugin: string | null = pluginDir()) {
  const r = defaultRunnerOf(p)
  return launchCommand(runnerFor(r.type), { ...p, pinned: r.args }, args, has, readEnv, plugin, null)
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

// The board on a port and the checkout it serves; replaced by the shared server's /_devboard/info.
export interface RegisteredBoard {
  name: string
  port: number
  pid: number
  root?: string
}
export type Owner = (port: number) => RegisteredBoard | null
const owner: Owner = () => null

// Who holds the board port: nobody, this checkout's board, or something else, with what to do about it.
export type PortHolder = { state: 'free' } | { state: 'ours' } | { state: 'taken'; why: string }

// Every repo's board shares the one port, so a board on it may be another checkout's, whose hooks would get this repo's sessions.
export async function portHolder(port: number, root: string, isServing: (port: number) => Promise<boolean> = serving, ownerOf: Owner = owner): Promise<PortHolder> {
  if (!(await isServing(port))) return { state: 'free' }
  const entry = ownerOf(port)
  if (entry?.root === root) return { state: 'ours' }
  const fix = 'or set "port" in ~/.devboard/settings.json'
  if (entry?.root) return { state: 'taken', why: `port ${port} is in use by the board for ${entry.root} (devboard stop there, ${fix})` }
  return { state: 'taken', why: `port ${port} is in use, and not by a board for this checkout (stop what is on it, ${fix})` }
}

// What stop touches outside the process, stubbed in tests.
export interface StopDeps {
  port: () => number
  root: () => string
  owner: Owner
  // Kill the tmux session; false when there was none (or no tmux).
  kill: (session: string) => Promise<boolean>
  serving: (port: number) => Promise<boolean>
  sleep: (ms: number) => Promise<void>
}

const realStopDeps: StopDeps = {
  port: () => dashboardPort(),
  root: repoRoot,
  owner,
  kill: async (session) => {
    try {
      // = makes tmux match the name exactly.
      return (await run(['tmux', 'kill-session', '-t', `=${session}`], process.cwd())).code === 0
    } catch {
      return false
    }
  },
  serving,
  sleep: (ms) => Bun.sleep(ms),
}

// `devboard stop`: kill the board's tmux session, never whatever else holds the port. See docs/cli.md#stop.
export async function stopBoard(c: Config, deps: StopDeps = realStopDeps): Promise<{ line: string; code: number }> {
  const session = boardSession(c)
  const port = deps.port()
  const other = deps.owner(port)
  // Its tmux session may share this repo's name, so leave it alone.
  if (other?.root && other.root !== deps.root() && (await deps.serving(port))) {
    return { line: `No devboard is running for this repo; port ${port} is serving the board for ${other.root} (devboard stop there)`, code: 0 }
  }
  if (!(await deps.kill(session))) {
    if (!(await deps.serving(port))) return { line: `No devboard is running for this repo (no tmux session ${session}, nothing on port ${port})`, code: 0 }
    return { line: `devboard is serving on port ${port}, but not in tmux session ${session}, so rc or devboard start did not start it; stop it with Ctrl-C where devboard start --foreground runs`, code: 1 }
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
  const passed = ['PATH', 'GITHUB_USERNAME', 'TMPDIR', 'HOME', 'DEVBOARD_HOME'].flatMap((k) => (env[k] ? ['-e', `${k}=${env[k]}`] : []))
  // The board runs as the session's profile, so both act as the same account.
  return [...passed, '-e', `DEVBOARD_PROFILE=${profile.name}`, '-e', `DEVBOARD_OPEN=${openFlag(env)}`]
}

// What launching the board touches outside the process, stubbed in tests.
export interface LaunchDeps {
  serving: (port: number) => Promise<boolean>
  owner: Owner
  tmux: (args: string[]) => Promise<{ code: number; stderr: string }>
  hasSession: (name: string) => Promise<boolean>
  sleep: (ms: number) => Promise<void>
}

const realLaunchDeps: LaunchDeps = {
  serving,
  owner,
  tmux: async (args) => {
    try {
      return await run(['tmux', ...args], process.cwd())
    } catch {
      return { code: 127, stderr: 'tmux not found' }
    }
  },
  // = makes tmux match the name exactly.
  hasSession: async (name) => (await realLaunchDeps.tmux(['has-session', '-t', `=${name}`])).code === 0,
  sleep: (ms) => Bun.sleep(ms),
}

export type LaunchResult = { state: 'started' | 'already' } | { state: 'taken' | 'failed'; why: string }

// Start the board in its tmux session and wait for it to serve; env is asked for only when the port is free.
// Shared by rc and devboard start, see docs/cli.md#start.
export async function launchBoard(c: Config, root: string, port: number, profile: Profile, env: () => Promise<Record<string, string | undefined>>, deps: LaunchDeps = realLaunchDeps): Promise<LaunchResult> {
  const holder = await portHolder(port, root, deps.serving, deps.owner)
  if (holder.state === 'taken') return holder
  if (holder.state === 'ours') return { state: 'already' }
  const session = boardSession(c)
  const start = `${process.execPath} ${CLI} start --foreground`
  const r = await deps.tmux(['new-session', '-d', '-s', session, '-c', root, ...boardEnv(profile, await env()), start])
  if (r.code !== 0) return { state: 'failed', why: `could not start devboard in tmux: ${r.stderr.trim()}` }
  console.log(paintFor(process.stdout).dim(`Starting devboard in tmux session ${session}${profile.secrets === 'op' ? ' (approve the 1Password prompt if one appears)' : ''}...`))
  for (let i = 0; ; i++) {
    if (await deps.serving(port)) return { state: 'started' }
    // A board that crashed takes its session with it, so don't sit out the wait.
    if (!(await deps.hasSession(session))) return { state: 'failed', why: 'the board exited before serving; run devboard start --foreground to see why' }
    if (i >= BOARD_WAIT_S) return { state: 'failed', why: `devboard did not come up on port ${port} within ${BOARD_WAIT_S}s; see tmux attach -t ${session}` }
    await deps.sleep(1000)
  }
}

export async function printUrls(port: number, p: Paint = paintFor(process.stdout)) {
  for (const line of urlLines(port, await remoteBase(loadSettings()), p)) console.log(line)
}

async function runSession(cmd: string[], env: Record<string, string>, cwd: string): Promise<number> {
  const proc = Bun.spawn(cmd, { cwd, env: { ...process.env, ...env }, stdio: ['inherit', 'inherit', 'inherit'] })
  // Ctrl-C reaches the harness through the terminal's process group, so this process only waits for it.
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

// Never blocks the launch: a check that cannot run prints nothing.
async function reportAccess(p: Profile, root: string, code: CodeHost, runner: Runner) {
  const lines = await code.launchAccess(root, () => profileToken(p))
  for (const line of lines) console.log(line)
  if (!lines.length) return
  // The harness takes over the terminal, so hold the message on screen; Ctrl-C here cancels the launch.
  if (process.stdin.isTTY) prompt(`Press Enter to start ${runner.label}, or Ctrl-C to cancel.`)
  console.log()
}

export async function rc(c: Config, root: string, p: Profile, argv: string[]): Promise<number> {
  const noBoard = argv.includes('--no-devb')
  const args = argv.filter((a) => a !== '--no-devb')
  const runner = runnerFor(defaultRunnerOf(p).type)
  const out = paintFor(process.stdout)
  const err = paintFor(process.stderr)
  console.log(headline([runner.label, `profile "${p.name}"`, root], out))
  console.log()
  await reportAccess(p, root, hostsFor(c, root).code, runner)
  const port = dashboardPort()
  if (!noBoard) {
    const r = await launchBoard(c, root, port, p, async () => process.env)
    if (r.state === 'taken') {
      console.error(error(r.why, err))
      return 1
    }
    // rc goes on to the session either way.
    if (r.state === 'failed') console.error(warn(`warning: ${r.why}`, err))
    else {
      if (r.state === 'already') console.log(out.dim(`devboard is already serving on port ${port}`))
      await printUrls(port, out)
      console.log()
    }
  }
  const plugin = pluginDir()
  runner.prepare({ plugin, root })
  const { cmd, env } = rcCommand(c, port, p, args, (x) => Bun.which(x) !== null, readFile, plugin, root)
  return runSession(cmd, env, root)
}

// A session from a user profile, with no board: at the repo root, or where you are outside a checkout.
export async function rcProfile(p: Profile, argv: string[], cwd: string = process.cwd()): Promise<number> {
  let root = cwd
  try {
    root = findRepoRoot(cwd)
  } catch {}
  const runner = runnerFor(defaultRunnerOf(p).type)
  console.log(headline([runner.label, `profile "${p.name}"`, 'no devboard', root], paintFor(process.stdout)))
  console.log()
  // No config to declare a code host outside a set-up repo, so GitHub's check, as before.
  await reportAccess(p, root, hostsFor({ issues: { kind: 'github', project: '' }, code: { kind: 'github' } }, root).code, runner)
  // No set-up repo, so nothing to prepare in it: agy runs without the plugin here.
  runner.prepare({ plugin: pluginDir(), root: null })
  const { cmd, env } = profileCommand(p, argv.filter((a) => a !== '--no-devb'), (x) => Bun.which(x) !== null)
  return runSession(cmd, env, root)
}

// The session that sets a repo up, with the bundled plugin loaded so /devboard:setup exists. Always Claude Code: it runs as you, with no profile.
export const setupCommand = (plugin: string | null = pluginDir()) => ['claude', ...runnerFor('claude').pluginArgs(plugin), '/devboard:setup']

// What to tell someone running rc in a checkout that isn't set up, and whether rc can launch /devboard:setup for them.
export function setupAdvice(cwd: string, root: string | null, plugin: string | null = pluginDir(), userFile: (root: string) => string = userConfigFile): { lines: string[]; canRun: boolean } {
  if (!root) {
    return {
      lines: [
        `${cwd} is not a git checkout, so devboard has nothing to serve.`,
        'The devboard workflow needs a GitHub repo: git init, push it to GitHub, then run devboard rc again to set it up.',
      ],
      canRun: false,
    }
  }
  const lines = [`${root} is not set up for the devboard workflow (no ${CONFIG_FILE} in it or at ${userFile(root)}).`, '', 'To set it up:', `  ${setupCommand(plugin).join(' ')}`, '  devboard doctor', '  devboard rc']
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
  console.log(`Sessions take their GitHub token from a profile: add one to ${profilesFile()} (docs/configuration.md#profiles). With one, devboard rc also starts a session here before the repo is set up.`)
  if (!canRun || !process.stdin.isTTY) return 1
  console.log()
  if (!yes(prompt('Start Claude Code with /devboard:setup now?', 'y'))) return 1
  // As you, not a profile: setup changes repo and board settings a profile's token often can't.
  const proc = Bun.spawn(setupCommand(), { cwd: root!, stdio: ['inherit', 'inherit', 'inherit'] })
  process.on('SIGINT', () => {})
  return proc.exited
}

// Whether rc can serve this checkout, or must offer setup first. Only a missing config, committed or per-user, counts; a broken one is an error.
export function isSetUp(cwd: string = process.cwd()): boolean {
  try {
    return configSource(findRepoRoot(cwd)) !== null
  } catch {
    return false
  }
}
