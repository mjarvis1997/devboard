#!/usr/bin/env bun
// The devboard command. Run it from the root (or anywhere) of a checkout with a devboard.json, committed or per-user. See docs/devboard.md.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseBoardOptions, planStatusOptions } from './board'
import { CONFIG_FILE, config, ConfigError, DEFAULT_BRANCH_PREFIX, configCommitted, configFile, configKeys, dashboardPort, defaultConfig, findRepoRoot, parseConfig, rawConfig, repoRoot, userConfigFile, type Config } from './config'
import { doctor, formatResults, type DoctorDeps } from './doctor'
import { run } from './exec'
import { devboardHome, leftBehind } from './home'
import { issueTracker, type IssueTracker } from './hosts'
import { isIssueId, issueRef, type IssueId } from './issueId'
import { readStations } from './locks'
import { openFlag } from './open'
import { activeProfile, loadProfiles, movedProfiles, pickProfile, profilesFile, requireProfile, takeProfileFlag, type Profile } from './profiles'
import { ensurePlansDir, planFile } from './plans'
import { pluginDir } from './plugin'
import { isSetUp, offerSetup, rc, rcProfile, serving, stopBoard } from './rc'
import { SHELL_INIT } from './shell'
import { tailnetHost } from './tailnet'
import { APPROACH_MARKER, isStatus, planPath, STATUS, workBranch } from './traces'
import { isMoment, MOMENTS, runMoment } from './tracker'
import type { LockEntry } from './types'
import { version as VERSION } from '../package.json'

const PKG = new URL('..', import.meta.url).pathname.replace(/\/$/, '')
const SERVER = join(PKG, 'src/server.ts')
const PREVIEW_PORT = '4310'

export const USAGE = `usage: devboard <command>

  start                         start the dashboard for the checkout you are in (devboard.json port, default 4300)
  stop                          stop the devboard that rc started for the checkout you are in
  preview [--root <path>]       build this devboard and run it on port 4310 for the checkout at <path> (default: here)
  init --project <title> [--committed]  write this repo's per-user devboard.json (or the committed one) with every key at its default
  config                        print the file the repo's config comes from, then the whole config as JSON
  config [--raw] <key>          print one value of the repo's config as JSON (a string raw with --raw), e.g. stations.servers.up
  config set <key> <value>      set one key in that file (value parsed as JSON when it parses, else a string), validated
  rc [--no-devb] [claude args…]  start this repo's devboard (unless --no-devb), then Claude Code with Remote Control, both as your profile
  rc [--profile <name>] […]     as that ~/.devboard profile, not the default; without a devboard.json, a session with no board
  shell                         print the _rc, _devboard, _check, and _reset shell helpers, for eval "$(devboard shell)"
  doctor                        check this laptop and repo are set up for the workflow, with the fix for each problem
  serving                       print the served checkout, branch, issue, and app URLs; nothing when idle
  link [--plan] <issue>         print this repo's devboard URLs with the issue's card highlighted, or its plan page with --plan
  board-options                 read the Status options (JSON) on stdin; print the rename/add plan for devboard's names
  status <issue> [<status>]     print the issue's project Status, or set it (${Object.values(STATUS).join(', ')})
  track <moment> <issue>        run the tracker actions devboard.json maps to the moment (${MOMENTS.join(', ')})
  branch work <issue> <title…>  print the work branch name, <branchPrefix><issue>-<slug>
  branch prefix                 print the config's branchPrefix (claude/ without a devboard.json)
  approach-marker               print the line a plan's Decisions carries when the pick is given at work time
  plan dir                      create this repo's per-user plan folder and print it
  plan path <issue>             print the issue's plan file in that folder
  install-local [<ref>]         in a clone of the devboard repo, install devboard globally from origin/main or <ref>
  plugin-dir                    print the folder of the plugin that comes with devboard, for CLAUDE_CODE_PLUGIN_DIRS
  version                       print the installed devboard version (also --version, -v)`

export class UsageError extends Error {}

// What the helpers touch outside the process, stubbed in tests.
export interface Deps {
  tracker: () => IssueTracker
  config: () => Config
  tailnet: () => Promise<string | null>
  out: (line: string) => void
  err: (line: string) => void
  // Piped stdin, or null at a terminal.
  stdin: () => Promise<string | null>
  doctor: () => DoctorDeps
  stop: (c: Config) => Promise<{ line: string; code: number }>
  pluginDir: () => string | null
  // This repo's plan folder, created.
  plansDir: () => string
  // $GITHUB_USERNAME, the dev's login.
  username: () => string | undefined
  // The file the loaded config came from.
  configFile: () => string
  // The repo's two config locations and file access, for init and config set; never reads the config itself.
  files: () => ConfigFiles
}

