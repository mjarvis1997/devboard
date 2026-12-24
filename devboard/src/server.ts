// devboard: a dashboard on your machine for the ticket pipeline. See docs/server.md.
import { Hono, type Context } from 'hono'
import { getConnInfo } from 'hono/bun'
import { basename, join } from 'node:path'
import { boardsDir, bootTime, registerBoard, unregisterBoard } from './boards'
import { config, repoRoot, setupConfig, stateDir } from './config'
import { dashboardPort, listenFailure, loadSettings } from './settings'
import { streamSSE } from 'hono/streaming'
import { CLAIMING, assign, checkAssign, checkLaunch, claim, launch, launchFree, stop, stopFree, stopServing, tmuxSessions, type Check, type Verb } from './launch'
import { openBrowser, openUnlessPage } from './open'
import { nowPlaying, STATIONS } from './radio'
import { FREE_VERB, freeSessionName, nextFreeNumber } from './names'
import { activeProfile, runnerByName, runnerForStage, type AutoReview } from './profiles'
import { readReviews, shouldAutoReview, writeReviews } from './reviews'
import { isMoment } from './tracker'
import { sessionName } from './sessions'
import type { PlanStep } from './stage'
import { isIssueId, issueRef, type IssueId } from './issueId'
import { readPlan } from './plans'
import { getSnapshot, LOGIN, PLANS_DIR, pollGithub, pollLocal, refresh, registry, startPolling, subscribe } from './state'

setupConfig()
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

const app = new Hono()

app.use('*', async (c, next) => {
  if (!allowedAddress(getConnInfo(c).remote.address)) return c.text('forbidden', 403)
  lastRequestAt = Date.now()
  // A JSON body forces a CORS preflight, so another site's page cannot POST here.
  if (c.req.method === 'POST' && !c.req.header('content-type')?.startsWith('application/json')) {
    return c.json({ error: 'expected Content-Type: application/json' }, 415)
  }
  await next()
})

app.get('/api/state', (c) => c.json(getSnapshot()))

app.get('/api/events', (c) => {
  if (isLoopback(getConnInfo(c).remote.address)) localPageSeen = true
  return streamSSE(c, async (stream) => {
    const send = (s: unknown) => stream.writeSSE({ event: 'state', data: JSON.stringify(s) })
    await stream.writeSSE({ event: 'state', data: JSON.stringify(getSnapshot()), retry: RETRY_MS })
    const unsubscribe = subscribe((s) => void send(s))
    const heartbeat = setInterval(() => void stream.write(': ping\n\n'), HEARTBEAT_MS)
    openStreams++
    await new Promise<void>((resolve) => stream.onAbort(resolve))
    openStreams--
    lastRequestAt = Date.now()
    clearInterval(heartbeat)
    unsubscribe()
  })
})

app.post('/hooks/:event', async (c) => {
  const issue = c.req.header('x-devboard-issue')
  const payload = await c.req.json().catch(() => ({}))
  const runner = c.req.header('x-devboard-runner') || null
  if (registry.hook(c.req.param('event'), isIssueId(issue) ? issue : null, c.req.header('x-devboard-verb') ?? '', payload, new Date(), runner)) {
    refresh()
  }
  return c.text('ok')
})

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

type Started = { ok: true; session: string } | { ok: false; status: 409 | 500; error: string; confirm: boolean }

// The /api/launch checks against the current snapshot and live sessions.
async function checkSession(v: Verb, n: IssueId, confirmed = false): Promise<Check> {
  const snap = getSnapshot()
  return checkLaunch(v, n, {
    login: LOGIN,
    issue: snap.issues.find((i) => i.id === n),
    // Registry names cover a launch still starting, before tmux lists it.
    tmuxNames: [...(await tmuxSessions()), ...registry.live().map((s) => s.name)],
    sessions: registry.live(),
    canServe: snap.stations.servers !== null,
    servingIssue: snap.stations.servers?.holder?.issue ?? null,
  }, confirmed)
}

// Claims, clears the way, and launches a verb that passed checkSession.
async function runSession(v: Verb, n: IssueId): Promise<Started> {
  const snap = getSnapshot()
  const issue = snap.issues.find((i) => i.id === n)
  const name = sessionName(v, n)
  try {
    if (CLAIMING.includes(v) && issue && LOGIN) await claim(issue, LOGIN)
    // Replacing another issue's stack (confirmed above): stop it whole, session and worktree too.
    const serving = snap.stations.servers?.holder
    if (v === 'serve' && serving && serving.issue !== n) await stopServing(serving.root)
    // The check let only an idle (finished) review through: the new one replaces it.
    if (v === 'review' && registry.live().some((s) => s.name === name)) {
      await stop('review', n).catch(() => undefined)
      registry.remove(name)
    }
    registry.starting(v, n, new Date(), runnerForStage(activeProfile(), v).type)
    refresh()
    await launch(v, n)
    registry.launched(name)
  } catch (e) {
    registry.remove(name)
    refresh()
    return { ok: false, status: 500, error: message(e), confirm: false }
  }
  // Pick up the new assignee without waiting for the next tick.
  void pollGithub()
  return { ok: true, session: name }
}

