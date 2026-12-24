// The board's action buttons, shared by the main page and the cat room: launch, stop, close, serve, and Join.
// What each action does: docs/board.md.
import { useState } from 'react'
import { finished, planClash } from '../../src/finished'
import { issueRef, type IssueId } from '../../src/issueId'
import { FREE_VERB, parseFreeSession } from '../../src/names'
import type { BoardIssue, Session } from '../../src/types'
import { appLink } from './appLink'
import { copyText, useSupports } from './runners'
import { post } from './useBoard'

export interface Action {
  label: string
  path: string
  body: object
  // Shown as the button's hover tooltip.
  hint: string
  danger?: boolean
}

const STOP_HINT = 'End the session and close its tmux window; work already pushed is kept'
// One stop for a serve: its session, the dev servers, and the serve worktree go together.
export const STOP_SERVING: Action = {
  label: 'Stop serving',
  path: '/api/serve-stop',
  body: {},
  hint: 'Take the dev servers down, end the serve session, and remove its worktree',
  danger: true,
}
export const CLOSE_HINT = 'The skill is done: end the idle session and close its tmux window'

export function sessionLabel(s: Session, issue: BoardIssue | undefined, servingIssue: IssueId | null): string {
  if (s.verb === 'serve' && s.state !== 'ended') {
    if (s.state === 'waiting') return `waiting: ${s.waitingOn}`
    return s.issue !== null && servingIssue === s.issue && s.state === 'idle' ? `serving ${issueRef(s.issue)}` : 'starting the dev servers'
  }
  if (finished(s, issue)) return 'finished: close it'
  if (s.state === 'waiting') return `waiting: ${s.waitingOn}`
  if (s.state === 'idle') return 'idle: waiting for input'
  return s.state
}

// Yellow when the session needs a human: a prompt, a question, or an idle turn (finished, waiting
// for input, or serving a branch for you to try).
export function sessionTone(s: Session): string {
  if (s.state === 'ended') return 'text-zinc-500'
  if (s.state === 'waiting' || s.state === 'idle') return 'text-amber-300'
  return 'text-emerald-300'
}

// `prefix` is the snapshot's sessionPrefix, for a free session's number.
export function stopAction(s: Session, prefix: string): Action | null {
  if (s.verb === FREE_VERB) {
    const n = parseFreeSession(prefix, s.name)
    return n === null ? null : { label: 'Stop', path: '/api/stop', body: { verb: FREE_VERB, issue: n }, hint: STOP_HINT, danger: true }
  }
  if (!s.verb || s.issue === null) return null
  if (s.verb === 'serve') return STOP_SERVING
  return { label: 'Stop', path: '/api/stop', body: { verb: s.verb, issue: s.issue }, hint: STOP_HINT, danger: true }
}

// A session's own stop, or Close once its skill is done: the main page's Sessions list and a cat-room server card.
export function sessionActions(s: Session, issue: BoardIssue | undefined, prefix: string): Action[] {
  const stop = s.state !== 'ended' ? stopAction(s, prefix) : null
  if (!stop) return []
  return [finished(s, issue) ? { ...stop, label: 'Close', hint: CLOSE_HINT, danger: false } : stop]
}

// `canServe`: devboard.json has a dev-servers station, without which there is no Serve or Stop serving.
export function cardActions(issue: BoardIssue, live: Session[], servingIssue: IssueId | null, canServe: boolean): Action[] {
  // A card's sessions are its issue's, so never a free session.
  const n = issue.id
  const launch = (label: string, verb: string, hint: string): Action => ({ label, path: '/api/launch', body: { verb, issue: n }, hint })
  const running = (verb: string) => live.some((s) => s.verb === verb)
  const actions: Action[] = []
  // Refine first while the issue still needs it; once refined here, only Plan.
  if (issue.stage === 'todo' && !issue.refined && !running('refine')) {
    actions.push(launch('Refine', 'refine', 'Start a Claude session that asks you about this issue until its product decisions are settled, then rewrites it ready to plan'))
  }
  if (issue.stage === 'todo' && !running('plan')) actions.push(launch('Plan', 'plan', 'Start a Claude session that writes a plan to this machine for you to read on the board'))
  if (issue.stage === 'plan_review' && issue.hasPlan && !running('work') && !planClash('work', n, live)) actions.push(launch('Work', 'work', 'Approve this plan and start a Claude session that implements it on a work PR'))
  if (issue.stage === 'plan_review' && !running('plan') && !planClash('plan', n, live)) actions.push(launch('Re-plan', 'plan', 'Start a Claude session that asks what to change in the plan'))
  if (issue.stage === 'work_review' && !issue.reviewing) actions.push(launch('Review', 'review', 'Start a session that reviews the work PR and posts a comment review'))
  if (issue.stage === 'work_review' && !running('work') && !issue.reviewing) actions.push(launch('Re-work', 'work', 'Start a Claude session that addresses the work PR review comments, then marks it ready again'))
  if (issue.stage === 'working' && live.length === 0) actions.push(launch('Resume', 'work', 'Start a Claude session that picks the work PR up from its first unfinished step'))
  const serving = canServe && (servingIssue === n || running('serve'))
  if (canServe && (issue.stage === 'working' || issue.stage === 'work_review') && !serving) {
    actions.push(launch('Serve', 'serve', 'Run this branch on the dev servers so you can try it (localhost or tailnet)'))
  }
  if (serving) actions.push(STOP_SERVING)
  for (const s of live) {
    const stop = s.verb === 'serve' || s.verb === FREE_VERB ? null : stopAction(s, '')
    if (stop) actions.push({ ...stop, ...(finished(s, issue) ? { label: `Close ${s.verb}`, hint: CLOSE_HINT, danger: false } : { label: `Stop ${s.verb}` }) })
  }
  // A teammate's issue is theirs to launch; the server would refuse it as claimed anyway.
  return issue.teammate ? actions.filter((a) => a.path !== '/api/launch') : actions
}