export interface ConfigFiles {
  committed: string
  user: string
  exists: (path: string) => boolean
  read: (path: string) => string
  // Creates parent folders.
  write: (path: string, text: string) => void
}

const realDeps: Deps = {
  tracker: issueTracker,
  config,
  tailnet: () => tailnetHost(),
  out: (line) => console.log(line),
  err: (line) => console.error(line),
  stdin: async () => (process.stdin.isTTY ? null : await new Response(Bun.stdin.stream()).text()),
  doctor: () => {
    const root = repoRoot()
    return {
      root,
      profile: doctorProfile(),
      env: process.env,
      has: (cmd) => Bun.which(cmd) !== null,
      run: async (cmd) => {
        const r = await run(cmd, root)
        return { code: r.code, stdout: r.stdout }
      },
      read: (path) => (existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), 'utf8') : null),
      readUser: (path) => {
        const file = join(homedir(), '.claude', path)
        return existsSync(file) ? readFileSync(file, 'utf8') : null
      },
      listening: serving,
      home: { dir: devboardHome(), old: leftBehind() },
      pluginDir: pluginDir(),
      configFile: { path: configFile(), raw: rawConfig(), committed: configCommitted() },
    }
  },
  stop: stopBoard,
  pluginDir,
  plansDir: () => ensurePlansDir(repoRoot()),
  username: () => process.env.GITHUB_USERNAME || undefined,
  configFile,
  files: () => {
    const root = findRepoRoot()
    return {
      committed: join(root, CONFIG_FILE),
      user: userConfigFile(root),
      exists: existsSync,
      read: (path) => readFileSync(path, 'utf8'),
      write: (path, text) => {
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, text)
      },
    }
  },
}