// /api/launch: checks, then launches. See docs/server.md#launching-claims-and-release.
async function startSession(v: Verb, n: IssueId, confirmed = false): Promise<Started> {
  const check = await checkSession(v, n, confirmed)
  if (!check.ok) return { ok: false, status: 409, error: check.reason, confirm: check.confirm ?? false }
  return runSession(v, n)
}

app.post('/api/launch', async (c) => {
  const { verb, issue: rawIssue, confirm } = await body(c)
  const t = target(verb, rawIssue)
  if (!t) return c.json({ error: USAGE }, 400)
  const r = await startSession(t.verb, t.issue, confirm === true)
  if (!r.ok) return c.json(r.status === 409 ? { error: r.error, confirm: r.confirm } : { error: r.error }, r.status)
  return c.json({ ok: true, session: r.session })
})

const REVIEWS_FILE = join(stateDir(), 'devboard-reviews.json')

// What the board does with a skill's moment: on work-ready, the profile's autoReview. See docs/server.md#moments.
async function onWorkReady(n: IssueId): Promise<string | null> {
  let mode: AutoReview
  try {
    mode = activeProfile()?.autoReview ?? 'off'
  } catch {
    mode = 'off'
  }
  if (mode === 'off') return null
  const ref = issueRef(n)
  // So the PR's ready state is current; a paused poll keeps the last one.
  await pollGithub()
  const pr = getSnapshot().issues.find((i) => i.id === n)?.workPr
  const record = readReviews(REVIEWS_FILE)
  if (pr && !shouldAutoReview(mode, record, n, pr.number)) return `${ref} already reviewed once on PR #${pr.number} (autoReview once); no review started`
  const check = await checkSession('review', n)
  if (!check.ok || !pr) return `${check.ok ? `${ref} has no work PR` : check.reason}; no review started`
  writeReviews(REVIEWS_FILE, [...record.filter((r) => !(r.issue === n && r.pr === pr.number)), { issue: n, pr: pr.number, at: new Date().toISOString() }])
  // Launching waits for the harness, longer than the skill should wait on track.
  void runSession('review', n).then((r) => {
    if (r.ok) return
    console.error(`automatic review of ${ref} failed to start: ${r.error}`)
    // So once tries again on the next ready.
    writeReviews(REVIEWS_FILE, readReviews(REVIEWS_FILE).filter((x) => !(x.issue === n && x.pr === pr.number)))
  })
  return `${ref} review started (autoReview ${mode})`
}

// A skill's devboard track tells the board its moment.
app.post('/api/moment', async (c) => {
  const { moment, issue } = await c.req.json().catch(() => ({}))
  const n = issueIdOf(issue)
  if (typeof moment !== 'string' || !isMoment(moment) || n === null) return c.json({ error: 'expected { moment: <a tracker moment>, issue: <id> }' }, 400)
  if (moment !== 'work-ready') return c.json({ ok: true })
  try {
    const line = await onWorkReady(n)
    return c.json(line ? { ok: true, line } : { ok: true })
  } catch (e) {
    return c.json({ error: message(e) }, 500)
  }
})

// A free session: no issue, no claim and no prompt, so none of /api/launch's checks apply.
app.post('/api/session', async (c) => {
  const { runner: runnerName } = await body(c)
  const runner = typeof runnerName === 'string' ? runnerByName(activeProfile(), runnerName) : null
  if (!runner) return c.json({ error: `expected { runner: <a runner name in the board's profile> }` }, 400)
  // Registry names cover a launch still starting, before tmux lists it.
  const n = nextFreeNumber(config().sessionPrefix, [...(await tmuxSessions()), ...registry.live().map((s) => s.name)])
  const name = freeSessionName(config().sessionPrefix, n)
  try {
    registry.startingNamed(name, new Date(), runner.type)
    refresh()
    await launchFree(n, runner)
    registry.launched(name)
  } catch (e) {
    registry.remove(name)
    refresh()
    return c.json({ error: message(e) }, 500)
  }
  return c.json({ ok: true, session: name })
})