// A hover/focus tooltip above its child, mouse only since a tap would leave it covering the card; the native title attribute shows too late and too unreliably.
export function Tip({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <span className="group relative inline-block">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 hidden w-64 rounded bg-zinc-700 px-2.5 py-1.5 text-sm leading-snug font-normal text-zinc-100 shadow-lg pointer-fine:group-focus-within:block pointer-fine:group-hover:block"
      >
        {text}
      </span>
    </span>
  )
}

// A row of action buttons with inline errors, and an inline confirm for a 409 that asks for one.
// `lead` (a link, such as Join) goes first in the button row.
export function Actions({ actions, lead }: { actions: Action[]; lead?: React.ReactNode }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{ action: Action; reason: string } | null>(null)

  async function run(action: Action, confirmed = false) {
    setBusy(action.label)
    setError(null)
    setConfirm(null)
    const r = await post(action.path, confirmed ? { ...action.body, confirm: true } : action.body)
    setBusy(null)
    if (r.ok) return
    if (r.confirm) setConfirm({ action, reason: r.error })
    else setError(r.error)
  }

  if (actions.length === 0 && !lead) return null
  return (
    <div className="mt-2 space-y-1">
      <div className="flex flex-wrap gap-1">
        {lead}
        {actions.map((a) => (
          <Tip key={a.label} text={a.hint}>
            <button
              disabled={busy !== null}
              onClick={() => run(a)}
              className={`rounded px-2 py-0.5 text-xs font-medium disabled:opacity-50 ${
                a.danger ? 'bg-zinc-800 text-red-300 hover:bg-zinc-700' : 'bg-sky-700 text-white hover:bg-sky-600'
              }`}
            >
              {busy === a.label ? `${a.label}…` : a.label}
            </button>
          </Tip>
        ))}
      </div>
      {confirm && (
        <div className="rounded bg-amber-950 p-2 text-xs text-amber-200">
          {confirm.reason}.{' '}
          <button className="font-semibold underline" onClick={() => run(confirm.action, true)}>
            {confirm.action.label} anyway
          </button>{' '}
          <button className="text-amber-400" onClick={() => setConfirm(null)}>
            Cancel
          </button>
        </div>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  )
}

const joinHint = (app: string) => `Open this session in the ${app} to answer prompts or follow up`

const NO_URL_HINT = "No Join link yet: it comes from the session's hook events, so it shows after its next one (a branch preview devboard never gets them)"

const JOIN_CLASS = 'inline-block rounded bg-sky-700 px-2 py-0.5 text-xs font-medium text-white hover:bg-sky-600'

// A session's Join: its runner's app link (disabled, saying why, until the link is known), or a copy of its tmux attach command when the runner has no app.
export function JoinButton({ session }: { session: Session }) {
  const supports = useSupports(session)
  if (!supports?.join) return <AttachButton name={session.name} />
  const url = session.joinUrl
  if (!url)
    return (
      <Tip text={NO_URL_HINT}>
        <span className="inline-block cursor-not-allowed rounded bg-zinc-800 px-2 py-0.5 text-xs font-medium text-zinc-500">Join</span>
      </Tip>
    )
  return (
    <Tip text={joinHint(supports.join.app)}>
      <a {...appLink(url)} className={JOIN_CLASS}>
        Join
      </a>
    </Tip>
  )
}

function AttachButton({ name }: { name: string }) {
  const command = `tmux attach -t ${name}`
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await copyText(command)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <Tip text={copied ? `Copied: ${command}` : `Copy ${command}, to answer prompts or follow up in a terminal on this machine`}>
      <button type="button" onClick={copy} className={JOIN_CLASS}>
        {copied ? 'Copied' : 'Join'}
      </button>
    </Tip>
  )
}
