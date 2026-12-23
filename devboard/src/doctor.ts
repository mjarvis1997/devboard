// `devboard doctor`: read-only checks that this machine and repo are set up for the ticket workflow, each
// with the fix. Run by /devboard:setup at the end and by a dev on a new machine. See docs/doctor.md.
import { configKeys, DEFAULT_SERVE_PREFIX, LEGACY_SERVE_PREFIX, type Config } from './config'
import type { RegisteredBoard } from './boards'
import type { CodeHost, DoctorContext, IssueTracker } from './hosts'
import { enabledIn, OLD_PLUGIN, repoEntries } from './plugin'
import { moveCommand, type LeftBehind } from './home'
import type { Profile } from './profiles'
import { parseEnvFile } from './rc'
import { runnerFor } from './runners'
import { plain, type Paint } from './style'
import { WORKTREES_DIR } from './traces'


// Only required checks can fail; optional ones are ok or info, with a hint on how to add the thing.
export type Result = { name: string; status: 'ok' | 'fail' | 'skip' | 'info'; group: 'required' | 'optional'; detail?: string; fix?: string; hint?: string }
// A result before doctor() tags its group.
type Line = Omit<Result, 'group'>

// What doctor touches outside the process, stubbed in tests.
export interface DoctorDeps {
  root: string
  env: Record<string, string | undefined>
  has: (cmd: string) => boolean
  // Runs a command in the root; never throws.
  run: (cmd: string[]) => Promise<{ code: number; stdout: string }>
  // A file by path relative to the root, or absolute; null when missing.
  read: (path: string) => string | null
  // A file under ~/.claude, or null when missing.
  readUser: (path: string) => string | null
  // The profile sessions here run as, with its env file's text (null when it has none or it is missing).
  profile: { profile: Profile; text: string | null } | { error: string }
  listening: (port: number) => Promise<boolean>
  // The board port, and where it came from: DEVBOARD_PORT or the settings file; and the address it listens on.
  port: { port: number; from: string; host: string }
  // The running board registered on a port, or null.
  owner: (port: number) => RegisteredBoard | null
  // The per-user devboard folder, and the pre-0.16 folders still on disk.
  home: { dir: string; old: LeftBehind }
  // The bundled plugin's folder, or null when the package has none.
  pluginDir: string | null
  // The config file devboard read, its JSON as written, and whether it is the committed one; null on the GitHub defaults.
  configFile: { path: string; raw: Record<string, unknown>; committed: boolean } | null
  // The config's tracker and code host, whose own checks doctor prints.
  hosts: (c: Config) => { issues: IssueTracker; code: CodeHost }
}

const ok = (name: string, detail?: string): Line => ({ name, status: 'ok', detail })
const fail = (name: string, detail: string, fix: string): Line => ({ name, status: 'fail', detail, fix })
const skip = (name: string, detail: string): Line => ({ name, status: 'skip', detail })
const info = (name: string, detail: string, hint: string): Line => ({ name, status: 'info', detail, hint })

function json<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

function tools(d: DoctorDeps): Line[] {
  const wanted: [string, string][] = [
    ['git', 'install git'],
    ['gh', 'brew install gh'],
    ['tmux', 'brew install tmux (devboard launches sessions in tmux)'],
  ]
  if ('profile' in d.profile && d.profile.profile.secrets === 'op') wanted.push(['op', 'brew install --cask 1password-cli, then turn on 1Password → Settings → Developer → Integrate with 1Password CLI'])
  return wanted.map(([cmd, fix]) => (d.has(cmd) ? ok(`${cmd} on PATH`) : fail(`${cmd} on PATH`, 'not found', fix)))
}

// pr feedback and the heatmap page with gh's --slurp, new in 2.48.
async function ghVersion(d: DoctorDeps): Promise<Line[]> {
  if (!d.has('gh')) return []
  const { stdout } = await d.run(['gh', '--version'])
  const m = /gh version (\d+)\.(\d+)\.(\d+)/.exec(stdout)
  if (!m) return [skip('gh version', 'could not read gh --version')]
  const version = `${m[1]}.${m[2]}.${m[3]}`
  const [major, minor] = [Number(m[1]), Number(m[2])]
  if (major > 2 || (major === 2 && minor >= 48)) return [ok('gh version', version)]
  return [fail('gh version', `${version}, below 2.48`, 'upgrade gh to 2.48 or later (brew upgrade gh)')]
}

