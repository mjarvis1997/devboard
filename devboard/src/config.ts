// The repo's devboard.json, committed or per-user: every repo-specific value devboard uses. Shape and defaults: docs/configuration.md.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { githubRepo } from './github/access'
import { devboardHome } from './home'
import { KINDS, RUNNER_TYPES, type CodeConfig, type IssuesConfig } from './kinds'
import { MOMENTS, parseTracker, type Moments } from './tracker'
import { LEGACY_WORKTREES_DIR, WORKTREES_DIR } from './traces'

export interface TestDbStation {
  lockDir: string
}

export interface ServersStation {
  lockDir: string
  // Not used by devboard itself: the serve skill's command to bring the stack up.
  up: string | null
  down: string
  appPort: number
  serveWorktreePrefix: string
}

// The repo's ticket-workflow settings for the skills; "" is not set. See plugin/docs/repo-config.md#workflow-settings.
export interface Workflow {
  worktreeSetup: string
  verify: string
  commitAreas: string
  commitFormat: string
  tryIt: string
  docs: string
  scale: string
  serveNotes: string
}

export interface Config {
  issues: IssuesConfig
  code: CodeConfig
  sessionPrefix: string
  // Work branches are <branchPrefix><n>-<slug>; the board finds work PRs by it.
  branchPrefix: string
  // Runner type → args passed to every runner of that type, before the profile runner's own.
  runnerArgs: Record<string, string[]>
  stations: { testDb: TestDbStation | null; servers: ServersStation | null }
  // Moment → actions for `devboard track`; a moment not in it runs nothing.
  tracker: Moments
  workflow: Workflow
}

export const CONFIG_FILE = 'devboard.json'
export const DEFAULT_BRANCH_PREFIX = 'claude/'
export const DEFAULT_SERVE_PREFIX = `${WORKTREES_DIR}/serve-`
// The default before 0.33; Stop serving still removes a serve worktree under it.
export const LEGACY_SERVE_PREFIX = `${LEGACY_WORKTREES_DIR}/serve-`
export const DEFAULT_COMMIT_FORMAT = '`#<issue>: (<area>) <blurb>`; outside a ticket drop `#<issue>: `; drop `(<area>) ` when there are no commit areas.'

const WORKFLOW_KEYS = ['worktreeSetup', 'verify', 'commitAreas', 'commitFormat', 'tryIt', 'docs', 'scale', 'serveNotes'] as const
const SERVERS_KEYS = ['lockDir', 'up', 'down', 'appPort', 'serveWorktreePrefix']

// Every dotted key this version knows, for config set and doctor's not-stated list. A function: tracker.ts imports this module.
export function configKeys(): string[] {
  return [
    'issues',
    'issues.kind',
    'issues.project',
    'code',
    'code.kind',
    'sessionPrefix',
    'branchPrefix',
    'runnerArgs',
    ...RUNNER_TYPES.map((t) => `runnerArgs.${t}`),
    'stations',
    'stations.testDb',
    'stations.testDb.lockDir',
    'stations.servers',
    ...SERVERS_KEYS.map((k) => `stations.servers.${k}`),
    'tracker',
    ...MOMENTS.map((m) => `tracker.${m}`),
    'workflow',
    ...WORKFLOW_KEYS.map((k) => `workflow.${k}`),
  ]
}

export class ConfigError extends Error {}

// The port moved to ~/.devboard/settings.json in 0.38: how to keep one, for the config error and config set.
export function portMoved(port: unknown): string {
  const keep = isPort(port) ? `to keep port ${port}, set "port": ${port}` : 'to choose one, set "port"'
  return `${keep} in ~/.devboard/settings.json (docs/configuration.md#settings)`
}
// No config at either location; unlike an invalid one, commands that need only a branch prefix carry on.
export class NoConfigError extends ConfigError {}

type Obj = Record<string, unknown>

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function only(o: Obj, at: string, keys: readonly string[], label: string) {
  for (const k of Object.keys(o)) if (!keys.includes(k)) throw new ConfigError(`${label}: unknown key ${at}${k}`)
}

export function isPort(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 65535
}

