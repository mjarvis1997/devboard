#!/usr/bin/env bun
// The devboard command. Run it from anywhere in a checkout; the board needs a devboard.json, the skills' commands don't. See docs/cli.md.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { CONFIG_FILE, config, ConfigError, DEFAULT_BRANCH_PREFIX, configCommitted, configFile, configKeys, defaultConfig, findRepoRoot, isConfigured, NoConfigError, originUrl, parseConfig, portMoved, rawConfig, repoKey, repoRoot, setupConfig, userConfigFile, type Config } from './config'
import { doctor, formatResults, type DoctorDeps } from './doctor'
import { run } from './exec'
import { devboardHome, leftBehind } from './home'
import { codeHost, HostError, hostsFor, issueTracker, type CodeHost, type IssueTracker, type ReviewComment } from './hosts'
import { isIssueId, issueRef, type IssueId } from './issueId'
import { pidAlive, readStations } from './locks'
import { openFlag } from './open'
import { activeProfile, loadProfiles, movedProfiles, pickProfile, profilesFile, requireProfile, takeProfileFlag, type Profile } from './profiles'
import { ensurePlansDir, planFile } from './plans'
import { isRefined, markRefined, refinedDir } from './refined'
import { pluginDir } from './plugin'
import { boardSession, isSetUp, launchBoard, offerSetup, printUrls, rc, rcProfile, serverOn, serverRefusal, serverRepos, stopBoard } from './rc'
import { SHELL_INIT } from './shell'
import { error, headline, hint, paintFor, plain, urlLines, type Paint } from './style'
import { dashboardPort, loadSettings, previewPort, remoteBase, settingsFile } from './settings'
import { APPROACH_MARKER, isStatus, planPath, STATUS, workBranch } from './traces'
import { isMoment, MOMENTS, runMoment } from './tracker'
import type { LockEntry } from './types'
import { addWorktree, removeWorktree, type Git } from './worktrees'
import { version as VERSION } from '../package.json'

const PKG = new URL('..', import.meta.url).pathname.replace(/\/$/, '')
const SERVER = join(PKG, 'src/server.ts')

