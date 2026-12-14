// The devboard page: waiting-on-you strip beside one stations & sessions panel, pipeline columns, teammates, recently completed, backlog.
// What each part means: docs/devboard.md.
import type { LockEntry, RateLimit, Snapshot, Stage } from '../../src/types'
import { issueRef } from '../../src/issueId'
import { waitingRows } from '../../src/waiting'
import { Actions, JoinButton, STOP_SERVING, sessionActions, sessionLabel, sessionTone } from './actions'
import { ActivityButton } from './Activity'
import { Card, Labels, Link, ago } from './Card'
import { servedAppUrl } from './servedApp'
import { Switcher } from './Switcher'
import { joinable, Runners } from './runners'
import { CARD, ICON_BUTTON, PANEL, STAGE_TONE } from './ui'
import { useBoard } from './useBoard'
import { WaitingGroups } from './Waiting'

// Each lane lists your issues in its stages; teammates' issues are in Teammates.
const LANES: Stage[] = ['todo', 'planning', 'plan_review', 'working', 'work_review']

// Rows are grouped under their owner: your sessions are yours; a review belongs to the issue's first assignee.
function WaitingStrip({ board }: { board: Snapshot }) {
  const rows = waitingRows(board)
  return (
    <section className="h-full rounded-2xl bg-[#1c1917] p-4 ring-1 ring-amber-400/40">
      <h2 className="text-base font-bold text-amber-300">
        {rows.length === 0 ? 'Nothing is waiting on you.' : `${rows.length} ${rows.length === 1 ? 'thing' : 'things'} waiting on you`}
      </h2>
      {rows.length > 0 && <WaitingGroups board={board} rows={rows} />}
    </section>
  )
}

// A page section that folds behind its heading's caret; `open` is only the initial state.
function Collapsible({ title, count, open, children }: { title: string; count: number; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group">
      <summary className="mb-3 flex cursor-pointer list-none items-center gap-2 text-base font-semibold text-zinc-100 select-none [&::-webkit-details-marker]:hidden">
        <svg viewBox="0 0 12 12" className="h-3 w-3 text-zinc-500 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M4.5 2.5 L8 6 L4.5 9.5" />
        </svg>
        {title}
        <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-medium text-zinc-400">{count}</span>
      </summary>
      {children}
    </details>
  )
}