function str(o: Obj, key: string, at: string, label: string, fallback?: string | null): string | null {
  const v = o[key]
  if (v === undefined && fallback !== undefined) return fallback
  if (typeof v !== 'string' || v === '') throw new ConfigError(`${label}: ${at}${key} must be a non-empty string`)
  return v
}

// `${VAR}` from the environment; TMPDIR falls back to /tmp, anything else unset is an error.
export function expand(value: string, env: Record<string, string | undefined>, key: string, label: string = CONFIG_FILE): string {
  return value.replace(/\$\{(\w+)\}/g, (_, name: string) => {
    const v = env[name] ?? (name === 'TMPDIR' ? '/tmp' : undefined)
    if (v === undefined) throw new ConfigError(`${label}: ${key} uses \${${name}}, which is unset`)
    return v.replace(/\/$/, '')
  })
}

function kindOf(v: Obj, at: string, known: Record<string, unknown>, label: string): string {
  const kind = v.kind
  if (typeof kind !== 'string' || !Object.hasOwn(known, kind)) {
    throw new ConfigError(`${label}: ${at}.kind must be one of ${Object.keys(known).join(', ')}`)
  }
  return kind
}

function parseIssues(v: unknown, label: string): IssuesConfig {
  if (v === undefined) throw new ConfigError(`${label}: issues is required: add "issues": { "kind": "github", "project": "<board title>" } (docs/configuration.md)`)
  if (!isObj(v)) throw new ConfigError(`${label}: issues must be an object`)
  const kind = kindOf(v, 'issues', KINDS.issues, label)
  const keys = KINDS.issues[kind].keys
  only(v, 'issues.', ['kind', ...keys], label)
  return Object.freeze({ kind, ...Object.fromEntries(keys.map((k) => [k, str(v, k, 'issues.', label)])) }) as IssuesConfig
}

function parseCode(v: unknown, label: string): CodeConfig {
  if (v === undefined) throw new ConfigError(`${label}: code is required: add "code": { "kind": "github" } (docs/configuration.md)`)
  if (!isObj(v)) throw new ConfigError(`${label}: code must be an object`)
  const kind = kindOf(v, 'code', KINDS.code, label)
  only(v, 'code.', ['kind'], label)
  return Object.freeze({ kind }) as CodeConfig
}

export function parseConfig(raw: unknown, env: Record<string, string | undefined> = process.env, label: string = CONFIG_FILE): Config {
  return parse(raw, env, label, false)
}

