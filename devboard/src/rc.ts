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

// The board server runs in its own tmux session, outside every repo's <prefix>-*, so no board adopts it as a ticket session.
// A server on a port other than the settings' one (DEVBOARD_PORT) gets its own name, so the two can run side by side.
export const boardSession = (port: number, defaultPort: number = loadSettings().port) => (port === defaultPort ? 'devboard' : `devboard-${port}`)

// The per-checkout session a devboard before the shared server ran in.
export const legacySession = (c: Pick<Config, 'sessionPrefix'>) => `devboard-${c.sessionPrefix}`

export async function serving(port: number): Promise<boolean> {
  try {
    await fetch(`http://localhost:${port}`, { signal: AbortSignal.timeout(1000) })
    return true
  } catch {
    return false
  }
}

// What answers on the board port: nothing, a devboard server (with its profile), or something else, such as a devboard from before the shared server.
export type ServerOn = { state: 'none' } | { state: 'server'; profile: string | null; preview: boolean } | { state: 'foreign' }

export async function serverOn(port: number): Promise<ServerOn> {
  let r: Response
  try {
    r = await fetch(`http://127.0.0.1:${port}/_devboard/info`, { signal: AbortSignal.timeout(2000) })
  } catch {
    return (await serving(port)) ? { state: 'foreign' } : { state: 'none' }
  }
  try {
    const info = (await r.json()) as { profile?: unknown; preview?: unknown; port?: unknown }
    if (!r.ok || typeof info.port !== 'number') return { state: 'foreign' }
    return { state: 'server', profile: typeof info.profile === 'string' ? info.profile : null, preview: info.preview === true }
  } catch {
    return { state: 'foreign' }
  }
}

// A row of the server's /_devboard/repos.
export interface ServerRepo {
  key: string
  root: string
  state: 'up' | 'failed' | 'gone'
  error?: string
}

export async function serverRepos(port: number): Promise<ServerRepo[] | null> {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/_devboard/repos`, { signal: AbortSignal.timeout(2000) })
    return r.ok ? ((await r.json()) as ServerRepo[]) : null
  } catch {
    return null
  }
}

export async function joinServer(port: number, root: string): Promise<{ ok: true; key: string; already: boolean } | { ok: false; error: string }> {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/_devboard/join`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ root }), signal: AbortSignal.timeout(30_000) })
    const body = (await r.json()) as { key?: string; already?: boolean; error?: string }
    return r.ok && body.key ? { ok: true, key: body.key, already: body.already === true } : { ok: false, error: body.error ?? `join answered ${r.status}` }
  } catch (e) {
    return { ok: false, error: `could not reach the board on port ${port}: ${e instanceof Error ? e.message : e}` }
  }
}

const OLDER = (port: number) => `port ${port} is in use, but not by a devboard server: if it is a devboard older than 0.51, run devboard stop once; otherwise stop what is on it, or set "port" in ~/.devboard/settings.json`

// Why a running server won't take this repo, or null when it will.
export function serverRefusal(s: ServerOn, port: number, profile: string): string | null {
  if (s.state === 'foreign') return OLDER(port)
  if (s.state !== 'server') return null
  if (s.preview) return `port ${port} is serving a devboard preview; stop it, or set "port" in ~/.devboard/settings.json`
  if (s.profile !== profile) {
    const separate = 'run a separate board with DEVBOARD_PORT=<another port>'
    if (!s.profile) return `the board on port ${port} runs with no profile; run devboard stop and start it again, or ${separate}`
    // The variable works for both start and rc; only rc takes --profile.
    return `the board on port ${port} runs as profile ${s.profile}; start this repo with DEVBOARD_PROFILE=${s.profile} (or devboard rc --profile ${s.profile}), or ${separate}`
  }
  return null
}

// What stop touches outside the process, stubbed in tests.
export interface StopDeps {
  port: () => number
  server: (port: number) => Promise<ServerOn>
  // Kill the tmux session; false when there was none (or no tmux).
  kill: (session: string) => Promise<boolean>
  serving: (port: number) => Promise<boolean>
  sleep: (ms: number) => Promise<void>
  session: (port: number) => string
}

const realStopDeps: StopDeps = {
  port: () => dashboardPort(),
  server: serverOn,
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
  session: (port) => boardSession(port),
}

// `devboard stop`: kill the board server's tmux session, never whatever else holds the port. Sessions and dev servers keep running.
// With a devboard from before the shared server on the port, it also tries this checkout's old session. See docs/cli.md#stop.
export async function stopBoard(c: Pick<Config, 'sessionPrefix'> | null, deps: StopDeps = realStopDeps): Promise<{ line: string; code: number }> {
  const port = deps.port()
  let session = deps.session(port)
  const s = await deps.server(port)
  let killed = await deps.kill(session)
  if (!killed && s.state === 'foreign' && c) {
    session = legacySession(c)
    killed = await deps.kill(session)
  }
  if (!killed) {
    if (!(await deps.serving(port))) return { line: `No devboard is running (no tmux session ${session}, nothing on port ${port})`, code: 0 }
    if (s.state === 'foreign') return { line: OLDER(port), code: 1 }
    return { line: `devboard is serving on port ${port}, but not in tmux session ${session}, so rc or devboard start did not start it; stop it with Ctrl-C where devboard start --foreground runs`, code: 1 }
  }
  for (let waited = 0; ; waited += STOP_POLL_MS) {
    if (!(await deps.serving(port))) return { line: `Stopped devboard on port ${port} (tmux session ${session}); sessions and dev servers keep running`, code: 0 }
    if (waited >= STOP_WAIT_MS) break
    await deps.sleep(STOP_POLL_MS)
  }
  return { line: `warning: killed tmux session ${session}, but something is still serving on port ${port}`, code: 1 }
}

