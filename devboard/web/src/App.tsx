// The devboard page: waiting-on-you strip beside stations and sessions, pipeline columns, teammates, recently completed, backlog.
// What each part means: docs/board.md.
import { useState } from 'react'
import type { LockEntry, RateLimit, Snapshot, Stage } from '../../src/types'
import { issueRef } from '../../src/issueId'
import { waitingRows } from '../../src/waiting'
import { Actions, JoinButton, STOP_SERVING, sessionActions, sessionLabel, sessionTone } from './actions'
import { ActivityButton } from './Activity'
import { Card, Labels, Link, ago } from './Card'
import { servedAppUrl } from './servedApp'
import { Switcher } from './Switcher'
import { joinable, Runners } from './runners'
import { useBoard } from './useBoard'
import { WaitingGroups } from './Waiting'
import { api } from './base'

// Each lane lists your issues in its stages; teammates' issues are in Teammates.
const LANES: { label: string; stages: Stage[] }[] = [
  { label: 'To Do', stages: ['todo'] },
  { label: 'Planning', stages: ['planning'] },
  { label: 'Plan ready', stages: ['plan_review'] },
  { label: 'Working', stages: ['working'] },
  { label: 'Work review', stages: ['work_review'] },
]

// Rows are grouped under their owner: your sessions are yours; a review belongs to the issue's first assignee.
function WaitingStrip({ board }: { board: Snapshot }) {
  const rows = waitingRows(board)
  return (
    <section className="h-full rounded-lg border-2 border-amber-500 bg-amber-950/40 p-3">
      <h2 className="text-lg font-bold text-amber-300">Waiting on you {rows.length > 0 && `(${rows.length})`}</h2>
      {rows.length === 0 ? <p className="text-sm text-zinc-400">Nothing is waiting on you.</p> : <WaitingGroups board={board} rows={rows} />}
    </section>
  )
}

// A page section that folds behind its heading's caret; `open` is only the initial state.
function Collapsible({ title, count, open, children }: { title: string; count: number; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open}>
      <summary className="mb-2 cursor-pointer text-lg font-semibold select-none">
        {title} <span className="text-sm font-normal text-zinc-500">{count}</span>
      </summary>
      {children}
    </details>
  )
}

