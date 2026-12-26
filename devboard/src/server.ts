// devboard: a dashboard on your machine for the ticket pipeline. See docs/server.md.
import { Hono, type Context } from 'hono'
import { getConnInfo } from 'hono/bun'
import { streamSSE } from 'hono/streaming'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { attention } from './attention'
import { Board } from './board'
import { findRepoRoot, forbidSingletons, originUrl, repoKey } from './config'
import { isIssueId, issueRef, type IssueId } from './issueId'
import { CLAIMING, assign, checkAssign, checkLaunch, claim, launch, launchFree, stop, stopFree, stopServing, tmuxSessions, type Check, type Verb } from './launch'
import { FREE_VERB, freeSessionName, nextFreeNumber } from './names'
import { openBrowser, openUnlessPage } from './open'
import { readPlan } from './plans'
import { activeProfile, runnerByName, runnerForStage } from './profiles'
import { nowPlaying, STATIONS } from './radio'
import { joinedFile, readJoined, writeJoined } from './joined'
import { openRepo, type Repo } from './repo'
import { onWorkReady, readReviews, writeReviews, type WorkReadyDeps } from './reviews'
import { sessionName } from './sessions'
import { dashboardPort, listenFailure, loadSettings } from './settings'
import type { PlanStep } from './stage'
import { isMoment } from './tracker'

export const LOGIN = process.env.GITHUB_USERNAME || null
const PORT = dashboardPort()
// So the sessions it launches and everything else in this process use the port it serves on.
process.env.DEVBOARD_PORT = String(PORT)
// Under Bun's idle timeout, so an idle SSE stream is never cut.
const HEARTBEAT_MS = 20_000
// How soon a page retries a dropped stream: keeps reconnects inside OPEN_WAIT_MS.
const RETRY_MS = 2000
const VERBS: Verb[] = ['plan', 'work', 'serve', 'refine', 'review']
const USAGE = 'expected { verb: plan|work|serve|refine|review, issue: string }'
const STOP_USAGE = 'expected { verb: plan|work|serve|refine|review, issue: string } or { verb: session, issue: <n> }'
const WEB_DIST = new URL('../web/dist', import.meta.url).pathname
// A preview exits this long after its last page closes, so a forgotten one stops polling GitHub.
const PREVIEW = process.env.DEVBOARD_PREVIEW === '1'
const PREVIEW_IDLE_MS = 30 * 60_000
let lastRequestAt = Date.now()
let openStreams = 0
// A page on this machine has connected since startup, so the browser need not be opened.
let localPageSeen = false

// Loopback and Tailscale (100.64.0.0/10, fd7a:115c:a1e0::/48) only: the server listens on
// 0.0.0.0 for the tailnet, and must not take launches from the rest of the LAN. Behind a forwarder
// on 127.0.0.1 every request is loopback, so the forwarder decides who gets in.
export function allowedAddress(addr: string | undefined): boolean {
  if (!addr) return false
  const v4 = addr.replace(/^::ffff:/, '')
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(v4)
  if (m) return m[1] === '127' || (m[1] === '100' && Number(m[2]) >= 64 && Number(m[2]) < 128)
  return addr === '::1' || addr.toLowerCase().startsWith('fd7a:115c:a1e0:')
}

export function isLoopback(addr: string | undefined): boolean {
  if (!addr) return false
  return addr === '::1' || /^127\.\d+\.\d+\.\d+$/.test(addr.replace(/^::ffff:/, ''))
}

async function body(c: Context): Promise<{ verb?: unknown; issue?: unknown; confirm?: unknown; args?: unknown; runner?: unknown }> {
  return c.req.json().catch(() => ({}))
}

// A positive integer is accepted too, for callers from before ids were strings.
function issueIdOf(v: unknown): IssueId | null {
  if (typeof v === 'number') return Number.isInteger(v) && v > 0 ? String(v) : null
  return isIssueId(v) ? v : null
}

// The verb and issue of a launch or stop.
export function target(verb: unknown, issue: unknown): { verb: Verb; issue: IssueId } | null {
  if (!VERBS.includes(verb as Verb)) return null
  const n = issueIdOf(issue)
  return n === null ? null : { verb: verb as Verb, issue: n }
}