// The profile doctor checks, with its env file's text; a missing or invalid profiles file is a result, not a crash.
function doctorProfile(): DoctorDeps['profile'] {
  try {
    const profile = requireProfile(loadProfiles(), process.env.DEVBOARD_PROFILE || undefined)
    const text = profile.envFile && existsSync(profile.envFile) ? readFileSync(profile.envFile, 'utf8') : null
    return { profile, text }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

function issueArg(arg: string | undefined): IssueId {
  if (!isIssueId(arg)) throw new UsageError(USAGE)
  return arg
}

// The server command line: under `op run` when the profile's secrets come from 1Password, else with its env
// file loaded by Bun, and under caffeinate when there is one so the laptop stays awake for the sessions.
export function serverCommand(p: Profile, has: (cmd: string) => boolean): string[] {
  let cmd = ['bun', ...(p.envFile && p.secrets === 'none' ? [`--env-file=${p.envFile}`] : []), 'run', SERVER]
  if (p.secrets === 'op') cmd = ['op', 'run', `--env-file=${p.envFile}`, '--no-masking', '--', ...cmd]
  // -i blocks idle sleep, -s system sleep on AC, for the server and every session it spawns.
  if (has('caffeinate')) cmd = ['caffeinate', '-is', ...cmd]
  return cmd
}

// One value by dotted path; undefined when there is no such key.
export function configValue(c: Config, key: string): unknown {
  let v: unknown = c
  for (const part of key.split('.')) {
    if (typeof v !== 'object' || v === null || !Object.hasOwn(v, part)) return undefined
    v = (v as Record<string, unknown>)[part]
  }
  return v
}

// `devboard init`: a config with every key spelled out, so the file shows what can be set.
function init(rest: string[], deps: Deps): number {
  const committed = rest.includes('--committed')
  const args = rest.filter((a) => a !== '--committed')
  if (args.length !== 2 || args[0] !== '--project' || !args[1]) throw new UsageError(USAGE)
  const f = deps.files()
  const target = committed ? f.committed : f.user
  if (f.exists(target)) {
    deps.err(`${target} already exists; change it with devboard config set`)
    return 1
  }
  if (!committed && f.exists(f.committed)) {
    deps.err(`${f.committed} is committed and wins over a per-user file; change it with devboard config set`)
    return 1
  }
  f.write(target, JSON.stringify(defaultConfig(args[1]), null, 2) + '\n')
  deps.out(target)
  return 0
}

// `devboard config set`: one dotted key in the file the config comes from, validated before it is written.
function configSet(key: string, value: string, deps: Deps): number {
  if (!configKeys().includes(key)) {
    deps.err(`unknown key ${key}; one of ${configKeys().join(', ')}`)
    return 1
  }
  const f = deps.files()
  const path = [f.committed, f.user].find((p) => f.exists(p))
  if (!path) {
    deps.err(`no ${CONFIG_FILE} in the repo or at ${f.user}; run devboard init`)
    return 1
  }
  let raw: Record<string, unknown>
  try {
    raw = JSON.parse(f.read(path))
  } catch (e) {
    throw new ConfigError(`${path}: not valid JSON (${e instanceof Error ? e.message : e})`)
  }
  let v: unknown
  try {
    v = JSON.parse(value)
  } catch {
    v = value
  }
  const parts = key.split('.')
  let o = raw
  for (const part of parts.slice(0, -1)) {
    const next = o[part]
    if (typeof next !== 'object' || next === null || Array.isArray(next)) o[part] = {}
    o = o[part] as Record<string, unknown>
  }
  o[parts.at(-1)!] = v
  parseConfig(raw, process.env, path)
  f.write(path, JSON.stringify(raw, null, 2) + '\n')
  return 0
}

// One line of key=value fields, for skills to read; tailnet= only with a tailnet host.
export function servingLine(holder: LockEntry, appPort: number, host: string | null): string {
  const fields = [
    `worktree=${holder.root ?? ''}`,
    `branch=${holder.branch ?? ''}`,
    `issue=${holder.issue ?? ''}`,
    `app=http://localhost:${appPort}`,
    ...(host ? [`tailnet=http://${host}:${appPort}`] : []),
  ]
  return fields.join(' ')
}

// The page highlights the card named by the hash, or with `plan` the issue's plan page; tailnet= only with a tailnet host.
export function linkLine(issue: IssueId, port: number, host: string | null, plan = false): string {
  const path = plan ? planPath(issue) : `/#${encodeURIComponent(issue)}`
  return [`local=http://localhost:${port}${path}`, ...(host ? [`tailnet=http://${host}:${port}${path}`] : [])].join(' ')
}

// Newest mtime under dir, skipping skip.
function newest(dir: string, skip: string): number {
  let t = 0
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (p === skip) continue
    t = Math.max(t, e.isDirectory() ? newest(p, skip) : statSync(p).mtimeMs)
  }
  return t
}

// The published package ships web/dist built; a source checkout rebuilds it when any page source is newer.
async function buildPageIfStale() {
  const web = join(PKG, 'web')
  if (!existsSync(join(web, 'src'))) return
  const index = join(web, 'dist', 'index.html')
  if (existsSync(index) && newest(web, join(web, 'dist')) <= statSync(index).mtimeMs) return
  await buildPage()
}

async function buildPage() {
  const code = await Bun.spawn(['bun', 'run', 'build'], { cwd: PKG, stdout: 'inherit', stderr: 'inherit' }).exited
  if (code !== 0) throw new Error('building the page failed')
}

// Your GitHub username (the claim). Only the name is needed, never a personal token: claims are made
// with the profile's token. Falls back to a personal gh keyring login if you have one.
async function githubUsername(): Promise<string> {
  if (process.env.GITHUB_USERNAME) return process.env.GITHUB_USERNAME
  const env = { ...process.env }
  delete env.GH_TOKEN
  const proc = Bun.spawn(['gh', 'api', 'user', '-q', '.login'], { env, stdout: 'pipe', stderr: 'ignore' })
  const login = (await new Response(proc.stdout).text()).trim()
  if ((await proc.exited) !== 0 || !login) throw new Error('set GITHUB_USERNAME to your GitHub username (e.g. in ~/.zshrc); see docs/devboard.md')
  return login
}

async function start(): Promise<number> {
  const c = config()
  const root = repoRoot()
  const profile = requireProfile(loadProfiles(), process.env.DEVBOARD_PROFILE || undefined)
  const port = String(dashboardPort(c))
  const me = await githubUsername()
  await buildPageIfStale()
  const host = await tailnetHost()
  console.log(`devboard as ${me} for ${root}, with profile "${profile.name}"`)
  console.log(`local:   http://localhost:${port}`)
  if (host) console.log(`tailnet: http://${host}:${port}`)
  const proc = Bun.spawn(serverCommand(profile, (cmd) => Bun.which(cmd) !== null), {
    cwd: root,
    // DEVBOARD_PROFILE, so the sessions the server launches use this profile's env file and Claude args.
    env: { ...process.env, GITHUB_USERNAME: me, DEVBOARD_PORT: port, DEVBOARD_PROFILE: profile.name, DEVBOARD_OPEN: openFlag(process.env) },
    stdio: ['inherit', 'inherit', 'inherit'],
  })
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => proc.kill(sig))
  return proc.exited
}

