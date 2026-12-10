// devboard: a laptop-local dashboard for the ticket pipeline. See docs/devboard.md.
import { Hono, type Context } from 'hono'
import { getConnInfo } from 'hono/bun'
import { basename, join } from 'node:path'
import { boardsDir, registerBoard, unregisterBoard } from './boards'
import { config, dashboardPort, repoRoot } from './config'
import { streamSSE } from 'hono/streaming'
import { CLAIMING, checkLaunch, checkReady, claim, launch, markReady, release, stop, stopServing, tmuxSessions, type Verb } from './launch'
import { openBrowser, openUnlessPage } from './open'
import { nowPlaying, STATIONS } from './radio'
import { sessionName } from './sessions'
import type { PlanStep } from './stage'
import { readPlan } from './plans'
import { getSnapshot, LOGIN, PLANS_DIR, pollGithub, pollLocal, refresh, registry, startPolling, subscribe } from './state'

const PORT = dashboardPort(config())
// Under Bun's idle timeout, so an idle SSE stream is never cut.
const HEARTBEAT_MS = 20_000
// How soon a page retries a dropped stream: keeps reconnects inside OPEN_WAIT_MS.
const RETRY_MS = 2000
const VERBS: Verb[] = ['plan', 'work', 'serve', 'refine', 'promote', 'scout']
const ARGS_MAX = 200
const USAGE = 'expected { verb: plan|work|serve|refine|promote, issue: number } or { verb: scout, args?: string }'
const WEB_DIST = new URL('../web/dist', import.meta.url).pathname
// A preview exits this long after its last page closes, so a forgotten one stops polling GitHub.
const PREVIEW = process.env.DEVBOARD_PREVIEW === '1'
const PREVIEW_IDLE_MS = 30 * 60_000
let lastRequestAt = Date.now()
let openStreams = 0
// A page on the laptop has connected since startup, so the browser need not be opened.
let localPageSeen = false

// Loopback and Tailscale (100.64.0.0/10, fd7a:115c:a1e0::/48) only: the server listens on
// 0.0.0.0 for the tailnet, and must not take launches from the rest of the LAN.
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
  const issue = Number(c.req.header('x-devboard-issue') || NaN)
  const payload = await c.req.json().catch(() => ({}))
  if (registry.hook(c.req.param('event'), Number.isInteger(issue) ? issue : null, c.req.header('x-devboard-verb') ?? '', payload)) {
    refresh()
  }
  return c.text('ok')
})

async function body(c: Context): Promise<{ verb?: unknown; issue?: unknown; confirm?: unknown; args?: unknown }> {
  return c.req.json().catch(() => ({}))
}

function issueNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null
}

// The verb and issue of a launch or stop: scout takes no issue, every other verb needs one.
export function target(verb: unknown, issue: unknown): { verb: Verb; issue: number | null } | null {
  if (!VERBS.includes(verb as Verb)) return null
  if (verb === 'scout') return { verb, issue: null }
  const n = issueNumber(issue)
  return n === null ? null : { verb: verb as Verb, issue: n }
}

// The scout focus: one short line, typed into the session as part of /devboard:scout code.
export function scoutArgs(v: unknown): string | null {
  if (v === undefined || v === null) return ''
  if (typeof v !== 'string' || v.length > ARGS_MAX || /\p{Cc}/u.test(v)) return null
  return v.trim()
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

app.post('/api/launch', async (c) => {
  const { verb, issue: rawIssue, confirm, args: rawArgs } = await body(c)
  const t = target(verb, rawIssue)
  const args = scoutArgs(rawArgs)
  if (!t) return c.json({ error: USAGE }, 400)
  if (args === null) return c.json({ error: `args must be one line of at most ${ARGS_MAX} characters` }, 400)
  const { verb: v, issue: n } = t
  const snap = getSnapshot()
  const issue = snap.issues.find((i) => i.number === n)
  const check = checkLaunch(v, n, {
    login: LOGIN,
    issue,
    // Registry names cover a launch still starting, before tmux lists it.
    tmuxNames: [...(await tmuxSessions()), ...registry.live().map((s) => s.name)],
    sessions: registry.live(),
    canServe: snap.stations.servers !== null,
    servingIssue: snap.stations.servers?.holder?.issue ?? null,
    scoutReports: snap.scoutReports,
  }, confirm === true)
  if (!check.ok) return c.json({ error: check.reason, confirm: check.confirm ?? false }, 409)

  const name = sessionName(v, n)
  try {
    if (CLAIMING.includes(v) && issue && LOGIN) await claim(issue, LOGIN)
    // Replacing another issue's stack (confirmed above): stop it whole, session and worktree too.
    const serving = snap.stations.servers?.holder
    if (v === 'serve' && serving && serving.issue !== n) await stopServing(serving.root)
    registry.starting(v, n)
    refresh()
    await launch(v, n, args)
    registry.launched(name)
  } catch (e) {
    registry.remove(name)
    refresh()
    return c.json({ error: message(e) }, 500)
  }
  // Pick up the new assignee without waiting for the next tick.
  void pollGithub()
  return c.json({ ok: true, session: name })
})

app.post('/api/stop', async (c) => {
  const { verb, issue } = await body(c)
  const t = target(verb, issue)
  if (!t) return c.json({ error: USAGE }, 400)
  try {
    // A serve session has no stop of its own: stopping it stops serving.
    if (t.verb === 'serve') await stopServing(getSnapshot().stations.servers?.holder?.root ?? null)
    else await stop(t.verb, t.issue)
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

app.post('/api/release', async (c) => {
  const n = issueNumber((await body(c)).issue)
  const issue = getSnapshot().issues.find((i) => i.number === n)
  // Only this dashboard's own stale claims; another dev's claim is shown, never touched.
  if (!issue?.claimStale || !LOGIN) return c.json({ error: `#${n} is not a stale claim of yours` }, 409)
  try {
    await release(issue.number, LOGIN)
  } catch (e) {
    return c.json({ error: message(e) }, 500)
  }
  void pollGithub()
  return c.json({ ok: true })
})

app.post('/api/ready', async (c) => {
  const n = issueNumber((await body(c)).issue)
  if (n === null) return c.json({ error: 'issue must be an issue number' }, 400)
  const check = checkReady(getSnapshot().issues.find((i) => i.number === n), n)
  if (!check.ok) return c.json({ error: check.reason }, 409)
  try {
    await markReady(n)
  } catch (e) {
    return c.json({ error: message(e) }, 500)
  }
  void pollGithub()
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
  const n = Number(param)
  if (!Number.isInteger(n) || n <= 0) return { status: 400, body: { error: 'expected an issue number' } }
  const plan = readPlan(dir, n)
  if (!plan) return { status: 404, body: { error: `no plan for #${n} on this machine` } }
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
  // 0.0.0.0 so the tailnet can reach it; the middleware above limits who may.
  Bun.serve({ port: PORT, hostname: '0.0.0.0', idleTimeout: 60, fetch: app.fetch })
  console.log(`devboard on http://localhost:${PORT}${LOGIN ? ` as ${LOGIN}` : ' (GITHUB_USERNAME unset: launches disabled)'}`)
  if (!PREVIEW) {
    registerBoard(boardsDir(), { name: basename(repoRoot()), port: PORT, pid: process.pid })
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