// tmux runs the command in its server's environment, so pass what devboard start needs as -e flags.
export function boardEnv(profile: Profile, env: Record<string, string | undefined>, root: string): string[] {
  const passed = ['PATH', 'GITHUB_USERNAME', 'TMPDIR', 'HOME', 'DEVBOARD_HOME', 'DEVBOARD_PORT'].flatMap((k) => (env[k] ? ['-e', `${k}=${env[k]}`] : []))
  // The board runs as the session's profile, so both act as the same account; it joins the checkout it was started from.
  return [...passed, '-e', `DEVBOARD_PROFILE=${profile.name}`, '-e', `DEVBOARD_OPEN=${openFlag(env)}`, '-e', `DEVBOARD_JOIN=${root}`]
}

// What launching the board touches outside the process, stubbed in tests.
export interface LaunchDeps {
  server: (port: number) => Promise<ServerOn>
  join: (port: number, root: string) => ReturnType<typeof joinServer>
  tmux: (args: string[]) => Promise<{ code: number; stderr: string }>
  hasSession: (name: string) => Promise<boolean>
  sleep: (ms: number) => Promise<void>
  session: (port: number) => string
}

const realLaunchDeps: LaunchDeps = {
  server: serverOn,
  join: joinServer,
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
  session: (port) => boardSession(port),
}

// started: a new server with this repo; joined: added to the running one; already: on it before.
export type LaunchResult = { state: 'started' | 'joined' | 'already'; key: string } | { state: 'taken' | 'failed'; why: string }

// Start the board server with this repo, or join this repo to the one running; env is asked for only when starting it.
// Shared by rc and devboard start, see docs/cli.md#start.
export async function launchBoard(root: string, port: number, profile: Profile, env: () => Promise<Record<string, string | undefined>>, deps: LaunchDeps = realLaunchDeps): Promise<LaunchResult> {
  const s = await deps.server(port)
  const refused = serverRefusal(s, port, profile.name)
  if (refused) return { state: 'taken', why: refused }
  if (s.state === 'server') {
    const r = await deps.join(port, root)
    if (!r.ok) return { state: 'failed', why: r.error }
    return { state: r.already ? 'already' : 'joined', key: r.key }
  }
  const session = deps.session(port)
  const start = `${process.execPath} ${CLI} start --foreground`
  const r = await deps.tmux(['new-session', '-d', '-s', session, '-c', root, ...boardEnv(profile, await env(), root), start])
  if (r.code !== 0) return { state: 'failed', why: `could not start devboard in tmux: ${r.stderr.trim()}` }
  console.log(paintFor(process.stdout).dim(`Starting devboard in tmux session ${session}${profile.secrets === 'op' ? ' (approve the 1Password prompt if one appears)' : ''}...`))
  for (let i = 0; ; i++) {
    // It joined DEVBOARD_JOIN before answering; joining again gives this repo's key, or why it was refused.
    if ((await deps.server(port)).state === 'server') {
      const joined = await deps.join(port, root)
      return joined.ok ? { state: 'started', key: joined.key } : { state: 'failed', why: joined.error }
    }
    // A board that crashed takes its session with it, so don't sit out the wait.
    if (!(await deps.hasSession(session))) return { state: 'failed', why: 'the board exited before serving; run devboard start --foreground to see why' }
    if (i >= BOARD_WAIT_S) return { state: 'failed', why: `devboard did not come up on port ${port} within ${BOARD_WAIT_S}s; see tmux attach -t ${session}` }
    await deps.sleep(1000)
  }
}

// The board's URLs for one repo, /<key>/.
export async function printUrls(port: number, key: string, p: Paint = paintFor(process.stdout)) {
  for (const line of urlLines(port, await remoteBase(loadSettings()), p, `/${key}/`)) console.log(line)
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
    const r = await launchBoard(root, port, p, async () => process.env)
    if (r.state === 'taken') {
      console.error(error(r.why, err))
      return 1
    }
    // rc goes on to the session either way.
    if ('why' in r) console.error(warn(`warning: ${r.why}`, err))
    else {
      if (r.state === 'joined') console.log(out.dim(`joined the board on port ${port}`))
      if (r.state === 'already') console.log(out.dim(`devboard is already serving this repo on port ${port}`))
      await printUrls(port, r.key, out)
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