// A branch's devboard beside your own: its own sessions file, the same locks and tmux sessions, and no
// op run or caffeinate, since it inherits the profile's env from the session or shell that starts it.
async function preview(root: string): Promise<number> {
  process.chdir(root)
  // Fail on a bad devboard.json before building.
  config()
  const profile = activeProfile()
  await buildPage()
  const host = await tailnetHost()
  console.log(`devboard preview of ${PKG} for ${repoRoot()}`)
  console.log(`local:   http://localhost:${PREVIEW_PORT}`)
  if (host) console.log(`tailnet: http://${host}:${PREVIEW_PORT}`)
  const envFile = profile?.envFile && profile.secrets === 'none' ? [`--env-file=${profile.envFile}`] : []
  const proc = Bun.spawn(['bun', ...envFile, 'run', SERVER], {
    cwd: repoRoot(),
    env: { ...process.env, DEVBOARD_PORT: PREVIEW_PORT, DEVBOARD_PREVIEW: '1', DEVBOARD_OPEN: '0' },
    stdio: ['inherit', 'inherit', 'inherit'],
  })
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => proc.kill(sig))
  return proc.exited
}

// The install script of the devboard clone at root, or null when root is not one.
export function cloneScript(root: string, exists: (path: string) => boolean = existsSync, read: (path: string) => string = (p) => readFileSync(p, 'utf8')): string | null {
  const manifest = join(root, 'devboard', 'package.json')
  const script = join(root, 'scripts', 'install-local.sh')
  if (!exists(manifest) || !exists(script)) return null
  try {
    return JSON.parse(read(manifest)).name === '@ragtag-dev/devboard' ? script : null
  } catch {
    return null
  }
}

// See docs/devboard.md#installing-from-the-repo.
async function installLocal(ref: string | undefined): Promise<number> {
  const top = await run(['git', 'rev-parse', '--show-toplevel'], process.cwd())
  const script = top.code === 0 ? cloneScript(top.stdout.trim()) : null
  if (!script) throw new Error('install-local runs in a clone of the devboard repo (github.com/mjarvis1997/devboard)')
  const proc = Bun.spawn(['bash', script, ...(ref ? [ref] : [])], { stdio: ['inherit', 'inherit', 'inherit'] })
  return proc.exited
}