// Each runner type the profile uses runs its own checks (Claude Code: on PATH and logged in), then the claim's login.
async function machine(d: DoctorDeps): Promise<Line[]> {
  const profile = 'profile' in d.profile ? d.profile.profile : null
  const types = profile ? [...new Set(Object.values(profile.runners).map((r) => r.type))] : ['claude']
  const runners: Line[] = []
  for (const type of types) runners.push(...(await runnerFor(type).doctor({ has: d.has, run: d.run })))
  return [
    ...runners,
    d.env.GITHUB_USERNAME ? ok('GITHUB_USERNAME', d.env.GITHUB_USERNAME) : fail('GITHUB_USERNAME', 'unset', 'export GITHUB_USERNAME=<your GitHub login> in ~/.zshrc (the devboard claim)'),
  ]
}

async function board(d: DoctorDeps): Promise<Line[]> {
  const { port, from, host } = d.port
  const listening = await d.listening(port)
  const line = ok('devboard port', `${port} from ${from}, previews on ${port + 1}, on ${host} (${listening ? 'a devboard is serving' : 'free'})`)
  const other = listening ? d.owner(port) : null
  if (!other?.root || other.root === d.root) return [line]
  return [line, info('devboard port in use', `by the board for ${other.root}`, 'one board runs at a time: devboard stop there before starting this one, or set "port" in ~/.devboard/settings.json')]
}

function home(d: DoctorDeps): Line {
  const { dir, old } = d.home
  const move = moveCommand(dir, old)
  if (!move) return ok('devboard home', dir)
  return fail('devboard home', `files still in ${[old.config, old.plans].filter(Boolean).join(' and ')}`, move)
}

// The profile's env: a token, and git over HTTPS with only gh as the credential helper.
function profileEnv(d: DoctorDeps): Line[] {
  if ('error' in d.profile) return [fail('profile', d.profile.error, d.home.old.config ? 'run the devboard home fix above' : 'add a profile to ~/.devboard/profiles.json (docs/profiles.md)')]
  const { profile, text } = d.profile
  const out: Line[] = [ok('profile', profile.name)]
  if (!profile.envFile) return [...out, skip('profile env file', 'the profile has no envFile; sessions run as you')]
  if (text === null) return [...out, fail('profile env file', `${profile.envFile} missing`, 'write it as docs/profiles.md shows')]
  const env = parseEnvFile(text)
  out.push(ok('profile env file', profile.envFile))
  out.push(env.GH_TOKEN ? ok('env file: GH_TOKEN') : fail('env file: GH_TOKEN', 'not set', 'add GH_TOKEN=op://<vault>/<item>/<field> (the token reference)'))
  // An op://<vault>/<item>/<field> left unfilled: op run rejects the whole file at launch.
  const placeholders = Object.keys(env).filter((k) => /^op:\/\/.*[<>]/.test(env[k] ?? ''))
  if (placeholders.length) {
    out.push(fail('env file: secret references', `${placeholders.join(', ')} still a template placeholder`, 'replace it with the real reference (1Password → the item → field ▾ → Copy Secret Reference)'))
  }
  const n = Number(env.GIT_CONFIG_COUNT ?? 0)
  const helpers = Array.from({ length: n }, (_, i) => i).filter((i) => env[`GIT_CONFIG_KEY_${i}`] === 'credential.helper').map((i) => env[`GIT_CONFIG_VALUE_${i}`] ?? '')
  const reset = helpers.length >= 2 && helpers[0] === '' && helpers.at(-1) === '!gh auth git-credential'
  out.push(reset
    ? ok('env file: credential helpers')
    : fail('env file: credential helpers', 'a global credential helper can win over GH_TOKEN', 'set credential.helper to "" then "!gh auth git-credential" in GIT_CONFIG_* (docs/profiles.md)'))
  return out
}

// The committer the env file sets, if any, must be the account its token belongs to.
function committer(d: DoctorDeps, login: string): Line[] {
  const email = 'profile' in d.profile && d.profile.text !== null ? parseEnvFile(d.profile.text).GIT_COMMITTER_EMAIL : undefined
  if (email === undefined) return []
  return [email.endsWith(`+${login}@users.noreply.github.com`)
    ? ok('env file: committer identity', email)
    : fail('env file: committer identity', `GIT_COMMITTER_EMAIL is "${email}", but the token is ${login}'s`, `use <id>+${login}@users.noreply.github.com (id from gh api users/${login} --jq .id), or remove GIT_COMMITTER_* to commit as you`)]
}

