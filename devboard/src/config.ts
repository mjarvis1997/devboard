// The per-repo devboard.json: every repo-specific value devboard uses. Shape and defaults: docs/devboard.md#configuration.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseTracker, type Tracker } from './tracker'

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

export interface Config {
  project: string
  sessionPrefix: string
  claudeArgs: string[]
  // The dashboard's port; DEVBOARD_PORT overrides it. Unique per repo, so two boards can run side by side.
  port: number
  stations: { testDb: TestDbStation | null; servers: ServersStation | null }
  // Moment → actions for `devboard track`; a moment not in it runs nothing.
  tracker: Tracker
}

export const CONFIG_FILE = 'devboard.json'
export const DEFAULT_PORT = 4300

export class ConfigError extends Error {}

// A session's token and identity come from the user's profile now, not the repo.
const MOVED_KEYS = ['envFile', 'secrets', 'bot']

type Obj = Record<string, unknown>

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function only(o: Obj, at: string, keys: string[]) {
  for (const k of Object.keys(o)) if (!keys.includes(k)) throw new ConfigError(`${CONFIG_FILE}: unknown key ${at}${k}`)
}

function isPort(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 65535
}

function str(o: Obj, key: string, at: string, fallback?: string | null): string | null {
  const v = o[key]
  if (v === undefined && fallback !== undefined) return fallback
  if (typeof v !== 'string' || v === '') throw new ConfigError(`${CONFIG_FILE}: ${at}${key} must be a non-empty string`)
  return v
}

// `${VAR}` from the environment; TMPDIR falls back to /tmp, anything else unset is an error.
export function expand(value: string, env: Record<string, string | undefined>, key: string): string {
  return value.replace(/\$\{(\w+)\}/g, (_, name: string) => {
    const v = env[name] ?? (name === 'TMPDIR' ? '/tmp' : undefined)
    if (v === undefined) throw new ConfigError(`${CONFIG_FILE}: ${key} uses \${${name}}, which is unset`)
    return v.replace(/\/$/, '')
  })
}

export function parseConfig(raw: unknown, env: Record<string, string | undefined> = process.env): Config {
  if (!isObj(raw)) throw new ConfigError(`${CONFIG_FILE}: must be a JSON object`)
  const moved = MOVED_KEYS.filter((k) => k in raw)
  if (moved.length) {
    throw new ConfigError(`${CONFIG_FILE}: ${moved.join(', ')} ${moved.length > 1 ? 'are' : 'is'} no longer read: remove ${moved.length > 1 ? 'them' : 'it'}, and move the env file to a profile (docs/devboard.md#profiles)`)
  }
  only(raw, '', ['project', 'sessionPrefix', 'claudeArgs', 'port', 'stations', 'tracker'])
  const project = str(raw, 'project', '')!
  const sessionPrefix = str(raw, 'sessionPrefix', '', 'dev')!
  // Used in tmux session names and a regex, so keep it to plain characters.
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(sessionPrefix)) throw new ConfigError(`${CONFIG_FILE}: sessionPrefix must be letters, digits, and _`)
  const claudeArgs = raw.claudeArgs ?? []
  if (!Array.isArray(claudeArgs) || !claudeArgs.every((a) => typeof a === 'string')) {
    throw new ConfigError(`${CONFIG_FILE}: claudeArgs must be an array of strings`)
  }
  const port = raw.port ?? DEFAULT_PORT
  if (!isPort(port)) throw new ConfigError(`${CONFIG_FILE}: port must be a port number`)

  const stations = raw.stations ?? {}
  if (!isObj(stations)) throw new ConfigError(`${CONFIG_FILE}: stations must be an object`)
  only(stations, 'stations.', ['testDb', 'servers'])
  let testDb: TestDbStation | null = null
  if (stations.testDb !== undefined) {
    const t = stations.testDb
    if (!isObj(t)) throw new ConfigError(`${CONFIG_FILE}: stations.testDb must be an object`)
    only(t, 'stations.testDb.', ['lockDir'])
    testDb = { lockDir: expand(str(t, 'lockDir', 'stations.testDb.')!, env, 'stations.testDb.lockDir') }
  }
  let servers: ServersStation | null = null
  if (stations.servers !== undefined) {
    const s = stations.servers
    const at = 'stations.servers.'
    if (!isObj(s)) throw new ConfigError(`${CONFIG_FILE}: stations.servers must be an object`)
    only(s, at, ['lockDir', 'up', 'down', 'appPort', 'serveWorktreePrefix'])
    const appPort = s.appPort ?? 3000
    if (!isPort(appPort)) {
      throw new ConfigError(`${CONFIG_FILE}: ${at}appPort must be a port number`)
    }
    servers = {
      lockDir: expand(str(s, 'lockDir', at)!, env, `${at}lockDir`),
      up: str(s, 'up', at, null),
      down: str(s, 'down', at)!,
      appPort,
      serveWorktreePrefix: str(s, 'serveWorktreePrefix', at, '.claude/worktrees/serve-')!,
    }
  }

  const tracker = parseTracker(raw.tracker)

  return Object.freeze({ project, sessionPrefix, claudeArgs: [...claudeArgs], port, stations: Object.freeze({ testDb, servers }), tracker })
}

export function findRepoRoot(cwd = process.cwd()): string {
  // node:child_process, not Bun.spawnSync: the page's typecheck reaches this file through types.ts.
  const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' })
  if (r.status !== 0) throw new ConfigError(`not in a git checkout (${cwd}); run devboard from the repo it should serve`)
  return r.stdout.trim()
}

export function loadConfig(root: string): Config {
  let text: string
  try {
    text = readFileSync(join(root, CONFIG_FILE), 'utf8')
  } catch {
    throw new ConfigError(`no ${CONFIG_FILE} in ${root}; see docs/devboard.md#configuration`)
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (e) {
    throw new ConfigError(`${CONFIG_FILE}: not valid JSON (${e instanceof Error ? e.message : e})`)
  }
  return parseConfig(raw)
}

let loaded: { root: string; config: Config } | null = null

// Read once, on first use, from the checkout devboard was started in.
function current() {
  if (!loaded) {
    const root = findRepoRoot()
    loaded = { root, config: loadConfig(root) }
  }
  return loaded
}

export const config = (): Config => current().config
export const repoRoot = (): string => current().root

// devboard's own files for this repo (sessions registry), apart from any lock dir; a preview keeps its own.
export function stateDir(env: Record<string, string | undefined> = process.env): string {
  const dir = join((env.TMPDIR ?? '/tmp').replace(/\/$/, ''), 'devboard', basename(repoRoot()))
  return env.DEVBOARD_PREVIEW === '1' ? join(dir, 'preview') : dir
}

// The dashboard's port: DEVBOARD_PORT when set (a preview, or a launched session's hooks), else the config's.
export function dashboardPort(c: Config, env: Record<string, string | undefined> = process.env): number {
  return env.DEVBOARD_PORT ? Number(env.DEVBOARD_PORT) : c.port
}

// Tests only: use this config and root instead of reading the checkout's.
export function setConfig(c: Config, root: string) {
  loaded = { root, config: c }
}