// help's sections, everyday first; every command is listed.
const HELP_GROUPS: { title: string; lines: [string, string][] }[] = [
  {
    title: 'Everyday',
    lines: [
      ['start [--foreground]', 'add the checkout you are in to your board, starting the board server in tmux session devboard if it is not running (in this terminal with --foreground); the port from ~/.devboard/settings.json, default 20000'],
      ['stop', 'stop the board server, every repo on it; sessions and dev servers keep running'],
      ['rc [--no-devb] [claude args…]', 'add this repo to your board (unless --no-devb), then start Claude Code with Remote Control, both as your profile'],
      ['rc [--profile <name>] […]', 'as that ~/.devboard profile, not the default; without a devboard.json, a session with no board'],
      ['doctor', 'check this machine and repo are set up for the workflow, with the fix for each problem'],
      ['link [--plan] <issue>', 'print this repo\'s devboard URLs with the issue\'s card highlighted, or its plan page with --plan'],
      ['preview [--root <path>]', 'build this devboard and run it on the port after the board\'s for the checkout at <path> (default: here)'],
      ['help', 'print this list (also --help, -h)'],
    ],
  },
  {
    title: 'Setup',
    lines: [
      ['init --project <title> [--committed]', 'write this repo\'s per-user devboard.json (or the committed one) with every key at its default'],
      ['config', 'print the file the repo\'s config comes from, then the whole config as JSON'],
      ['config set <key> <value>', 'set one key in that file (value parsed as JSON when it parses, else a string), validated'],
      ['shell', 'print the _rc, _devboard, _check, and _reset shell helpers, for eval "$(devboard shell)"'],
      ['install-local [<ref>]', 'in a clone of the devboard repo, install devboard globally from origin/main or <ref>'],
      ['plugin-dir', 'print the folder of the plugin that comes with devboard, for CLAUDE_CODE_PLUGIN_DIRS'],
      ['version', 'print the installed devboard version (also --version, -v)'],
    ],
  },
  {
    title: 'Called by the skills',
    lines: [
      ['serving', 'print the served checkout, branch, issue, and app URLs; nothing when idle'],
      ['status <issue> [<status>]', `print the issue's project Status, or set it (${Object.values(STATUS).join(', ')})`],
      ['track <moment> <issue>', `run the tracker actions devboard.json maps to the moment (${MOMENTS.join(', ')})`],
      ['issue view <issue>', 'print the issue as JSON (id, title, body, url, state, labels, assignees, comments)'],
      ['issue create --title <t> [--label <l>] --body-file <f|->', 'file an issue; print id=<id> url=<url>'],
      ['issue edit <issue> --body-file <f|->', 'replace the issue\'s body'],
      ['issue comment <issue> --body-file <f|->', 'comment on the issue'],
      ['issue assign <issue> <login|me>', 'add an assignee'],
      ['issue close <issue> --reason completed|not-planned', 'close the issue'],
      ['issue labels', 'print the tracker\'s labels, one per line'],
      ['issue states', 'print the board\'s single-select fields and their options as JSON'],
      ['pr find <issue> [--open]', 'print the issue\'s newest work PR as JSON (number, url, state, draft, branch); nothing when none'],
      ['pr create --head <b> --title <t> --body-file <f|-> [--draft] [--base <b>]', 'open a PR (base main); print id=<pr> url=<url>'],
      ['pr ready <pr> [--undo]', 'mark the PR ready for review, or back to draft with --undo'],
      ['pr edit <pr> --body-file <f|->', 'replace the PR\'s body'],
      ['pr comment <pr> --body-file <f|->', 'comment on the PR'],
      ['pr feedback <pr>', 'print the PR\'s comments, reviews, and inline comments as JSON'],
      ['pr reply <pr> <comment-id> --body-file <f|->', 'reply to an inline review comment'],
      ['pr review <pr> --body-file <f|-> [--comments-file <f>]', 'post a comment review: the body as its summary, the file\'s JSON array as inline comments'],
      ['me', 'print your login on the tracker (the claim\'s "me")'],
      ['auth', 'print the accounts the tracker and code host act as; exit 1 with the fix when one can\'t'],
      ['branch work <issue> <title…>', 'print the work branch name, <branchPrefix><issue>-<slug>'],
      ['branch prefix', 'print the config\'s branchPrefix (claude/ without a devboard.json)'],
      ['approach-marker', 'print the line a plan\'s Decisions carries when the pick is given at work time'],
      ['plan dir', 'create this repo\'s per-user plan folder and print it'],
      ['plan path <issue>', 'print the issue\'s plan file in that folder'],
      ['worktree add <name> [<ref>]', 'fetch, add .devboard/worktrees/<name> detached at <ref> (origin\'s default branch), or reuse it; print its path'],
      ['worktree remove <name>', 'remove that worktree, even dirty, and prune'],
      ['config [--raw] <key>', 'print one value of the repo\'s config as JSON (a string raw with --raw), e.g. stations.servers.up'],
    ],
  },
]

// A command column of 30, or 57 for the long issue and pr forms; the usage on a bad argument is usage(plain).
export function usage(paint: Paint): string {
  const pad = (cmd: string) => (cmd.length <= 28 ? cmd.padEnd(30) : cmd.length <= 55 && /^(issue|pr) /.test(cmd) ? cmd.padEnd(57) : `${cmd}  `)
  const row = ([cmd, what]: [string, string]) => `  ${pad(cmd)}${what}`
  return ['usage: devboard <command>', ...HELP_GROUPS.flatMap((g) => ['', paint.bold(g.title), ...g.lines.map(row)])].join('\n')
}

export const USAGE = usage(plain)

export class UsageError extends Error {}