// The plugin comes with the package and is loaded per session. See plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard.
function plugin(d: DoctorDeps): Line[] {
  const entries = repoEntries(d.read('.claude/settings.json'))
  return [
    d.pluginDir
      ? ok('plugin bundled', d.pluginDir)
      : fail('plugin bundled', 'the devboard package has no plugin folder', 'reinstall devboard'),
    entries.length
      ? fail('no plugin entries in the repo', entries.join(', '), 're-run /devboard:setup, or delete them from .claude/settings.json (the plugin comes with devboard now)')
      : ok('no plugin entries in the repo'),
    enabledIn(d.readUser('settings.json'))
      ? fail('no installed copy', `${OLD_PLUGIN} is still installed, so sessions load two plugins and send every hook event twice`, `claude plugin uninstall ${OLD_PLUGIN}`)
      : ok('no installed copy'),
  ]
}

// Keys this version knows that the file doesn't state. Defaults still apply, so this is informational.
export function notStated(raw: Record<string, unknown>): string[] {
  const has = (key: string) => {
    let v: unknown = raw
    for (const part of key.split('.')) {
      if (typeof v !== 'object' || v === null || !Object.hasOwn(v, part)) return false
      v = (v as Record<string, unknown>)[part]
    }
    return true
  }
  const stations = (raw.stations ?? {}) as Record<string, unknown>
  const out: string[] = []
  for (const key of configKeys()) {
    const [top, sub, leaf] = key.split('.')
    // A station that is off has no keys to state, tracker moments and runner types are opt-in, and an absent workflow is listed once.
    if (top === 'stations' && leaf && stations[sub] == null) continue
    if ((top === 'tracker' || top === 'runnerArgs') && sub) continue
    if (top === 'workflow' && raw.workflow == null) {
      if (!sub) out.push('workflow')
      continue
    }
    if (!has(key)) out.push(key)
  }
  return out
}

function configResult(d: DoctorDeps): Line {
  if (!d.configFile) return fail('config', 'none; running on GitHub defaults (no project board)', 'devboard init')
  const missing = notStated(d.configFile.raw)
  return ok('config', `${d.configFile.path}${missing.length ? ` — not stated: ${missing.join(', ')}` : ''}`)
}

function hooks(d: DoctorDeps): Line[] {
  const settings = json<{ hooks?: unknown }>(d.read('.claude/settings.json') ?? '')
  if (!JSON.stringify(settings?.hooks ?? '').includes('devboard-hook')) return []
  return [fail('no duplicate hooks', '.claude/settings.json registers devboard-hook itself', 'remove those hooks: the plugin registers them, so events are sent twice')]
}

function okf(d: DoctorDeps): Line {
  const index = d.read('docs/index.md')
  return index && /^---\n(?:[\s\S]*\n)?okf_version:/.test(index)
    ? ok('OKF docs bundle', 'docs/index.md')
    : info('OKF docs bundle', 'no docs/index.md with okf_version', 'set up docs/ as an OKF bundle (plugin docs/okf.md)')
}

async function ignored(d: DoctorDeps): Promise<Line> {
  const r = await d.run(['git', 'check-ignore', '-q', `${WORKTREES_DIR}/x`])
  // A per-user config keeps devboard's traces out of the checkout, so the ignore goes in the local exclude file.
  const file = d.configFile?.committed ? '.gitignore' : '.git/info/exclude'
  const name = `${WORKTREES_DIR}/ ignored`
  return r.code === 0 ? ok(name) : fail(name, 'session worktrees would show as untracked', `add ${WORKTREES_DIR}/ to ${file}`)
}

// A config that still states the old default keeps serve worktrees in the old folder.
function servePrefix(c: Config): Line[] {
  if (c.stations.servers?.serveWorktreePrefix !== LEGACY_SERVE_PREFIX) return []
  return [info('serve worktree prefix', `${LEGACY_SERVE_PREFIX} is the old default`, `devboard config set stations.servers.serveWorktreePrefix ${DEFAULT_SERVE_PREFIX}`)]
}

function serverScript(c: Config, d: DoctorDeps): Line[] {
  const s = c.stations.servers
  if (!s) return [info('dev servers', 'no stations.servers; /devboard:serve has nothing to serve', "rerun /devboard:setup, or devboard config set stations.servers '<json>' (docs/configuration.md)")]
  const files = new Set([s.up, s.down].filter((x): x is string => !!x).map((cmd) => cmd.split(' ')[0]))
  return [...files].map((file) => {
    if (!file.includes('/')) return ok(`servers: ${file}`)
    return d.read(file) !== null ? ok(`servers: ${file}`) : fail(`servers: ${file}`, 'missing', 'write it from the plugin template (templates/dev-stack.sh)')
  })
}