// noProject: the defaults tier, a GitHub tracker with no board; a parsed file always needs issues.project.
function parse(raw: unknown, env: Record<string, string | undefined>, label: string, noProject: boolean): Config {
  if (!isObj(raw)) throw new ConfigError(`${label}: must be a JSON object`)
  if ('project' in raw) {
    throw new ConfigError(`${label}: project is no longer read: replace it with "issues": { "kind": "github", "project": ${JSON.stringify(raw.project)} } and add "code": { "kind": "github" } (docs/configuration.md)`)
  }
  if ('claudeArgs' in raw) {
    throw new ConfigError(`${label}: claudeArgs is no longer read: replace it with "runnerArgs": { "claude": ${JSON.stringify(raw.claudeArgs)} } (docs/configuration.md)`)
  }
  if ('port' in raw) throw new ConfigError(`${label}: port is no longer read: remove it; ${portMoved(raw.port)}`)
  only(raw, '', ['issues', 'code', 'sessionPrefix', 'branchPrefix', 'runnerArgs', 'stations', 'tracker', 'workflow'], label)
  const issues = noProject ? (Object.freeze({ kind: 'github' }) as IssuesConfig) : parseIssues(raw.issues, label)
  const code = parseCode(raw.code, label)
  const sessionPrefix = str(raw, 'sessionPrefix', '', label, 'dev')!
  // Used in tmux session names and a regex, so keep it to plain characters.
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(sessionPrefix)) throw new ConfigError(`${label}: sessionPrefix must be letters, digits, and _`)
  const branchPrefix = str(raw, 'branchPrefix', '', label, DEFAULT_BRANCH_PREFIX)!
  // Pasted unquoted into the skills' git and gh commands, and into a regex.
  if (!/^[A-Za-z0-9._][A-Za-z0-9._\/-]*$/.test(branchPrefix)) throw new ConfigError(`${label}: branchPrefix must be non-empty letters, digits, ., _, -, and /`)
  const rawArgs = raw.runnerArgs ?? {}
  if (!isObj(rawArgs)) throw new ConfigError(`${label}: runnerArgs must be an object of runner type → args`)
  only(rawArgs, 'runnerArgs.', RUNNER_TYPES, label)
  const runnerArgs: Record<string, string[]> = {}
  for (const [type, args] of Object.entries(rawArgs)) {
    if (!Array.isArray(args) || !args.every((a) => typeof a === 'string')) throw new ConfigError(`${label}: runnerArgs.${type} must be an array of strings`)
    runnerArgs[type] = [...args]
  }

  const stations = raw.stations ?? {}
  if (!isObj(stations)) throw new ConfigError(`${label}: stations must be an object`)
  only(stations, 'stations.', ['testDb', 'servers'], label)
  let testDb: TestDbStation | null = null
  if (stations.testDb != null) {
    const t = stations.testDb
    if (!isObj(t)) throw new ConfigError(`${label}: stations.testDb must be an object`)
    only(t, 'stations.testDb.', ['lockDir'], label)
    testDb = { lockDir: expand(str(t, 'lockDir', 'stations.testDb.', label)!, env, 'stations.testDb.lockDir', label) }
  }
  let servers: ServersStation | null = null
  if (stations.servers != null) {
    const s = stations.servers
    const at = 'stations.servers.'
    if (!isObj(s)) throw new ConfigError(`${label}: stations.servers must be an object`)
    only(s, at, SERVERS_KEYS, label)
    const appPort = s.appPort ?? 3000
    if (!isPort(appPort)) {
      throw new ConfigError(`${label}: ${at}appPort must be a port number`)
    }
    servers = {
      lockDir: expand(str(s, 'lockDir', at, label)!, env, `${at}lockDir`, label),
      up: str(s, 'up', at, label, null),
      down: str(s, 'down', at, label)!,
      appPort,
      serveWorktreePrefix: str(s, 'serveWorktreePrefix', at, label, DEFAULT_SERVE_PREFIX)!,
    }
  }

  const tracker = parseTracker(raw.tracker, label, issues.kind, KINDS.issues[issues.kind].actions)

  // An absent (or null) workflow is every key at its default.
  const w = raw.workflow ?? {}
  if (!isObj(w)) throw new ConfigError(`${label}: workflow must be an object`)
  only(w, 'workflow.', WORKFLOW_KEYS, label)
  const read = (k: keyof Workflow, fallback: string) => {
    const v = w[k] ?? fallback
    if (typeof v !== 'string') throw new ConfigError(`${label}: workflow.${k} must be a string`)
    return v
  }
  const workflow = Object.freeze(Object.fromEntries(WORKFLOW_KEYS.map((k) => [k, read(k, k === 'commitFormat' ? DEFAULT_COMMIT_FORMAT : '')])) as unknown as Workflow)

  return Object.freeze({ issues, code, sessionPrefix, branchPrefix, runnerArgs: Object.freeze(runnerArgs), stations: Object.freeze({ testDb, servers }), tracker, workflow })
}

export function findRepoRoot(cwd = process.cwd()): string {
  // node:child_process, not Bun.spawnSync: the page's typecheck reaches this file through types.ts.
  const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' })
  if (r.status !== 0) throw new ConfigError(`not in a git checkout (${cwd}); run devboard from the repo it should serve`)
  return r.stdout.trim()
}

type Env = Record<string, string | undefined>
type Origin = (root: string) => string | null

// <owner>/<repo> from a GitHub origin, so every clone and worktree shares a folder; else local/<checkout name>.
export function repoKey(remoteUrl: string | null, root: string): string {
  return (remoteUrl && githubRepo(remoteUrl)) || `local/${basename(root)}`
}