// What the helpers touch outside the process, stubbed in tests.
export interface Deps {
  tracker: () => IssueTracker
  code: () => CodeHost
  // The config, or the GitHub defaults when the repo has none.
  config: () => Config
  // The config of a repo that ran devboard init; throws without one. For the board and its commands.
  setupConfig: () => Config
  // Whether the repo has a config, committed or per-user.
  configured: () => boolean
  // Base URL for other devices, without a port; null when there is none.
  remote: () => Promise<string | null>
  out: (line: string) => void
  err: (line: string) => void
  // Color for out's lines, or err's with 'err': on at a terminal, unless NO_COLOR.
  paint: (to?: 'err') => Paint
  // Piped stdin, or null at a terminal.
  stdin: () => Promise<string | null>
  doctor: () => DoctorDeps
  // c: the checkout's config when it has one, to find a pre-0.51 board's session.
  stop: (c: Config | null) => Promise<{ line: string; code: number }>
  pluginDir: () => string | null
  // This repo's plan folder, created.
  plansDir: () => string
  // This repo's folder of refined markers on this machine; not created.
  refinedDir: () => string
  // The dev's login on the tracker: devboard me.
  me: () => Promise<string>
  // A --body-file that is not -.
  readFile: (path: string) => string
  // The file the loaded config came from; null on the GitHub defaults.
  configFile: () => string | null
  // The repo's two config locations and file access, for init and config set; never reads the config itself.
  files: () => ConfigFiles
  // git in the current directory, for the worktree commands.
  git: Git
  // The board this session was launched from (DEVBOARD_PORT), if any.
  boardPort: () => string | undefined
  // Tells that board a moment for the repo with this key; the line it answers with, or null. Never throws.
  notifyBoard: (port: string, key: string, moment: string, issue: IssueId) => Promise<string | null>
  // This repo's key on the board: the session's DEVBOARD_REPO, else the checkout's.
  repoKey: () => string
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
  code: codeHost,
  config,
  setupConfig,
  configured: isConfigured,
  remote: () => remoteBase(loadSettings()),
  out: (line) => console.log(line),
  err: (line) => console.error(line),
  paint: (to) => paintFor(to === 'err' ? process.stderr : process.stdout),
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
      port: { port: dashboardPort(), from: process.env.DEVBOARD_PORT ? 'DEVBOARD_PORT' : settingsFile(), host: loadSettings().host },
      server: async (port) => {
        const s = await serverOn(port)
        return s.state === 'server' ? { ...s, joined: (await serverRepos(port))?.length ?? 0 } : s
      },
      home: { dir: devboardHome(), old: leftBehind() },
      pluginDir: pluginDir(),
      configFile: isConfigured() ? { path: configFile()!, raw: rawConfig(), committed: configCommitted() } : null,
      hosts: hostsFor,
    }
  },
  stop: stopBoard,
  pluginDir,
  plansDir: () => ensurePlansDir(repoRoot()),
  refinedDir: () => refinedDir(repoRoot()),
  me: () => githubUsername(),
  readFile: (path) => readFileSync(path, 'utf8'),
  configFile,
  git: (args) => run(['git', ...args], process.cwd()),
  boardPort: () => process.env.DEVBOARD_PORT || undefined,
  notifyBoard,
  repoKey: () => process.env.DEVBOARD_REPO || repoKey(originUrl(repoRoot()), repoRoot()),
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

// The flags in rest that take a value, and the bare flags in bools; anything else starting with -- is a usage error.
export function parseFlags(rest: string[], values: string[], bools: string[] = []): { args: string[]; flags: Record<string, string>; on: Set<string> } {
  const args: string[] = []
  const flags: Record<string, string> = {}
  const on = new Set<string>()
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]
    if (values.includes(a)) {
      if (i + 1 >= rest.length || a in flags) throw new UsageError(USAGE)
      flags[a] = rest[++i]
    } else if (bools.includes(a)) on.add(a)
    else if (a.startsWith('--')) throw new UsageError(USAGE)
    else args.push(a)
  }
  return { args, flags, on }
}

// --body-file's text: stdin for -, else the file.
async function bodyFile(path: string | undefined, deps: Deps): Promise<string> {
  if (path === undefined) throw new UsageError(USAGE)
  if (path !== '-') return deps.readFile(path)
  const text = await deps.stdin()
  if (text === null) throw new UsageError('--body-file - reads the body from stdin, and nothing was piped')
  return text
}

// The tracker's or code host's method for an optional action; an unsupported HostError (exit 3) when it lacks it.
export function need<F>(host: { kind: string; actions: ReadonlySet<string> }, side: 'tracker' | 'code host', action: string, fn: F | undefined): F {
  if (!fn || !host.actions.has(action)) throw new HostError('unsupported', `the ${host.kind} ${side} can't ${action}`)
  return fn
}