function testDb(c: Config): Line {
  const t = c.stations.testDb
  return t ? ok('test DB', t.lockDir) : info('test DB', 'no stations.testDb', `devboard config set stations.testDb '{"lockDir":"…"}'`)
}

// Checked only when workflow.worktreeSetup starts with a script path; prose is left to the session.
function worktreeSetupScript(c: Config, d: DoctorDeps): Line[] {
  const file = (c.workflow.worktreeSetup).trim().split(/\s+/)[0].replace(/[;,]$/, '')
  if (!file.includes('/')) return []
  return [d.read(file) !== null ? ok(`worktree setup: ${file}`) : fail(`worktree setup: ${file}`, 'missing', 'write it from the plugin template (templates/worktree-setup.sh)')]
}

// The code host's checks, then the tracker's, which run only once the code host found the account and repo.
async function hostLines(c: Config, d: DoctorDeps): Promise<{ required: Line[]; optional: Line[] }> {
  const p = 'profile' in d.profile ? d.profile.profile : null
  const ctx: DoctorContext = {
    env: d.env,
    run: d.run,
    branchPrefix: c.branchPrefix,
    committer: (login) => committer(d, login),
    notAuthenticated: p?.envFile && p.secrets === 'op' ? `run inside _rc, or: op run --env-file=${p.envFile} -- devboard doctor` : 'run inside _rc',
    moves: Object.entries(c.tracker).flatMap(([moment, actions]) => (actions ?? []).flatMap((a) => ('move' in a ? [{ moment, ...a.move }] : []))),
  }
  const hosts = d.hosts(c)
  const code = await hosts.code.doctor(ctx)
  const tracker = code.account && hosts.issues.doctor ? await hosts.issues.doctor(ctx, code.account) : []
  return { required: [...code.required, ...tracker], optional: code.optional }
}

// Required results first, then optional. A configured server script that is missing still fails.
export async function doctor(c: Config, d: DoctorDeps): Promise<Result[]> {
  const gh = await hostLines(c, d)
  const required: Line[] = [
    ...tools(d),
    ...(await ghVersion(d)),
    ...(await machine(d)),
    ...(await board(d)),
    home(d),
    ...profileEnv(d),
    ...plugin(d),
    ...hooks(d),
    configResult(d),
    await ignored(d),
    ...worktreeSetupScript(c, d),
    ...gh.required,
  ]
  const optional: Line[] = [...serverScript(c, d), ...servePrefix(c), testDb(c), okf(d), ...gh.optional]
  return [...required.map((r): Result => ({ ...r, group: 'required' })), ...optional.map((r): Result => ({ ...r, group: 'optional' }))]
}

// The closing count, e.g. "2 problems, 28 ok, 3 skipped"; skipped and to-add only when there are any.
export function summary(results: Result[]): string {
  const n = (status: Result['status']) => results.filter((r) => r.status === status).length
  const fails = n('fail')
  const parts = [`${fails} ${fails === 1 ? 'problem' : 'problems'}`, `${n('ok')} ok`]
  if (n('skip')) parts.push(`${n('skip')} skipped`)
  if (n('info')) parts.push(`${n('info')} to add`)
  return parts.join(', ')
}

export function formatResults(results: Result[], paint: Paint = plain): string[] {
  const mark = { ok: paint.green('✓'), fail: paint.red('✗'), skip: paint.dim('–'), info: paint.dim('·') }
  const name = (r: Result) => (r.status === 'fail' ? paint.red(r.name) : r.name)
  const detail = (r: Result) => (r.detail ? (r.status === 'skip' || r.status === 'info' ? paint.dim(` — ${r.detail}`) : ` — ${r.detail}`) : '')
  const line = (r: Result) => [
    `${mark[r.status]} ${name(r)}${detail(r)}`,
    ...(r.fix ? [`    ${paint.bold(paint.yellow(`fix: ${r.fix}`))}`] : []),
    ...(r.hint ? [`    ${paint.dim(`to add: ${r.hint}`)}`] : []),
  ]
  const groups = (['required', 'optional'] as const).flatMap((group) => {
    const lines = results.filter((r) => r.group === group)
    return lines.length ? [paint.bold(group === 'required' ? 'Required' : 'Optional'), ...lines.flatMap(line)] : []
  })
  const failed = results.some((r) => r.status === 'fail')
  return [...groups, '', (failed ? paint.red : paint.green)(summary(results))]
}
