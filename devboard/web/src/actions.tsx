// The board's action buttons, shared by the main page and the cat room: launch, stop, close, serve, and Join.
// What each action does: docs/devboard.md.
import { useState } from 'react'
import { finished, planClash } from '../../src/finished'
import { issueRef, type IssueId } from '../../src/issueId'
import type { BoardIssue, Session } from '../../src/types'
import { appLink } from './appLink'
import { copyText, useSupports } from './runners'
import { BUTTON, BUTTON_NEUTRAL, BUTTON_PRIMARY } from './ui'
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

export function stopAction(s: Session): Action | null {
  if (!s.verb || s.issue === null) return null
  if (s.verb === 'serve') return STOP_SERVING
  return { label: 'Stop', path: '/api/stop', body: { verb: s.verb, issue: s.issue }, hint: STOP_HINT, danger: true }
}

// A session's own stop, or Close once its skill is done: the main page's Sessions list and a cat-room server card.
export function sessionActions(s: Session, issue: BoardIssue | undefined): Action[] {
  const stop = s.state !== 'ended' ? stopAction(s) : null
  if (!stop) return []
  return [finished(s, issue) ? { ...stop, label: 'Close', hint: CLOSE_HINT, danger: false } : stop]
}

// `canServe`: devboard.json has a dev-servers station, without which there is no Serve or Stop serving.
export function cardActions(issue: BoardIssue, live: Session[], servingIssue: IssueId | null, canServe: boolean): Action[] {
  const n = issue.id
  const launch = (label: string, verb: string, hint: string): Action => ({ label, path: '/api/launch', body: { verb, issue: n }, hint })
  const running = (verb: string) => live.some((s) => s.verb === verb)
  const actions: Action[] = []
  if (issue.stage === 'todo' && !running('plan')) actions.push(launch('Plan', 'plan', 'Start a Claude session that writes a plan to this machine for you to read on the board'))
  if (issue.stage === 'todo' && !running('refine')) {
    actions.push(launch('Refine', 'refine', 'Start a Claude session that asks you about this issue until its product decisions are settled, then rewrites it ready to plan'))
  }
  if (issue.stage === 'plan_review' && issue.hasPlan && !running('work') && !planClash('work', n, live)) actions.push(launch('Work', 'work', 'Approve this plan and start a Claude session that implements it on a work PR'))
  if (issue.stage === 'plan_review' && !running('plan') && !planClash('plan', n, live)) actions.push(launch('Re-plan', 'plan', 'Start a Claude session that asks what to change in the plan'))
  if (issue.stage === 'work_review' && !running('work')) actions.push(launch('Re-work', 'work', 'Start a Claude session that addresses the work PR review comments, then marks it ready again'))
  if (issue.stage === 'working' && live.length === 0) actions.push(launch('Resume', 'work', 'Start a Claude session that picks the work PR up from its first unfinished step'))
  const serving = canServe && (servingIssue === n || running('serve'))
  if (canServe && (issue.stage === 'working' || issue.stage === 'work_review') && !serving) {
    actions.push(launch('Serve', 'serve', 'Run this branch on the dev servers so you can try it (localhost or tailnet)'))
  }
  if (serving) actions.push(STOP_SERVING)
  for (const s of live) {
    const stop = s.verb === 'serve' ? null : stopAction(s)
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
        className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 hidden w-64 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-sm leading-snug font-normal text-zinc-100 shadow-lg ring-1 ring-zinc-700 pointer-fine:group-focus-within:block pointer-fine:group-hover:block"
      >
        {text}
      </span>
    </span>
  )
}

// A row of action buttons with inline errors, and an inline confirm for a 409 that asks for one.
// `lead` (a link, such as Join) goes first in the button row; `accent` fills the first non-danger action (default sky).
export function Actions({ actions, lead, accent }: { actions: Action[]; lead?: React.ReactNode; accent?: string }) {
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
  const primary = actions.find((a) => !a.danger)
  const tone = (a: Action) => (a === primary ? (accent ?? BUTTON_PRIMARY) : a.danger ? `${BUTTON_NEUTRAL} text-red-300` : BUTTON_NEUTRAL)
  return (
    <div className="mt-2.5 space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {lead}
        {actions.map((a) => (
          <Tip key={a.label} text={a.hint}>
            <button
              disabled={busy !== null}
              onClick={() => run(a)}
              className={`${BUTTON} ${tone(a)}`}
            >
              {busy === a.label ? `${a.label}…` : a.label}
            </button>
          </Tip>
        ))}
      </div>
      {confirm && (
        <div className="rounded-lg bg-amber-400/10 px-3 py-2 text-xs text-amber-200 ring-1 ring-amber-400/30">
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


// A session's Join: its runner's app link (disabled, saying why, until the link is known), or a copy of its tmux attach command when the runner has no app.
export function JoinButton({ session, accent }: { session: Session; accent?: string }) {
  const supports = useSupports(session)
  const cls = `${BUTTON} ${accent ?? BUTTON_PRIMARY}`
  if (!supports?.join) return <AttachButton name={session.name} className={cls} />
  const url = session.joinUrl
  if (!url)
    return (
      <Tip text={NO_URL_HINT}>
        <span className={`${BUTTON} cursor-not-allowed bg-zinc-800 text-zinc-500`}>Join</span>
      </Tip>
    )
  return (
    <Tip text={joinHint(supports.join.app)}>
      <a {...appLink(url)} className={cls}>
        Join
      </a>
    </Tip>
  )
}

function AttachButton({ name, className }: { name: string; className: string }) {
  const command = `tmux attach -t ${name}`
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await copyText(command)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <Tip text={copied ? `Copied: ${command}` : `Copy ${command}, to answer prompts or follow up in a terminal on this machine`}>
      <button type="button" onClick={copy} className={className}>
        {copied ? 'Copied' : 'Join'}
      </button>
    </Tip>
  )
}