// `devboard issue <verb>`: the tracker side of the skills. See docs/cli.md#issue-and-pr-commands.
async function issueCommand(rest: string[], deps: Deps): Promise<number> {
  const [verb, ...more] = rest
  const t = deps.tracker()
  const { args, flags } = parseFlags(more, ['--title', '--label', '--body-file', '--reason'])
  const one = () => {
    if (args.length !== 1) throw new UsageError(USAGE)
    return issueArg(args[0])
  }
  switch (verb) {
    case 'view': {
      const id = one()
      deps.out(JSON.stringify({ ...(await t.view(id)), refined: isRefined(deps.refinedDir(), id) }, null, 2))
      return 0
    }
    case 'create': {
      if (args.length || !flags['--title']) break
      const create = need(t, 'tracker', 'create', t.create)
      const body = await bodyFile(flags['--body-file'], deps)
      const { id, url } = await create.call(t, { title: flags['--title'], body, label: flags['--label'] })
      deps.out(`id=${id} url=${url}`)
      return 0
    }
    case 'edit': {
      const id = one()
      const edit = need(t, 'tracker', 'edit', t.edit)
      await edit.call(t, id, { body: await bodyFile(flags['--body-file'], deps) })
      deps.out(`${issueRef(id)} body updated`)
      return 0
    }
    case 'comment': {
      const id = one()
      const comment = need(t, 'tracker', 'comment', t.comment)
      await comment.call(t, id, await bodyFile(flags['--body-file'], deps))
      deps.out(`${issueRef(id)} commented`)
      return 0
    }
    case 'assign': {
      if (args.length !== 2) break
      const id = issueArg(args[0])
      const assign = need(t, 'tracker', 'assign', t.assign)
      const login = args[1] === 'me' ? await deps.me() : args[1]
      await assign.call(t, id, login)
      deps.out(`${issueRef(id)} assigned ${login}`)
      return 0
    }
    case 'close': {
      const id = one()
      const reason = flags['--reason']
      if (reason !== 'completed' && reason !== 'not-planned') break
      const close = need(t, 'tracker', 'close', t.close)
      await close.call(t, id, reason)
      deps.out(`${issueRef(id)} closed (${reason})`)
      return 0
    }
    case 'labels': {
      if (args.length) break
      const labels = need(t, 'tracker', 'labels', t.labels)
      for (const l of await labels.call(t)) deps.out(l)
      return 0
    }
    case 'states': {
      if (args.length) break
      if (!t.states) throw new HostError('unsupported', `the ${t.kind} tracker can't list its states`)
      deps.out(JSON.stringify(await t.states(), null, 2))
      return 0
    }
  }
  throw new UsageError(USAGE)
}

// --comments-file's JSON array, checked before anything is posted; a bad one exits 1.
export function parseReviewComments(text: string): ReviewComment[] {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('--comments-file must be a JSON array of { path, line, body } comments')
  }
  if (!Array.isArray(raw)) throw new Error('--comments-file must be a JSON array of { path, line, body } comments')
  const posInt = (v: unknown) => Number.isInteger(v) && (v as number) > 0
  return raw.map((c, i) => {
    const bad = (what: string) => new Error(`--comments-file: comment ${i} ${what}`)
    if (typeof c !== 'object' || c === null || Array.isArray(c)) throw bad('must be an object')
    for (const k of Object.keys(c)) if (!['path', 'line', 'side', 'startLine', 'body'].includes(k)) throw bad(`has an unknown key ${k}`)
    if (typeof c.path !== 'string' || !c.path) throw bad('needs a path')
    if (!posInt(c.line)) throw bad('needs a line (a positive integer)')
    if (typeof c.body !== 'string' || !c.body.trim()) throw bad('needs a body')
    if (c.side !== undefined && c.side !== 'LEFT' && c.side !== 'RIGHT') throw bad('side must be LEFT or RIGHT')
    if (c.startLine !== undefined && (!posInt(c.startLine) || c.startLine >= c.line)) throw bad('startLine must be a positive integer below line')
    return { path: c.path, line: c.line, ...(c.side ? { side: c.side } : {}), ...(c.startLine !== undefined ? { startLine: c.startLine } : {}), body: c.body }
  })
}