app.post('/api/assign', async (c) => {
  const n = issueIdOf((await body(c)).issue)
  if (n === null) return c.json({ error: 'usage: { issue: <id> }' }, 400)
  const check = checkAssign(n, { login: LOGIN, backlog: getSnapshot().backlog })
  if (!check.ok) return c.json({ error: check.reason }, 409)
  try {
    await assign(n, LOGIN!)
  } catch (e) {
    return c.json({ error: message(e) }, 500)
  }
  // Move the issue out of Backlog and into To Do now rather than on the next tick.
  await pollGithub()
  return c.json({ ok: true })
})

app.post('/api/stop', async (c) => {
  const { verb, issue } = await body(c)
  const free = freeTarget(verb, issue)
  const t = target(verb, issue)
  if (!t && free === null) return c.json({ error: STOP_USAGE }, 400)
  try {
    if (free !== null) await stopFree(free)
    // A serve session has no stop of its own: stopping it stops serving.
    else if (t?.verb === 'serve') await stopServing(getSnapshot().stations.servers?.holder?.root ?? null)
    else if (t) await stop(t.verb, t.issue)
    await pollLocal()
  } catch (e) {
    return c.json({ error: message(e) }, 500)
  }
  return c.json({ ok: true })
})

app.post('/api/serve-stop', async (c) => {
  if (!getSnapshot().stations.servers) return c.json({ error: 'no dev-servers station in devboard.json' }, 409)
  try {
    await stopServing(getSnapshot().stations.servers?.holder?.root ?? null)
    await pollLocal()
  } catch (e) {
    return c.json({ error: message(e) }, 500)
  }
  return c.json({ ok: true })
})

// What a cat-room radio station is playing; only the known stations, so this is no open proxy.
app.get('/api/radio/:station', async (c) => {
  const n = Number(c.req.param('station'))
  if (!Number.isInteger(n) || !STATIONS[n]) return c.json({ error: 'no such station' }, 404)
  return c.json({ now: await nowPlaying(n) })
})

// An issue's local plan for the plan page: its markdown, when it last changed, and its steps.
export function planResponse(dir: string, param: string): { status: 200; body: { markdown: string; updatedAt: string; steps: PlanStep[] } } | { status: 400 | 404; body: { error: string } } {
  if (!isIssueId(param)) return { status: 400, body: { error: 'expected an issue id' } }
  const plan = readPlan(dir, param)
  if (!plan) return { status: 404, body: { error: `no plan for ${issueRef(param)} on this machine` } }
  return { status: 200, body: { markdown: plan.markdown, updatedAt: plan.updatedAt, steps: plan.summary.steps } }
}

app.get('/api/plan/:issue', (c) => {
  const r = planResponse(PLANS_DIR, c.req.param('issue'))
  return c.json(r.body, r.status)
})

// The built page (web/dist); index.html for any other path.
app.get('*', async (c) => {
  const path = new URL(c.req.url).pathname
  const file = Bun.file(join(WEB_DIST, path.includes('..') ? 'index.html' : path))
  if (path !== '/' && (await file.exists())) return new Response(file)
  const index = Bun.file(join(WEB_DIST, 'index.html'))
  if (await index.exists()) return new Response(index)
  return c.text('page not built: run bun run build in devboard/', 404)
})

if (import.meta.main) {
  startPolling()
  // 0.0.0.0 by default so the tailnet can reach it; the middleware above limits who may.
  const host = loadSettings().host
  try {
    Bun.serve({ port: PORT, hostname: host, idleTimeout: 60, fetch: app.fetch })
  } catch (e) {
    if ((e as { code?: string }).code !== 'EADDRINUSE') throw e
    console.error(listenFailure(host, PORT))
    process.exit(1)
  }
  console.log(`devboard on http://localhost:${PORT}${LOGIN ? ` as ${LOGIN}` : ' (GITHUB_USERNAME unset: launches disabled)'}`)
  if (!PREVIEW) {
    registerBoard(boardsDir(), { name: basename(repoRoot()), port: PORT, pid: process.pid, boot: bootTime(), root: repoRoot() })
    process.on('exit', () => unregisterBoard(boardsDir(), PORT, process.pid))
    // A signal handler replaces the default exit, so each one exits itself.
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => process.exit())
  }
  if (process.env.DEVBOARD_OPEN === '1' && !PREVIEW) {
    void openUnlessPage({ pageSeen: () => localPageSeen, open: () => openBrowser(`http://localhost:${PORT}`), sleep: Bun.sleep })
  }
  if (PREVIEW) {
    setInterval(() => {
      if (openStreams > 0 || Date.now() - lastRequestAt < PREVIEW_IDLE_MS) return
      console.log('preview idle for 30 minutes: exiting')
      process.exit(0)
    }, 60_000)
  }
}