export function originUrl(root: string): string | null {
  const r = spawnSync('git', ['-C', root, 'remote', 'get-url', 'origin'], { encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trim() : null
}

// The per-user config, outside the checkout so every clone and worktree of the repo reads the same one.
export function userConfigFile(root: string, env: Env = process.env, home: string = homedir(), origin: Origin = originUrl): string {
  return join(devboardHome(env, home), 'repos', repoKey(origin(root), root), CONFIG_FILE)
}

export interface ConfigSource {
  path: string
  committed: boolean
}

// The committed devboard.json wins; the per-user file is read only without one. No merging.
export function configSource(root: string, env: Env = process.env, home: string = homedir(), origin: Origin = originUrl): ConfigSource | null {
  const committed = join(root, CONFIG_FILE)
  if (existsSync(committed)) return { path: committed, committed: true }
  const user = userConfigFile(root, env, home, origin)
  return existsSync(user) ? { path: user, committed: false } : null
}

export interface Loaded {
  config: Config
  // null: no config at either location, running on the GitHub defaults.
  source: ConfigSource | null
  raw: Obj
}

// The file's JSON, as written; for config set and doctor.
export function readRaw(path: string): Obj {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    throw new ConfigError(`${path}: not valid JSON (${e instanceof Error ? e.message : e})`)
  }
  if (!isObj(raw)) throw new ConfigError(`${path}: must be a JSON object`)
  return raw
}

export function readConfig(root: string, env: Env = process.env, home: string = homedir(), origin: Origin = originUrl): Loaded {
  const source = configSource(root, env, home, origin)
  if (!source) {
    const url = origin(root)
    if (url && githubRepo(url)) {
      const { issues: _, ...rest } = defaultConfig('')
      return { config: parse(rest, env, CONFIG_FILE, true), source: null, raw: {} }
    }
    throw new NoConfigError(`no ${CONFIG_FILE} in ${root} or ${userConfigFile(root, env, home, origin)}, and origin isn't a GitHub repo; run devboard init (docs/configuration.md)`)
  }
  const raw = readRaw(source.path)
  return { config: parseConfig(raw, env, source.path), source, raw }
}

export function loadConfig(root: string, env: Env = process.env, home: string = homedir(), origin: Origin = originUrl): Config {
  return readConfig(root, env, home, origin).config
}

// What devboard init writes: every key at its default, stations off.
export function defaultConfig(project: string): Obj {
  return {
    issues: { kind: 'github', project },
    code: { kind: 'github' },
    sessionPrefix: 'dev',
    branchPrefix: DEFAULT_BRANCH_PREFIX,
    runnerArgs: {},
    stations: { testDb: null, servers: null },
    tracker: {},
    workflow: Object.fromEntries(WORKFLOW_KEYS.map((k) => [k, k === 'commitFormat' ? DEFAULT_COMMIT_FORMAT : ''])),
  }
}

let root: string | null = null
let loaded: Loaded | null = null
let forbidden = false

// The server serves several repos, so after this the singletons below throw: server code reads its Repo (repo.ts).
export function forbidSingletons(on = true) {
  forbidden = on
}

function guard() {
  if (forbidden) throw new Error('server code must use its Repo')
}

// The checkout devboard was started in; found apart from the config, so plan and state commands work without one.
export const repoRoot = (): string => {
  guard()
  return (root ??= findRepoRoot())
}

// Read once, on first use.
function current(): Loaded {
  guard()
  return (loaded ??= readConfig(repoRoot()))
}

export const config = (): Config => current().config
export const configFile = (): string | null => current().source?.path ?? null
export const configCommitted = (): boolean => current().source?.committed ?? false
export const rawConfig = (): Obj => current().raw
export const isConfigured = (): boolean => current().source !== null

// The config of a repo that ran devboard init: the board and its commands need one, not the defaults.
export function setupConfig(): Config {
  const l = current()
  if (!l.source) {
    const r = repoRoot()
    throw new NoConfigError(`no ${CONFIG_FILE} in ${r} or ${userConfigFile(r)}; run devboard init (docs/configuration.md)`)
  }
  return l.config
}

// devboard's own per-user files for this repo (sessions registry), keyed like plans; a preview keeps its own.
export function stateDir(root: string = repoRoot(), env: Env = process.env, home: string = homedir(), origin: Origin = originUrl): string {
  const dir = join(devboardHome(env, home), 'sessions', repoKey(origin(root), root))
  return env.DEVBOARD_PREVIEW === '1' ? join(dir, 'preview') : dir
}

// Tests only: use this config and root instead of reading the checkout's.
export function setConfig(c: Config, r: string, raw: Obj = {}) {
  root = r
  loaded = { config: c, source: { path: join(r, CONFIG_FILE), committed: true }, raw }
}