// `devboard pr <verb>`: the code host side of the skills. See docs/cli.md#issue-and-pr-commands.
async function prCommand(rest: string[], deps: Deps): Promise<number> {
  const [verb, ...more] = rest
  const h = deps.code()
  const { args, flags, on } = parseFlags(more, ['--head', '--base', '--title', '--body-file', '--comments-file'], ['--open', '--draft', '--undo'])
  const pr = (n = 1) => {
    if (args.length !== n || !args[0]) throw new UsageError(USAGE)
    return args[0]
  }
  const body = () => bodyFile(flags['--body-file'], deps)
  switch (verb) {
    case 'find': {
      const id = issueArg(pr())
      const found = await h.findWorkPull(deps.config().branchPrefix, id, { open: on.has('--open') })
      if (found) deps.out(JSON.stringify(found))
      return 0
    }
    case 'create': {
      if (args.length || !flags['--head'] || !flags['--title']) break
      const create = need(h, 'code host', 'create', h.createPull)
      const { id, url } = await create.call(h, { head: flags['--head'], base: flags['--base'] ?? 'main', title: flags['--title'], body: await body(), draft: on.has('--draft') })
      deps.out(`id=${id} url=${url}`)
      return 0
    }
    case 'ready': {
      const n = pr()
      const setDraft = need(h, 'code host', 'ready', h.setDraft)
      await setDraft.call(h, n, on.has('--undo'))
      deps.out(on.has('--undo') ? `${n} back to draft` : `${n} ready for review`)
      return 0
    }
    case 'edit': {
      const n = pr()
      const edit = need(h, 'code host', 'edit', h.editPull)
      await edit.call(h, n, { body: await body() })
      deps.out(`${n} body updated`)
      return 0
    }
    case 'comment': {
      const n = pr()
      const comment = need(h, 'code host', 'comment', h.commentPull)
      await comment.call(h, n, await body())
      deps.out(`${n} commented`)
      return 0
    }
    case 'feedback':
      deps.out(JSON.stringify(await h.feedback(pr()), null, 2))
      return 0
    case 'reply': {
      const n = pr(2)
      const reply = need(h, 'code host', 'reply', h.replyInline)
      await reply.call(h, n, args[1], await body())
      deps.out(`${n} replied to ${args[1]}`)
      return 0
    }
    case 'review': {
      const n = pr()
      const review = need(h, 'code host', 'review', h.reviewPull)
      // The body first, so a missing --body-file is a usage error before the comments are read.
      const text = await body()
      const comments = flags['--comments-file'] === undefined ? [] : parseReviewComments(await deps.readFile(flags['--comments-file']))
      await review.call(h, n, { body: text, comments })
      deps.out(`${n} reviewed (${comments.length} inline comment${comments.length === 1 ? '' : 's'})`)
      return 0
    }
  }
  throw new UsageError(USAGE)
}

// `devboard auth`: who each side acts as; exit 1 with the fix when one is not authenticated.
async function auth(deps: Deps): Promise<number> {
  const sides = [['issues', 'tracker', deps.tracker()], ['code', 'code host', deps.code()]] as const
  const line: string[] = []
  for (const [key, side, host] of sides) {
    try {
      line.push(`${key}=${host.kind} as ${await host.whoami()}`)
    } catch (e) {
      if (!(e instanceof HostError) || e.reason !== 'unauthenticated') throw e
      deps.err(`the ${host.kind} ${side} is not authenticated here: run inside _rc, or give gh a token (gh auth login, or GH_TOKEN)`)
      return 1
    }
  }
  deps.out(line.join(' '))
  return 0
}

function issueArg(arg: string | undefined): IssueId {
  if (!isIssueId(arg)) throw new UsageError(USAGE)
  return arg
}

// The server command line: under `op run` when the profile's secrets come from 1Password, else with its env
// file loaded by Bun, and under caffeinate when there is one so the machine stays awake for the sessions.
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
  const err = deps.paint('err')
  if (f.exists(target)) {
    deps.err(error(`${target} already exists; change it with devboard config set`, err))
    return 1
  }
  if (!committed && f.exists(f.committed)) {
    deps.err(error(`${f.committed} is committed and wins over a per-user file; change it with devboard config set`, err))
    return 1
  }
  f.write(target, JSON.stringify(defaultConfig(args[1]), null, 2) + '\n')
  const out = deps.paint()
  deps.out(`Wrote ${out.bold(target)}`)
  deps.out(out.dim('Change it with devboard config set; check it with devboard doctor'))
  return 0
}