function Pipeline({ board }: { board: Snapshot }) {
  const servingIssue = board.stations.servers?.holder?.issue ?? null
  const live = board.sessions.filter((s) => s.state !== 'ended')
  const mine = board.issues.filter((i) => !i.teammate)
  const count = mine.filter((i) => LANES.includes(i.stage)).length
  return (
    <Collapsible title="Pipeline" count={count} open>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
        {LANES.map((stage) => {
          const tone = STAGE_TONE[stage]
          const issues = mine.filter((i) => i.stage === stage)
          return (
            <div key={stage} className="flex min-w-0 flex-col gap-2.5">
              <h3 className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${tone.pill}`}>
                <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
                {tone.label}
                <span className="ml-auto text-zinc-400 tabular-nums">{issues.length}</span>
              </h3>
              {issues.length === 0 ? (
                <p className="rounded-xl border border-dashed border-zinc-800 py-4 text-center text-xs text-zinc-600">Nothing here</p>
              ) : (
                issues.map((i) => (
                  <Card key={i.id} issue={i} live={live.filter((s) => s.issue === i.id)} servingIssue={servingIssue} canServe={board.stations.servers !== null} />
                ))
              )}
            </div>
          )
        })}
      </div>
    </Collapsible>
  )
}

// Open issues assigned only to other devs (BoardIssue.teammate).
function Teammates({ board }: { board: Snapshot }) {
  const servingIssue = board.stations.servers?.holder?.issue ?? null
  const live = board.sessions.filter((s) => s.state !== 'ended')
  const theirs = board.issues.filter((i) => i.teammate)
  return (
    <Collapsible title="Teammates" count={theirs.length} open>
      {theirs.length === 0 ? (
        <p className="text-sm text-zinc-500">No teammates' issues on the board.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {theirs.map((i) => (
            <Card key={i.id} issue={i} live={live.filter((s) => s.issue === i.id)} servingIssue={servingIssue} canServe={board.stations.servers !== null} />
          ))}
        </div>
      )}
    </Collapsible>
  )
}

// The server sends only the latest done issues (RECENT_DONE in src/state.ts), newest first.
function RecentlyCompleted({ board }: { board: Snapshot }) {
  const servingIssue = board.stations.servers?.holder?.issue ?? null
  const live = board.sessions.filter((s) => s.state !== 'ended')
  const done = board.issues.filter((i) => i.stage === 'done')
  return (
    <Collapsible title="Recently completed" count={done.length} open>
      {done.length === 0 ? (
        <p className="text-sm text-zinc-500">Nothing completed yet.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {done.map((i) => (
            <Card key={i.id} issue={i} live={live.filter((s) => s.issue === i.id)} servingIssue={servingIssue} canServe={board.stations.servers !== null} />
          ))}
        </div>
      )}
    </Collapsible>
  )
}

// Open unassigned issues: Assign to me claims one, and it moves into your To Do lane.
function Backlog({ board }: { board: Snapshot }) {
  const backlog = board.backlog
  return (
    <Collapsible title="Backlog" count={backlog.length} open={backlog.length > 0}>
      {backlog.length === 0 ? (
        <p className="text-sm text-zinc-500">No unassigned open issues.</p>
      ) : (
        <>
          {!board.login && <p className="mb-3 text-sm text-zinc-400">Launches and assigning need GITHUB_USERNAME: start the board with devboard start.</p>}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {backlog.map((i) => {
              const assign = {
                label: 'Assign to me',
                path: '/api/assign',
                body: { issue: i.id },
                hint: 'Assign this issue to you on GitHub; it moves into your To Do lane',
              }
              return (
                <div key={i.id} className={CARD}>
                  <a href={i.url} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-zinc-400 tabular-nums hover:underline">
                    {issueRef(i.id)}
                  </a>
                  <p className="mt-1 text-sm leading-snug font-medium break-words text-zinc-50">{i.title}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    <Labels labels={i.labels} />
                    <span className="text-xs text-zinc-500">{ago(i.updatedAt)}</span>
                  </div>
                  {board.login && <Actions actions={[assign]} />}
                </div>
              )
            })}
          </div>
        </>
      )}
    </Collapsible>
  )
}

function Holder({ entry }: { entry: LockEntry }) {
  return (
    <span>
      {entry.issue !== null ? <span className="font-semibold">{issueRef(entry.issue)}</span> : <span className="italic">someone's terminal</span>}{' '}
      <span className="text-zinc-400">
        {entry.branch} · since {entry.since}
      </span>
    </span>
  )
}

const SUB = 'text-[11px] font-semibold tracking-wide text-zinc-500 uppercase'

// One top-row panel: the stations devboard.json configures (none: just the sessions), then the session list.
function StationsAndSessions({ board }: { board: Snapshot }) {
  const { testdb, servers } = board.stations
  const hasStations = testdb !== null || servers !== null
  const appUrl = board.appPort === null ? null : servedAppUrl(board.appPort)
  const servingIssue = servers?.holder?.issue ?? null
  return (
    <section className={`${PANEL} min-w-0 text-sm`}>
      <h2 className="mb-3 text-base font-semibold text-zinc-100">{hasStations ? 'Stations & sessions' : 'Sessions'}</h2>
      {hasStations && (
        <div className="mb-3 space-y-2.5 border-b border-zinc-800 pb-3">
          {testdb && (
            <div>
              <h3 className={SUB}>Test DB</h3>
              <p className="mt-0.5">{testdb.holder ? <Holder entry={testdb.holder} /> : <span className="text-zinc-500">free</span>}</p>
              {testdb.waiters.length > 0 && (
                <ol className="mt-1 list-decimal pl-5 text-zinc-300">
                  {testdb.waiters.map((w) => (
                    <li key={w.pid}>
                      <Holder entry={w} />
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
          {servers && (
            <div>
              <h3 className={SUB}>Dev servers</h3>
              {servers.holder ? (
                <>
                  <p className="mt-0.5">
                    serving <Holder entry={servers.holder} />
                    {appUrl && (
                      <>
                        {' '}
                        · <Link href={appUrl}>{appUrl}</Link>
                      </>
                    )}
                  </p>
                  <Actions actions={[STOP_SERVING]} />
                </>
              ) : (
                <p className="mt-0.5 text-zinc-500">not serving</p>
              )}
            </div>
          )}
        </div>
      )}
      {hasStations && <h3 className={`${SUB} mb-1.5`}>Sessions</h3>}
      {board.sessions.length === 0 && <p className="text-zinc-500">No sessions.</p>}
      <ul className="space-y-3">
        {board.sessions.map((s) => {
          const issue = board.issues.find((i) => i.id === s.issue)
          return (
            <li key={s.name} className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className={`text-[10px] ${sessionTone(s)}`}>●</span>
                <code className="text-xs text-zinc-200">{s.name}</code>
                <span className={`text-xs ${sessionTone(s)}`}>{sessionLabel(s, issue, servingIssue)}</span>
              </div>
              <p className="mt-0.5 pl-4 text-xs text-zinc-500">
                {s.lastEvent ?? 'no events yet'} {ago(s.lastEventAt)}
              </p>
              <div className="pl-4">
                <Actions actions={sessionActions(s, issue)} lead={joinable(s, board.runners) ? <JoinButton session={s} /> : undefined} />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function RateLimitNote({ rateLimit: r }: { rateLimit: RateLimit }) {
  const resets = new Date(r.resetAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const used = (r.limit - r.remaining) / r.limit
  return (
    <span
      title={`GitHub API: ${r.remaining.toLocaleString()} of ${r.limit.toLocaleString()} points left this hour; the last poll cost ${r.cost}.`}
      className="inline-flex items-center gap-1.5 text-xs text-zinc-400"
    >
      <span className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-zinc-800">
        {/* Amber once over four fifths of the hourly budget is used. */}
        <span className={`block h-full ${used > 0.8 ? 'bg-amber-400' : 'bg-zinc-500'}`} style={{ width: `${used * 100}%` }} />
      </span>
      resets {resets}
    </span>
  )
}

export function App() {
  const { board, connected } = useBoard()
  return (
    <Runners.Provider value={board?.runners ?? {}}>
    <div className="mx-auto max-w-screen-2xl space-y-5 px-4 pb-6">
      <header className="sticky top-0 z-30 -mx-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-zinc-800/80 bg-[#111113]/90 px-4 py-3 backdrop-blur">
        <h1 className="text-[17px] font-bold text-zinc-50">devboard</h1>
        {board && <Switcher repo={board.repo} boards={board.boards} />}
        {board?.login && <span className="text-xs text-zinc-400">as {board.login}</span>}
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${connected ? 'bg-emerald-400/10 text-emerald-400' : 'bg-amber-400/10 text-amber-300'}`}
        >
          {connected ? '● live' : 'reconnecting…'}
        </span>
        {board?.fetchedAt && <span className="text-xs text-zinc-400">GitHub {ago(board.fetchedAt)}</span>}
        {board?.rateLimit && <RateLimitNote rateLimit={board.rateLimit} />}
        {board && (
          <span className="ml-auto flex items-center gap-2">
            <a href="/pets" title="Cat room" aria-label="Cat room" className={`${ICON_BUTTON} hover:bg-zinc-700 hover:text-amber-300`}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                <path d="M4 3 L9 8 h6 l5 -5 v9 a8 8 0 0 1 -16 0 Z" />
                <circle cx="9" cy="13" r="1.3" fill="#27272a" />
                <circle cx="15" cy="13" r="1.3" fill="#27272a" />
                <path d="M11 16 h2 l-1 1.2 Z" fill="#27272a" />
              </svg>
            </a>
            <ActivityButton activity={board.activity} branchPrefix={board.branchPrefix} />
          </span>
        )}
      </header>
      {board?.error && <p className="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-300 ring-1 ring-red-400/30">GitHub poll failed: {board.error}</p>}
      {board && !board.login && (
        <p className="rounded-xl bg-zinc-900 px-3 py-2 text-sm text-zinc-400">GITHUB_USERNAME is unset, so Refine, Plan, and Work are refused. Start with devboard start.</p>
      )}
      {!board ? (
        <p className="text-zinc-500">Loading…</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
            <div className="min-w-0">
              <WaitingStrip board={board} />
            </div>
            <StationsAndSessions board={board} />
          </div>
          <Pipeline board={board} />
          <Teammates board={board} />
          <RecentlyCompleted board={board} />
          <Backlog board={board} />
        </>
      )}
    </div>
    </Runners.Provider>
  )
}