function Pipeline({ board }: { board: Snapshot }) {
  const servingIssue = board.stations.servers?.holder?.issue ?? null
  const live = board.sessions.filter((s) => s.state !== 'ended')
  const mine = board.issues.filter((i) => !i.teammate)
  const count = mine.filter((i) => LANES.some((l) => l.stages.includes(i.stage))).length
  return (
    <Collapsible title="Pipeline" count={count} open>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {LANES.map(({ label, stages }) => {
          const issues = stages.flatMap((stage) => mine.filter((i) => i.stage === stage))
          return (
            <div key={label} className="min-w-0 rounded-lg bg-zinc-900/50 p-2">
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-zinc-400 uppercase">
                {label} <span className="text-zinc-500">{issues.length}</span>
              </h3>
              <div className="space-y-2">
                {issues.map((i) => (
                  <Card key={i.id} issue={i} live={live.filter((s) => s.issue === i.id)} servingIssue={servingIssue} canServe={board.stations.servers !== null} />
                ))}
              </div>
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
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
          {!board.login && <p className="mb-2 text-sm text-zinc-400">Launches and assigning need GITHUB_USERNAME: start the board with devboard start.</p>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {backlog.map((i) => {
              const assign = {
                label: 'Assign to me',
                path: '/api/assign',
                body: { issue: i.id },
                hint: 'Assign this issue to you on GitHub; it moves into your To Do lane',
              }
              return (
                <div key={i.id} className="rounded-md bg-zinc-900 p-2 text-sm ring-1 ring-zinc-800">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <Link href={i.url}>{issueRef(i.id)}</Link>
                    <span className="min-w-0 break-words text-zinc-200">{i.title}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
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

// Only the stations devboard.json configures; App leaves the panel out when there are none.
function Stations({ board }: { board: Snapshot }) {
  const { testdb, servers } = board.stations
  const appUrl = board.appPort === null ? null : servedAppUrl(board.appPort)
  return (
    <section className="rounded-lg bg-zinc-900/50 p-3 text-sm">
      <h2 className="mb-2 text-lg font-semibold">Stations</h2>
      {testdb && (
        <>
          <h3 className="text-xs font-semibold tracking-wide text-zinc-400 uppercase">Test DB</h3>
          <p className="mb-1">{testdb.holder ? <Holder entry={testdb.holder} /> : <span className="text-zinc-500">free</span>}</p>
          {testdb.waiters.length > 0 && (
            <ol className="mb-2 list-decimal pl-5 text-zinc-300">
              {testdb.waiters.map((w) => (
                <li key={w.pid}>
                  <Holder entry={w} />
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      {servers && (
        <>
          <h3 className={`${testdb ? 'mt-2 ' : ''}text-xs font-semibold tracking-wide text-zinc-400 uppercase`}>Dev servers</h3>
          {servers.holder ? (
            <>
              <p>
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
            <p className="text-zinc-500">not serving</p>
          )}
        </>
      )}
    </section>
  )
}

const RUNNER_KEY = 'devboard.newSessionRunner'

// The stored runner while the profile still has it, else the profile's default.
function storedRunner(r: Snapshot['profileRunners']): string {
  const stored = localStorage.getItem(RUNNER_KEY)
  return stored !== null && r.names.includes(stored) ? stored : r.default
}

// New session, with a runner dropdown when the profile has more than one: a session at the repo root with no issue and no prompt.
function NewSession({ runners }: { runners: Snapshot['profileRunners'] }) {
  const [picked, setPicked] = useState(() => storedRunner(runners))
  const runner = runners.names.includes(picked) ? picked : runners.default
  const pick = (name: string) => {
    localStorage.setItem(RUNNER_KEY, name)
    setPicked(name)
  }
  return (
    <div className="flex items-center gap-1 [&>div]:mt-0">
      {runners.names.length > 1 && (
        <select
          aria-label="Runner for a new session"
          value={runner}
          onChange={(e) => pick(e.target.value)}
          className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-200"
        >
          {runners.names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      )}
      <Actions
        actions={[
          {
            label: 'New session',
            path: '/api/session',
            body: { runner },
            hint: 'Start a session at the repo root, not tied to an issue; join it to type a command or question',
          },
        ]}
      />
    </div>
  )
}

function Sessions({ board }: { board: Snapshot }) {
  return (
    <section className="rounded-lg bg-zinc-900/50 p-3 text-sm">
      <div className="mb-2 flex flex-wrap items-center gap-x-3">
        <h2 className="text-lg font-semibold">Sessions</h2>
        <NewSession runners={board.profileRunners} />
      </div>
      {board.sessions.length === 0 && <p className="text-zinc-500">No sessions.</p>}
      <ul className="space-y-2">
        {board.sessions.map((s) => {
          const issue = board.issues.find((i) => i.id === s.issue)
          return (
            <li key={s.name}>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <code className="text-zinc-200">{s.name}</code>
                <span className={sessionTone(s)}>
                  {sessionLabel(s, issue, board.stations.servers?.holder?.issue ?? null)}
                </span>
                <span className="text-xs text-zinc-500">
                  {s.lastEvent ?? 'no events yet'} {ago(s.lastEventAt)}
                </span>
              </div>
              <Actions
                actions={sessionActions(s, issue, board.sessionPrefix)}
                lead={joinable(s, board.runners) ? <JoinButton session={s} /> : undefined}
              />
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
      className="ml-2 inline-flex items-center gap-1.5"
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
  const hasStations = board !== null && (board.stations.testdb !== null || board.stations.servers !== null)
  return (
    <Runners.Provider value={board?.runners ?? {}}>
    <div className="mx-auto max-w-screen-2xl space-y-4 p-4">
      <header className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="text-xl font-bold">devboard</h1>
        {board && <Switcher repo={board.repo} />}
        {board?.login && <span className="text-sm text-zinc-400">as {board.login}</span>}
        <span className="text-xs text-zinc-500">
          {connected ? 'live' : 'reconnecting…'}
          {board?.fetchedAt && ` · GitHub ${ago(board.fetchedAt)}`}
          {board?.rateLimit && <RateLimitNote rateLimit={board.rateLimit} />}
        </span>
        {board && (
          <span className="ml-auto flex items-center gap-2 self-center">
            <a href={api('/pets')} title="Cat room" aria-label="Cat room" className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-amber-300">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                <path d="M4 3 L9 8 h6 l5 -5 v9 a8 8 0 0 1 -16 0 Z" />
                <circle cx="9" cy="13" r="1.3" fill="#18181b" />
                <circle cx="15" cy="13" r="1.3" fill="#18181b" />
                <path d="M11 16 h2 l-1 1.2 Z" fill="#18181b" />
              </svg>
            </a>
            <ActivityButton activity={board.activity} branchPrefix={board.branchPrefix} />
          </span>
        )}
      </header>
      {board?.error && <p className="rounded bg-red-950 p-2 text-sm text-red-300">GitHub poll failed: {board.error}</p>}
      {board && !board.login && (
        <p className="rounded bg-zinc-900 p-2 text-sm text-zinc-400">GITHUB_USERNAME is unset, so Refine, Plan, Work, and Review are refused. Start with devboard start.</p>
      )}
      {!board ? (
        <p className="text-zinc-500">Loading…</p>
      ) : (
        <>
          <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${hasStations ? 'lg:grid-cols-[3fr_1fr_1fr]' : 'lg:grid-cols-[3fr_1fr]'}`}>
            <div className={`min-w-0 lg:col-span-1 ${hasStations ? 'sm:col-span-2' : ''}`}>
              <WaitingStrip board={board} />
            </div>
            {hasStations && <Stations board={board} />}
            <Sessions board={board} />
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