// A free session's number from a stop: a positive integer, as a number or a string.
export function freeTarget(verb: unknown, issue: unknown): string | null {
  if (verb !== FREE_VERB) return null
  const n = typeof issue === 'number' ? String(issue) : issue
  return typeof n === 'string' && /^[1-9][0-9]*$/.test(n) ? n : null
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

// A session's hook event, from bin/devboard-hook.sh.
export function hook(b: Board, event: string, issue: string | undefined, verb: string | undefined, runner: string | undefined, payload: unknown) {
  if (b.registry.hook(event, isIssueId(issue) ? issue : null, verb ?? '', payload, new Date(), runner || null)) b.refresh()
}

type Started = { ok: true; session: string } | { ok: false; status: 409 | 500; error: string; confirm: boolean }

// The /api/launch checks against the board's current snapshot and live sessions.
async function checkSession(b: Board, v: Verb, n: IssueId, confirmed = false): Promise<Check> {
  const snap = b.getSnapshot()
  return checkLaunch(v, n, {
    prefix: b.repo.config.sessionPrefix,
    login: b.login,
    issue: snap.issues.find((i) => i.id === n),
    // Registry names cover a launch still starting, before tmux lists it.
    tmuxNames: [...(await tmuxSessions()), ...b.registry.live().map((s) => s.name)],
    sessions: b.registry.live(),
    canServe: snap.stations.servers !== null,
    servingIssue: snap.stations.servers?.holder?.issue ?? null,
  }, confirmed)
}

// Claims, clears the way, and launches a verb that passed checkSession.
async function runSession(b: Board, v: Verb, n: IssueId): Promise<Started> {
  const { repo, registry, login } = b
  const snap = b.getSnapshot()
  const issue = snap.issues.find((i) => i.id === n)
  const name = sessionName(repo.config.sessionPrefix, v, n)
  // The check let only an idle (finished) review through: the new one replaces it.
  const finished = v === 'review' ? registry.live().find((s) => s.name === name) : undefined
  // Until it is gone from tmux, a failure keeps it as it was, not adopted later as a review in progress.
  let replaced = !finished
  try {
    if (CLAIMING.includes(v) && issue && login) await claim(repo, issue, login)
    // Replacing another issue's stack (confirmed above): stop it whole, session and worktree too.
    const serving = snap.stations.servers?.holder
    if (v === 'serve' && serving && serving.issue !== n) await stopServing(repo, serving.root)
    // Starting before the stop, so a click meanwhile sees a review running and is refused.
    registry.starting(v, n, new Date(), runnerForStage(activeProfile(), v).type)
    b.refresh()
    // One that already exited in tmux, before the next reconcile, needs no stop.
    if (finished && (await tmuxSessions()).includes(name)) {
      await stop(repo, 'review', n).catch((e) => {
        throw new Error(`could not stop the finished review session: ${message(e)}`)
      })
    }
    replaced = true
    await launch(repo, v, n)
    registry.launched(name)
  } catch (e) {
    if (replaced) registry.remove(name)
    else registry.restore(finished!)
    b.refresh()
    return { ok: false, status: 500, error: message(e), confirm: false }
  }
  // Pick up the new assignee without waiting for the next tick.
  void b.pollGithub()
  return { ok: true, session: name }
}

// /api/launch: checks, then launches. See docs/server.md#launching-claims-and-release.
async function startSession(b: Board, v: Verb, n: IssueId, confirmed = false): Promise<Started> {
  const check = await checkSession(b, v, n, confirmed)
  if (!check.ok) return { ok: false, status: 409, error: check.reason, confirm: check.confirm ?? false }
  return runSession(b, v, n)
}

function workReady(b: Board): WorkReadyDeps {
  const file = join(b.repo.stateDir, 'devboard-reviews.json')
  return {
    mode: () => activeProfile()?.autoReview ?? 'off',
    poll: () => b.pollGithubFresh(),
    workPr: (n) => b.getSnapshot().issues.find((i) => i.id === n)?.workPr ?? null,
    check: (n) => checkSession(b, 'review', n),
    run: (n) => runSession(b, 'review', n),
    read: () => readReviews(file),
    write: (record) => writeReviews(file, record),
    log: (line) => console.error(`${b.repo.key}: ${line}`),
    now: () => new Date(),
  }
}

// An issue's local plan for the plan page: its markdown, when it last changed, and its steps.
export function planResponse(dir: string, param: string): { status: 200; body: { markdown: string; updatedAt: string; steps: PlanStep[] } } | { status: 400 | 404; body: { error: string } } {
  if (!isIssueId(param)) return { status: 400, body: { error: 'expected an issue id' } }
  const plan = readPlan(dir, param)
  if (!plan) return { status: 404, body: { error: `no plan for ${issueRef(param)} on this machine` } }
  return { status: 200, body: { markdown: plan.markdown, updatedAt: plan.updatedAt, steps: plan.summary.steps } }
}

type BoardEnv = { Variables: { board: Board } }

// The routes of one repo's board; each handler reads its Board from the context.
export function boardRoutes(): Hono<BoardEnv> {
  const r = new Hono<BoardEnv>()

  r.get('/api/state', (c) => c.json(c.get('board').getSnapshot()))

  r.get('/api/events', (c) => {
    if (isLoopback(getConnInfo(c).remote.address)) localPageSeen = true
    const b = c.get('board')
    return streamSSE(c, async (stream) => {
      const send = (s: unknown) => stream.writeSSE({ event: 'state', data: JSON.stringify(s) })
      await stream.writeSSE({ event: 'state', data: JSON.stringify(b.getSnapshot()), retry: RETRY_MS })
      const unsubscribe = b.subscribe((s) => void send(s))
      const heartbeat = setInterval(() => void stream.write(': ping\n\n'), HEARTBEAT_MS)
      openStreams++
      b.setViewers(b.getViewers() + 1)
      await new Promise<void>((resolve) => stream.onAbort(resolve))
      b.setViewers(b.getViewers() - 1)
      openStreams--
      lastRequestAt = Date.now()
      clearInterval(heartbeat)
      unsubscribe()
    })
  })

  r.post('/hooks/:event', async (c) => {
    hook(c.get('board'), c.req.param('event'), c.req.header('x-devboard-issue'), c.req.header('x-devboard-verb'), c.req.header('x-devboard-runner'), await c.req.json().catch(() => ({})))
    return c.text('ok')
  })

  r.post('/api/launch', async (c) => {
    const { verb, issue: rawIssue, confirm } = await body(c)
    const t = target(verb, rawIssue)
    if (!t) return c.json({ error: USAGE }, 400)
    const res = await startSession(c.get('board'), t.verb, t.issue, confirm === true)
    if (!res.ok) return c.json(res.status === 409 ? { error: res.error, confirm: res.confirm } : { error: res.error }, res.status)
    return c.json({ ok: true, session: res.session })
  })

  // A skill's devboard track tells the board its moment.
  r.post('/api/moment', async (c) => {
    const { moment, issue } = await c.req.json().catch(() => ({}))
    const n = issueIdOf(issue)
    if (typeof moment !== 'string' || !isMoment(moment) || n === null) return c.json({ error: 'expected { moment: <a tracker moment>, issue: <id> }' }, 400)
    if (moment !== 'work-ready') return c.json({ ok: true })
    try {
      const line = await onWorkReady(n, workReady(c.get('board')))
      return c.json(line ? { ok: true, line } : { ok: true })
    } catch (e) {
      return c.json({ error: message(e) }, 500)
    }
  })

  // A free session: no issue, no claim and no prompt, so none of /api/launch's checks apply.
  r.post('/api/session', async (c) => {
    const b = c.get('board')
    const { runner: runnerName } = await body(c)
    const runner = typeof runnerName === 'string' ? runnerByName(activeProfile(), runnerName) : null
    if (!runner) return c.json({ error: `expected { runner: <a runner name in the board's profile> }` }, 400)
    const prefix = b.repo.config.sessionPrefix
    // Registry names cover a launch still starting, before tmux lists it.
    const n = nextFreeNumber(prefix, [...(await tmuxSessions()), ...b.registry.live().map((s) => s.name)])
    const name = freeSessionName(prefix, n)
    try {
      b.registry.startingNamed(name, new Date(), runner.type)
      b.refresh()
      await launchFree(b.repo, n, runner)
      b.registry.launched(name)
    } catch (e) {
      b.registry.remove(name)
      b.refresh()
      return c.json({ error: message(e) }, 500)
    }
    return c.json({ ok: true, session: name })
  })

  r.post('/api/assign', async (c) => {
    const b = c.get('board')
    const n = issueIdOf((await body(c)).issue)
    if (n === null) return c.json({ error: 'usage: { issue: <id> }' }, 400)
    const check = checkAssign(n, { login: b.login, backlog: b.getSnapshot().backlog })
    if (!check.ok) return c.json({ error: check.reason }, 409)
    try {
      await assign(b.repo, n, b.login!)
    } catch (e) {
      return c.json({ error: message(e) }, 500)
    }
    // Move the issue out of Backlog and into To Do now rather than on the next tick.
    await b.pollGithub()
    return c.json({ ok: true })
  })

  r.post('/api/stop', async (c) => {
    const b = c.get('board')
    const { verb, issue } = await body(c)
    const free = freeTarget(verb, issue)
    const t = target(verb, issue)
    if (!t && free === null) return c.json({ error: STOP_USAGE }, 400)
    try {
      if (free !== null) await stopFree(b.repo, free)
      // A serve session has no stop of its own: stopping it stops serving.
      else if (t?.verb === 'serve') await stopServing(b.repo, b.getSnapshot().stations.servers?.holder?.root ?? null)
      else if (t) await stop(b.repo, t.verb, t.issue)
      await b.pollLocal()
    } catch (e) {
      return c.json({ error: message(e) }, 500)
    }
    return c.json({ ok: true })
  })

  r.post('/api/serve-stop', async (c) => {
    const b = c.get('board')
    if (!b.getSnapshot().stations.servers) return c.json({ error: 'no dev-servers station in devboard.json' }, 409)
    try {
      await stopServing(b.repo, b.getSnapshot().stations.servers?.holder?.root ?? null)
      await b.pollLocal()
    } catch (e) {
      return c.json({ error: message(e) }, 500)
    }
    return c.json({ ok: true })
  })

  // What a cat-room radio station is playing; only the known stations, so this is no open proxy.
  r.get('/api/radio/:station', async (c) => {
    const n = Number(c.req.param('station'))
    if (!Number.isInteger(n) || !STATIONS[n]) return c.json({ error: 'no such station' }, 404)
    return c.json({ now: await nowPlaying(n) })
  })

  r.get('/api/plan/:issue', (c) => {
    const res = planResponse(c.get('board').repo.plansDir, c.req.param('issue'))
    return c.json(res.body, res.status)
  })

  return r
}

// The joined repo whose checkout holds path (its root or a worktree under it), the deepest when roots nest; null when none does.
export function repoForPath(repos: { key: string; root: string }[], path: string): string | null {
  const holds = repos.filter((r) => path === r.root || path.startsWith(r.root.endsWith('/') ? r.root : `${r.root}/`))
  return holds.sort((a, b) => b.root.length - a.root.length)[0]?.key ?? null
}

export type RepoState = 'up' | 'failed' | 'gone'

interface Entry {
  key: string
  root: string
  state: RepoState
  error?: string
  board?: Board
  // false for a startup join that failed: shown, but not remembered.
  remember: boolean
}

// What /_devboard/repos lists for each joined repo.
export interface RepoRow {
  key: string
  name: string
  root: string
  state: RepoState
  error?: string
  attention: number
}

export type JoinResult = { ok: true; key: string; already: boolean } | { ok: false; status: 400 | 403 | 409; error: string }

// What the server reads from the machine, stubbed in tests.
export interface ServerDeps {
  port: number
  preview: boolean
  login: string | null
  profile: () => string | null
  // null: remember nothing (a preview).
  joinedFile: string | null
  open: (root: string) => Repo
  // The checkout's top-level folder, or null when the path is not in a git checkout.
  gitRoot: (path: string) => string | null
  keyOf: (root: string) => string
  exists: (path: string) => boolean
  remote: (c: Context) => string | undefined
  // Tests leave the boards' polls off.
  startBoards: boolean
}

// The board server: every joined repo's Board under /<owner>/<repo>/, and /_devboard/* for the CLI and the switcher. See docs/server.md.
export function createServer(deps: ServerDeps) {
  const entries = new Map<string, Entry>()
  let last: string | null = null

  function save() {
    if (!deps.joinedFile) return
    writeJoined(deps.joinedFile, { repos: [...entries.values()].filter((e) => e.remember).map(({ key, root }) => ({ key, root })), last })
  }

  function drop(key: string) {
    entries.get(key)?.board?.close()
    entries.delete(key)
  }

  // The checks a repo passes before it joins, in order; the message of the first it fails.
  function refusal(repo: Repo): string | null {
    for (const e of entries.values()) {
      if (e.key === repo.key && e.root !== repo.root) return `${repo.key} is already on the board from ${e.root}; remove it in the switcher first`
    }
    const prefix = repo.config.sessionPrefix
    const clash = [...entries.values()].find((e) => e.key !== repo.key && e.board?.repo.config.sessionPrefix === prefix)
    if (clash) return `sessionPrefix "${prefix}" is already used by ${clash.key} on this board; set a different "sessionPrefix" in this repo's devboard.json (two repos sharing one would adopt each other's tmux sessions)`
    return null
  }

  function add(repo: Repo) {
    drop(repo.key)
    const board = new Board(repo, { login: deps.login })
    entries.set(repo.key, { key: repo.key, root: repo.root, state: 'up', board, remember: true })
    if (deps.startBoards) board.start()
  }

  function joinRepo(path: string): JoinResult {
    if (!deps.exists(path)) return { ok: false, status: 409, error: `no such folder: ${path}` }
    const root = deps.gitRoot(path)
    if (!root) return { ok: false, status: 409, error: `not a git checkout: ${path}` }
    const current = [...entries.values()].find((e) => e.root === root && e.state === 'up')
    if (current) return { ok: true, key: current.key, already: true }
    let repo: Repo
    try {
      repo = deps.open(root)
    } catch (e) {
      return { ok: false, status: 409, error: message(e) }
    }
    const why = refusal(repo)
    if (why) return { ok: false, status: 409, error: why }
    add(repo)
    save()
    return { ok: true, key: repo.key, already: false }
  }

  // A startup join that failed shows in the switcher, so start can report it.
  function fail(path: string, error: string) {
    const root = deps.gitRoot(path) ?? path
    const key = deps.keyOf(root)
    if (entries.get(key)?.state === 'up') return
    entries.set(key, { key, root, state: 'failed', error, remember: false })
  }

  function remove(key: string): boolean {
    if (!entries.has(key)) return false
    drop(key)
    if (last === key) last = null
    save()
    return true
  }

  // Joins every remembered repo: a missing checkout shows as gone, one that fails to open as failed.
  function restore() {
    if (!deps.joinedFile) return
    const remembered = readJoined(deps.joinedFile)
    last = remembered.last
    for (const { key, root } of remembered.repos) {
      if (!deps.exists(root)) {
        entries.set(key, { key, root, state: 'gone', remember: true })
        continue
      }
      try {
        const repo = deps.open(root)
        const why = refusal(repo)
        if (why) entries.set(key, { key, root, state: 'failed', error: why, remember: true })
        else add(repo)
      } catch (e) {
        entries.set(key, { key, root, state: 'failed', error: message(e), remember: true })
      }
    }
  }

  function rows(): RepoRow[] {
    return [...entries.values()]
      .map((e) => ({ key: e.key, name: basename(e.root), root: e.root, state: e.state, ...(e.error ? { error: e.error } : {}), attention: e.board ? attention(e.board.getSnapshot()) : 0 }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key))
  }

  // Where / goes: the last-viewed repo, else the first that is up.
  function home(): string | null {
    const up = rows().filter((r) => r.state === 'up')
    return up.find((r) => r.key === last)?.key ?? up[0]?.key ?? null
  }

  const app = new Hono<BoardEnv>()

  app.use('*', async (c, next) => {
    if (!allowedAddress(deps.remote(c))) return c.text('forbidden', 403)
    lastRequestAt = Date.now()
    // A JSON body forces a CORS preflight, so another site's page cannot POST here.
    if (c.req.method === 'POST' && !c.req.header('content-type')?.startsWith('application/json')) {
      return c.json({ error: 'expected Content-Type: application/json' }, 415)
    }
    await next()
  })

  app.get('/_devboard/info', (c) => c.json({ profile: deps.profile(), port: deps.port, pid: process.pid, preview: deps.preview }))

  app.get('/_devboard/repos', (c) => c.json(rows()))

  // Names a path on this machine, so only the CLI here may join.
  app.post('/_devboard/join', async (c) => {
    if (!isLoopback(deps.remote(c))) return c.json({ error: 'repos join only from this machine (devboard start)' }, 403)
    const { root } = await c.req.json().catch(() => ({}))
    if (typeof root !== 'string' || root === '') return c.json({ error: 'expected { root: <checkout path> }' }, 400)
    const r = joinRepo(root)
    return r.ok ? c.json(r) : c.json({ error: r.error }, r.status)
  })

  app.post('/_devboard/remove', async (c) => {
    const { key } = await c.req.json().catch(() => ({}))
    if (typeof key !== 'string' || !remove(key)) return c.json({ error: `no repo ${key} on this board` }, 404)
    return c.json({ ok: true })
  })

  // From a session launched before hooks carried the repo, or a runner without DEVBOARD_REPO: routed by the session's cwd.
  app.post('/hooks/:event', async (c) => {
    const payload = await c.req.json().catch(() => ({}))
    const cwd = typeof payload?.cwd === 'string' ? payload.cwd : null
    const up = [...entries.values()].filter((e) => e.board)
    const key = cwd ? repoForPath(up, cwd) : null
    const board = key ? entries.get(key)?.board : undefined
    if (board) hook(board, c.req.param('event'), c.req.header('x-devboard-issue'), c.req.header('x-devboard-verb'), c.req.header('x-devboard-runner'), payload)
    return c.text('ok')
  })

  const withBoard = async (c: Context<BoardEnv>, next: () => Promise<void>) => {
    const key = `${c.req.param('owner')}/${c.req.param('repo')}`
    const board = entries.get(key)?.board
    if (!board) return c.json({ error: `no repo ${key} on this board`, joined: [...entries.keys()] }, 404)
    c.set('board', board)
    await next()
  }
  app.use('/:owner/:repo/api/*', withBoard)
  app.use('/:owner/:repo/hooks/*', withBoard)
  app.route('/:owner/:repo', boardRoutes())

  // The built page (web/dist): its files, index.html for a joined repo's pages, and / to a repo.
  app.get('*', async (c) => {
    const path = new URL(c.req.url).pathname
    if (path === '/') {
      const to = home()
      if (to) return c.redirect(`/${to}/`)
      const down = rows().map((r) => `${r.key} (${r.root}): ${r.error ?? r.state}`)
      if (down.length) return c.text(`No repo on this board is up: fix it, then run devboard start in its checkout.\n\n${down.join('\n')}`)
      return c.text('No repos on this board yet: run devboard start in a checkout.')
    }
    const file = Bun.file(join(WEB_DIST, path))
    if (!path.includes('..') && (await file.exists())) return new Response(file)
    const [owner, repo] = path.split('/').filter(Boolean)
    const key = `${owner}/${repo}`
    // A gone or failed repo has no board for the page to show.
    if (!repo || !entries.get(key)?.board) return c.redirect('/')
    if (last !== key) {
      last = key
      save()
    }
    const index = Bun.file(join(WEB_DIST, 'index.html'))
    if (await index.exists()) return new Response(index)
    return c.text('page not built: run bun run build in devboard/', 404)
  })

  return { app, join: joinRepo, fail, remove, restore, rows, home, entries }
}

if (import.meta.main) {
  // From here a missed singleton read throws instead of reading the wrong repo.
  forbidSingletons()
  const server = createServer({
    port: PORT,
    preview: PREVIEW,
    login: LOGIN,
    profile: () => {
      try {
        return activeProfile()?.name ?? null
      } catch {
        return null
      }
    },
    joinedFile: PREVIEW ? null : joinedFile(PORT),
    open: (root) => openRepo(root),
    gitRoot: (path) => {
      try {
        return findRepoRoot(path)
      } catch {
        return null
      }
    },
    keyOf: (root) => repoKey(originUrl(root), root),
    exists: existsSync,
    remote: (c) => getConnInfo(c).remote.address,
    startBoards: true,
  })
  // 0.0.0.0 by default so the tailnet can reach it; the middleware above limits who may.
  const host = loadSettings().host
  try {
    Bun.serve({ port: PORT, hostname: host, idleTimeout: 60, fetch: server.app.fetch })
  } catch (e) {
    if ((e as { code?: string }).code !== 'EADDRINUSE') throw e
    console.error(listenFailure(host, PORT))
    process.exit(1)
  }
  server.restore()
  const toJoin = process.env.DEVBOARD_JOIN
  let joined: string | null = null
  if (toJoin) {
    const r = server.join(toJoin)
    if (r.ok) joined = r.key
    else server.fail(toJoin, r.error)
  }
  console.log(`devboard on http://localhost:${PORT}${LOGIN ? ` as ${LOGIN}` : ' (GITHUB_USERNAME unset: launches disabled)'}, serving ${server.rows().map((r) => `${r.key} (${r.state})`).join(', ') || 'no repos yet'}`)
  if (process.env.DEVBOARD_OPEN === '1' && !PREVIEW && joined) {
    void openUnlessPage({ pageSeen: () => localPageSeen, open: () => openBrowser(`http://localhost:${PORT}/${joined}/`), sleep: Bun.sleep })
  }
  if (PREVIEW) {
    setInterval(() => {
      if (openStreams > 0 || Date.now() - lastRequestAt < PREVIEW_IDLE_MS) return
      console.log('preview idle for 30 minutes: exiting')
      process.exit(0)
    }, 60_000)
  }
}