// `devboard config set`: one dotted key in the file the config comes from, validated before it is written.
function configSet(key: string, value: string, deps: Deps): number {
  if (key === 'port') {
    let n: unknown = value
    try {
      n = JSON.parse(value)
    } catch {}
    deps.err(`port is no longer read from ${CONFIG_FILE}: ${portMoved(n)}`)
    return 1
  }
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

// One line of key=value fields, for skills to read; remote= only with a remote base URL.
export function servingLine(holder: LockEntry, appPort: number, remote: string | null): string {
  const fields = [
    `worktree=${holder.root ?? ''}`,
    `branch=${holder.branch ?? ''}`,
    `issue=${holder.issue ?? ''}`,
    `app=http://localhost:${appPort}`,
    ...(remote ? [`remote=${remote}:${appPort}`] : []),
  ]
  return fields.join(' ')
}

// The page highlights the card named by the hash, or with `plan` the issue's plan page; remote= only with a remote base URL.
// key is the repo's prefix on the board server.
export function linkLine(issue: IssueId, port: number, remote: string | null, key: string, plan = false): string {
  const path = `/${key}${plan ? planPath(issue) : `/#${encodeURIComponent(issue)}`}`
  return [`local=http://localhost:${port}${path}`, ...(remote ? [`remote=${remote}:${port}${path}`] : [])].join(' ')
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
// with the profile's token. Falls back to the code host's own login for you, if it has one.
async function githubUsername(): Promise<string> {
  if (process.env.GITHUB_USERNAME) return process.env.GITHUB_USERNAME
  const login = await codeHost().devLogin?.()
  if (!login) throw new Error('set GITHUB_USERNAME to your GitHub username (e.g. in ~/.zshrc); see docs/install.md')
  return login
}

const boardHeadline = (root: string, me: string, profile: Profile, p: Paint) => headline([`devboard for ${root}`, `as ${me}`, `profile "${profile.name}"`], p)

// See docs/cli.md#start.
async function start(foreground: boolean): Promise<number> {
  setupConfig()
  const root = repoRoot()
  const profile = requireProfile(loadProfiles(), process.env.DEVBOARD_PROFILE || undefined)
  const port = dashboardPort()
  if (foreground) return startForeground(root, profile, port)
  const session = boardSession(port)
  const out = paintFor(process.stdout)
  const err = paintFor(process.stderr)
  if (!Bun.which('tmux')) {
    console.error(error('tmux not found: install it, or run devboard start --foreground', err))
    return 1
  }
  // Checked here rather than in the tmux session, so errors show where you typed.
  const r = await launchBoard(root, port, profile, async () => {
    const me = await githubUsername()
    await buildPageIfStale()
    console.log(boardHeadline(root, me, profile, out))
    return { ...process.env, GITHUB_USERNAME: me }
  })
  if ('why' in r) {
    console.error(error(r.why, err))
    return 1
  }
  if (r.state === 'joined') console.log(out.dim(`joined the board on port ${port}`))
  if (r.state === 'already') console.log(out.dim(`devboard is already serving ${root} on port ${port}`))
  await printUrls(port, r.key, out)
  console.log(hint(`stop it with devboard stop · watch it with tmux attach -t ${session}`, out))
  return 0
}

async function startForeground(root: string, profile: Profile, portNumber: number): Promise<number> {
  const port = String(portNumber)
  // Before the server binds, so a taken port is explained rather than EADDRINUSE.
  const s = await serverOn(portNumber)
  if (s.state !== 'none') {
    const why = serverRefusal(s, portNumber, profile.name) ?? `a devboard server is already on port ${port}: devboard start, without --foreground, adds this repo to it`
    console.error(error(why, paintFor(process.stderr)))
    return 1
  }
  const me = await githubUsername()
  await buildPageIfStale()
  const out = paintFor(process.stdout)
  console.log(boardHeadline(root, me, profile, out))
  await printUrls(portNumber, repoKey(originUrl(root), root), out)
  const proc = Bun.spawn(serverCommand(profile, (cmd) => Bun.which(cmd) !== null), {
    cwd: root,
    // DEVBOARD_PROFILE, so the sessions the server launches use this profile's env file and Claude args.
    env: { ...process.env, GITHUB_USERNAME: me, DEVBOARD_PORT: port, DEVBOARD_PROFILE: profile.name, DEVBOARD_OPEN: openFlag(process.env), DEVBOARD_JOIN: root },
    stdio: ['inherit', 'inherit', 'inherit'],
  })
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => proc.kill(sig))
  return proc.exited
}

// A branch's devboard beside your own: its own sessions file, the same locks and tmux sessions, and no
// op run or caffeinate, since it inherits the profile's env from the session or shell that starts it.
async function preview(root: string): Promise<number> {
  process.chdir(root)
  // Fail on a bad or missing devboard.json before building.
  setupConfig()
  const profile = activeProfile()
  const port = String(previewPort())
  await buildPage()
  const remote = await remoteBase(loadSettings())
  const out = paintFor(process.stdout)
  const top = repoRoot()
  console.log(headline([`devboard preview of ${PKG}`, `for ${top}`], out))
  for (const line of urlLines(Number(port), remote, out, `/${repoKey(originUrl(top), top)}/`)) console.log(line)
  const envFile = profile?.envFile && profile.secrets === 'none' ? [`--env-file=${profile.envFile}`] : []
  // The same server with this one repo, remembering nothing.
  const proc = Bun.spawn(['bun', ...envFile, 'run', SERVER], {
    cwd: top,
    env: { ...process.env, DEVBOARD_PORT: port, DEVBOARD_PREVIEW: '1', DEVBOARD_OPEN: '0', DEVBOARD_JOIN: top },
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

// See docs/install.md#installing-from-the-repo.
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
    case 'start': {
      const { args, on } = parseFlags(rest, [], ['--foreground'])
      if (args.length) break
      return start(on.has('--foreground'))
    }
    case 'stop': {
      if (rest.length) break
      // Its config, only to find a pre-0.51 board's session; the server itself is every repo's.
      let c: Config | null = null
      try {
        c = deps.config()
      } catch {}
      const { line, code } = await deps.stop(c)
      if (code !== 0) deps.err(error(line, deps.paint('err')))
      else deps.out(line.startsWith('Stopped') ? deps.paint().bold(line) : deps.paint().dim(line))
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
      if (isSetUp()) return rc(deps.setupConfig(), repoRoot(), requireProfile(profiles, name), args)
      if (profiles) return rcProfile(pickProfile(profiles, name), args)
      const moved = movedProfiles()
      if (moved) throw new ConfigError(moved)
      if (profile !== undefined) throw new ConfigError(`no profiles file at ${profilesFile()}; see docs/configuration.md#profiles`)
      return offerSetup()
    }
    case 'shell':
      if (rest.length) break
      deps.out(SHELL_INIT)
      return 0
    case 'doctor': {
      if (rest.length) break
      const results = await doctor(deps.config(), deps.doctor())
      for (const line of formatResults(results, deps.paint())) deps.out(line)
      return results.some((r) => r.status === 'fail') ? 1 : 0
    }
    case 'init':
      return init(rest, deps)
    case 'config': {
      if (rest.length === 0) {
        const c = deps.config()
        const file = deps.configFile()
        deps.out(deps.paint().bold(file ? `Config from ${file}` : 'Config: GitHub defaults, no devboard.json'))
        deps.out(JSON.stringify(c, null, 2))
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
      // Silent, so a caller can tell a missing or unset (null) key, such as an off station, from a value.
      if (v === undefined || v === null) return 1
      deps.out(raw && typeof v === 'string' ? v : JSON.stringify(v))
      return 0
    }
    case 'serving': {
      if (rest.length) break
      const c = deps.setupConfig()
      const servers = c.stations.servers
      if (!servers) {
        deps.err('devboard.json has no stations.servers')
        return 1
      }
      const holder = readStations({ testDb: null, servers }, pidAlive, c.branchPrefix).servers?.holder
      if (holder) deps.out(servingLine(holder, servers.appPort, await deps.remote()))
      return 0
    }
    case 'link': {
      const plan = rest[0] === '--plan'
      const args = plan ? rest.slice(1) : rest
      if (args.length !== 1) break
      deps.setupConfig()
      deps.out(linkLine(issueArg(args[0]), dashboardPort(), await deps.remote(), deps.repoKey(), plan))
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
      // Local state, so recorded in any repo and whatever the tracker maps.
      if (moment === 'refined') {
        try {
          markRefined(deps.refinedDir(), issue)
          deps.out(`${issueRef(issue)} refined: recorded on this machine`)
        } catch (e) {
          deps.err(`${issueRef(issue)} refined: recording on this machine failed: ${(e as Error).message}`)
        }
      }
      if (!deps.configured()) {
        deps.out('no board set up for this repo; nothing tracked (devboard init sets one up)')
        return 0
      }
      const actions = deps.config().tracker[moment] ?? []
      // The config load already rejected actions the tracker can't run, so the methods are there when an action needs them.
      const t = actions.length ? deps.tracker() : null
      const results = await runMoment(moment, issue, actions, {
        move: (n, field, option) => t!.move!(n, { field, option }),
        comment: (n, body) => t!.comment!(n, body),
        assign: (n, login) => t!.assign!(n, login),
        // Resolved only when an action assigns "me", so other moments never look it up.
        username: actions.some((a) => 'assign' in a && a.assign === 'me') ? await deps.me().catch(() => undefined) : undefined,
      })
      for (const r of results) (r.ok ? deps.out : deps.err)(r.line)
      const port = deps.boardPort()
      const line = port ? await deps.notifyBoard(port, deps.repoKey(), moment, issue) : null
      if (line) deps.out(line)
      // Action failures are reported, never fatal, so a skill carries on.
      return 0
    }
    case 'issue':
      return issueCommand(rest, deps)
    case 'pr':
      return prCommand(rest, deps)
    case 'me':
      if (rest.length) break
      deps.out(await deps.me())
      return 0
    case 'auth':
      if (rest.length) break
      return auth(deps)
    case 'branch':
      if (rest[0] === 'work' && rest.length >= 3) {
        deps.out(workBranch(issueArg(rest[1]), rest.slice(2).join(' '), branchPrefix(deps)))
        return 0
      }
      if (rest[0] === 'prefix' && rest.length === 1) {
        deps.out(branchPrefix(deps))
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
    case 'worktree':
      if (rest[0] === 'add' && (rest.length === 2 || rest.length === 3)) {
        deps.out(await addWorktree(deps.git, rest[1], rest[2]))
        return 0
      }
      if (rest[0] === 'remove' && rest.length === 2) {
        deps.out(await removeWorktree(deps.git, rest[1]))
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
      deps.out(usage(deps.paint()))
      return 0
  }
  throw new UsageError(USAGE)
}

// Off GitHub with no config there are no defaults, but branch names still get the default prefix; an invalid config still errors.
function branchPrefix(deps: Deps): string {
  try {
    return deps.config().branchPrefix
  } catch (e) {
    if (e instanceof NoConfigError) return DEFAULT_BRANCH_PREFIX
    throw e
  }
}

// Best-effort: no board, a slow one, or an error answer prints nothing. Long enough for the board to re-poll GitHub.
export async function notifyBoard(port: string, key: string, moment: string, issue: IssueId, timeoutMs = 10_000): Promise<string | null> {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/${key}/api/moment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ moment, issue }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const body = (await r.json()) as { line?: unknown }
    return r.ok && typeof body.line === 'string' ? body.line : null
  } catch {
    return null
  }
}

// main with errors turned into exit codes: 2 and the usage for bad arguments, 3 for an action the tracker or code host can't do, 1 for anything else.
export async function cli(args: string[], deps: Deps = realDeps): Promise<number> {
  try {
    return await main(args, deps)
  } catch (e) {
    deps.err(e instanceof Error ? e.message : String(e))
    if (e instanceof UsageError) return 2
    return e instanceof HostError && e.reason === 'unsupported' ? 3 : 1
  }
}

if (import.meta.main) process.exit(await cli(process.argv.slice(2)))