export async function main(args: string[], deps: Deps = realDeps): Promise<number> {
  const [cmd, ...rest] = args
  switch (cmd) {
    case 'start':
      if (rest.length) break
      return start()
    case 'stop': {
      if (rest.length) break
      const { line, code } = await deps.stop(deps.config())
      ;(code === 0 ? deps.out : deps.err)(line)
      return code
    }
    case 'preview': {
      if (rest.length === 0) return preview(process.cwd())
      if (rest.length === 2 && rest[0] === '--root') return preview(resolve(rest[1]))
      break
    }
    case 'install-local':
      if (rest.length > 1) break
      return installLocal(rest[0])
    case 'rc': {
      const { profile, args } = takeProfileFlag(rest)
      const profiles = loadProfiles()
      const name = profile ?? (process.env.DEVBOARD_PROFILE || undefined)
      if (isSetUp()) return rc(deps.config(), repoRoot(), requireProfile(profiles, name), args)
      if (profiles) return rcProfile(pickProfile(profiles, name), args)
      const moved = movedProfiles()
      if (moved) throw new ConfigError(moved)
      if (profile !== undefined) throw new ConfigError(`no profiles file at ${profilesFile()}; see docs/devboard.md#profiles`)
      return offerSetup()
    }
    case 'shell':
      if (rest.length) break
      deps.out(SHELL_INIT)
      return 0
    case 'doctor': {
      if (rest.length) break
      const results = await doctor(deps.config(), deps.doctor())
      for (const line of formatResults(results)) deps.out(line)
      return results.some((r) => r.status === 'fail') ? 1 : 0
    }
    case 'init':
      return init(rest, deps)
    case 'config': {
      if (rest.length === 0) {
        deps.out(`file=${deps.configFile()}`)
        deps.out(JSON.stringify(deps.config(), null, 2))
        return 0
      }
      if (rest[0] === 'set') {
        if (rest.length !== 3) break
        return configSet(rest[1], rest[2], deps)
      }
      const raw = rest[0] === '--raw'
      const keys = raw ? rest.slice(1) : rest
      if (keys.length !== 1) break
      const v = configValue(deps.config(), keys[0])
      // Silent, so a caller can tell a missing or unset (null) key, such as an absent workflow, from a value.
      if (v === undefined || v === null) return 1
      deps.out(raw && typeof v === 'string' ? v : JSON.stringify(v))
      return 0
    }
    case 'serving': {
      if (rest.length) break
      const servers = deps.config().stations.servers
      if (!servers) {
        deps.err('devboard.json has no stations.servers')
        return 1
      }
      const holder = readStations({ testDb: null, servers }, undefined, deps.config().branchPrefix).servers?.holder
      if (holder) deps.out(servingLine(holder, servers.appPort, await deps.tailnet()))
      return 0
    }
    case 'link': {
      const plan = rest[0] === '--plan'
      const args = plan ? rest.slice(1) : rest
      if (args.length !== 1) break
      deps.out(linkLine(issueArg(args[0]), dashboardPort(deps.config()), await deps.tailnet(), plan))
      return 0
    }
    case 'board-options': {
      if (rest.length) break
      const current = parseBoardOptions((await deps.stdin()) ?? '')
      if (!current) break
      deps.out(JSON.stringify(planStatusOptions(current), null, 2))
      return 0
    }
    case 'status': {
      if (rest.length < 1 || rest.length > 2) break
      const issue = issueArg(rest[0])
      const tracker = deps.tracker()
      if (rest.length === 1) {
        if (!tracker.state) {
          deps.err(`the ${tracker.kind} tracker has no status to print`)
          return 1
        }
        deps.out((await tracker.state(issue)) ?? '')
        return 0
      }
      if (!tracker.move || !tracker.actions.has('move')) {
        deps.err(`the ${tracker.kind} tracker can't move issues`)
        return 1
      }
      const status = rest[1]
      if (!isStatus(status)) {
        deps.err(`unknown status "${status}"; one of: ${Object.values(STATUS).join(', ')}`)
        return 1
      }
      await tracker.move(issue, { field: 'Status', option: status })
      deps.out(`${issueRef(issue)} → ${status}`)
      return 0
    }
    case 'track': {
      if (rest.length !== 2) break
      const moment = rest[0]
      const issue = issueArg(rest[1])
      if (!isMoment(moment)) {
        deps.err(`unknown moment "${moment}"; one of: ${MOMENTS.join(', ')}`)
        return 1
      }
      const actions = deps.config().tracker[moment] ?? []
      // The config load already rejected actions the tracker can't run, so the methods are there when an action needs them.
      const t = actions.length ? deps.tracker() : null
      const results = await runMoment(moment, issue, actions, {
        move: (n, field, option) => t!.move!(n, { field, option }),
        comment: (n, body) => t!.comment!(n, body),
        assign: (n, login) => t!.assign!(n, login),
        username: deps.username(),
      })
      for (const r of results) (r.ok ? deps.out : deps.err)(r.line)
      // Action failures are reported, never fatal, so a skill carries on.
      return 0
    }
    case 'branch':
      if (rest[0] === 'work' && rest.length >= 3) {
        deps.out(workBranch(issueArg(rest[1]), rest.slice(2).join(' '), deps.config().branchPrefix))
        return 0
      }
      if (rest[0] === 'prefix' && rest.length === 1) {
        const f = deps.files()
        // A repo with no config still gets the default, so the skills work there; an invalid one still errors.
        deps.out(f.exists(f.committed) || f.exists(f.user) ? deps.config().branchPrefix : DEFAULT_BRANCH_PREFIX)
        return 0
      }
      break
    case 'approach-marker':
      if (rest.length) break
      deps.out(APPROACH_MARKER)
      return 0
    case 'plan':
      if (rest[0] === 'dir' && rest.length === 1) {
        deps.out(deps.plansDir())
        return 0
      }
      if (rest[0] === 'path' && rest.length === 2) {
        deps.out(planFile(deps.plansDir(), issueArg(rest[1])))
        return 0
      }
      break
    case 'plugin-dir': {
      if (rest.length) break
      const dir = deps.pluginDir()
      if (!dir) throw new Error('this devboard has no plugin folder; reinstall devboard')
      deps.out(dir)
      return 0
    }
    case 'version':
    case '--version':
    case '-v':
      if (rest.length) break
      deps.out(VERSION)
      return 0
    case 'help':
    case '--help':
    case '-h':
      deps.out(USAGE)
      return 0
  }
  throw new UsageError(USAGE)
}

// main with errors turned into exit codes: 2 and the usage for bad arguments, 1 for anything else.
export async function cli(args: string[], deps: Deps = realDeps): Promise<number> {
  try {
    return await main(args, deps)
  } catch (e) {
    deps.err(e instanceof Error ? e.message : String(e))
    return e instanceof UsageError ? 2 : 1
  }
}

if (import.meta.main) process.exit(await cli(process.argv.slice(2)))
