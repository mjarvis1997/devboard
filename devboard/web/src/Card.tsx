// The board's issue card, shared by the board page and the cat room. What it shows: docs/board.md.
import { useContext, useEffect, useRef, useSyncExternalStore } from 'react'
import { ISSUE_ID_SOURCE, issueRef, type IssueId } from '../../src/issueId'
import type { BoardIssue, Session } from '../../src/types'
import { planPath } from '../../src/traces'
import { Actions, JoinButton, cardActions, sessionLabel, sessionTone } from './actions'
import { joinable, Runners } from './runners'
import { api } from './base'

export function ago(iso: string | null): string {
  if (!iso) return ''
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}

export function Link({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline">
      {children}
    </a>
  )
}

function Badge({ children, tone }: { children: React.ReactNode; tone: 'amber' | 'red' | 'zinc' }) {
  const tones = { amber: 'bg-amber-900 text-amber-200', red: 'bg-red-900 text-red-200', zinc: 'bg-zinc-800 text-zinc-300' }
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>
}

// One segment per plan step: done, the one in progress (pulsing while a session runs), and the rest.
function StepBar({ done, total, active }: { done: number; total: number; active: boolean }) {
  return (
    <div className="mt-1.5 flex items-center gap-2" title={`${done} of ${total} steps done`}>
      <div className="flex flex-1 gap-0.5">
        {Array.from({ length: total }, (_, i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-sm ${
              i < done ? 'bg-emerald-500' : i === done && active ? 'animate-pulse bg-sky-500' : 'bg-zinc-700'
            }`}
          />
        ))}
      </div>
      <span className="text-[11px] text-zinc-400">
        {done}/{total}
      </span>
    </div>
  )
}

// The issue a skill's hand-off link names (`devboard link`, `/#<issue>`), or null.
function hashIssue(): IssueId | null {
  const m = new RegExp(`^#(${ISSUE_ID_SOURCE})$`).exec(window.location.hash)
  return m ? m[1] : null
}

function subscribeHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function Labels({ labels }: { labels: { name: string; color: string }[] }) {
  return (
    <>
      {labels.map((l) => (
        <span key={l.name} className="rounded px-1.5 text-[11px]" style={{ backgroundColor: `#${l.color}40`, color: `#${l.color}` }}>
          {l.name}
        </span>
      ))}
    </>
  )
}

export function Card({
  issue,
  live,
  servingIssue,
  canServe,
  lead,
}: {
  issue: BoardIssue
  live: Session[]
  servingIssue: IssueId | null
  canServe: boolean
  lead?: React.ReactNode
}) {
  const steps = issue.stepsTotal !== null && issue.stage === 'work_review'
  const bar = issue.stepsTotal !== null && issue.stage === 'working'
  // A refine session asks questions, so its card needs a way into it, not just the Sessions list.
  const runners = useContext(Runners)
  const join = live.find((s) => joinable(s, runners))
  const highlighted = useSyncExternalStore(subscribeHash, hashIssue) === issue.id
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [highlighted])

  return (
    <div ref={ref} className={`rounded-md bg-zinc-900 p-2 text-sm ${highlighted ? 'ring-2 ring-sky-400' : 'ring-1 ring-zinc-800'}`}>
      <div className="flex items-start gap-2">
        <Link href={issue.url}>{issueRef(issue.id)}</Link>
        <span className="min-w-0 flex-1 break-words text-zinc-200">{issue.title}</span>
        {issue.assignees.map((a) => (
          <img key={a.login} src={a.avatarUrl} alt={a.login} title={`claimed by ${a.login}`} className="h-5 w-5 rounded-full" />
        ))}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <Labels labels={issue.labels} />
        {steps && <Badge tone="zinc">steps {issue.stepsDone}/{issue.stepsTotal}</Badge>}
        {issue.reviewing && <Badge tone="zinc">reviewing</Badge>}
        {issue.needsApproachChoice && <Badge tone="amber">choose approach</Badge>}
        {issue.changesRequested && <Badge tone="amber">changes requested</Badge>}
        {issue.mergeConflict && <Badge tone="red">merge conflict</Badge>}
      </div>
      {bar && <StepBar done={issue.stepsDone ?? 0} total={issue.stepsTotal ?? 0} active={live.some((s) => s.state === 'running')} />}
      {(issue.hasPlan || issue.workPr || issue.completedAt) && (
        <div className="mt-1 flex gap-3 text-xs">
          {issue.hasPlan && <Link href={api(planPath(issue.id))}>plan</Link>}
          {issue.workPr && <Link href={issue.workPr.url}>work #{issue.workPr.number}</Link>}
          {issue.completedAt && <span className="ml-auto text-zinc-500">completed {ago(issue.completedAt)}</span>}
        </div>
      )}
      {live.map((s) => (
        <div key={s.name} className={`mt-1 text-xs ${sessionTone(s)}`}>
          ● {s.name} · {sessionLabel(s, issue, servingIssue)}
        </div>
      ))}
      <Actions actions={cardActions(issue, live, servingIssue, canServe)} lead={lead ?? (join ? <JoinButton session={join} /> : undefined)} />
    </div>
  )
}
