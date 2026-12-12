// Registry of the tmux sessions devboard launched, fed by bin/devboard-hook.sh and
// reconciled against `tmux list-sessions`. Saved to a file so a restart keeps each session's
// last hook state. States are described in docs/devboard.md.
import { closeSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { config } from './config'
import type { IssueId } from './issueId'
import { parseSessionName, sessionName as nameWith } from './names'

export type SessionState = 'starting' | 'running' | 'waiting' | 'idle' | 'ended'

export interface Session {
  name: string
  verb: string | null
  issue: IssueId | null
  state: SessionState
  waitingOn: 'permission' | 'question' | null
  sessionId: string | null
  // The session's Claude app URL (Remote Control), read from its transcript.
  remoteUrl: string | null
  lastEvent: string | null
  lastEventAt: string
  startedAt: string
}

export interface HookPayload {
  session_id?: string
  tool_name?: string
  transcript_path?: string
}

// Remote Control writes its URL in a `bridge_status` line near the start of the transcript.
const TRANSCRIPT_HEAD_BYTES = 64 * 1024

export function remoteUrlFromTranscript(path: string): string | null {
  let head: string
  try {
    const fd = openSync(path, 'r')
    try {
      const buf = Buffer.alloc(TRANSCRIPT_HEAD_BYTES)
      head = buf.toString('utf8', 0, readSync(fd, buf, 0, buf.length, 0))
    } finally {
      closeSync(fd)
    }
  } catch {
    return null
  }
  for (const line of head.split('\n')) {
    if (!line.includes('"bridge_status"')) continue
    try {
      const url = (JSON.parse(line) as { url?: unknown }).url
      if (typeof url === 'string' && url.startsWith('https://claude.ai/')) return url
    } catch {
      // A line cut off at the end of the head, or not JSON.
    }
  }
  return null
}

// How long an ended session stays listed.
const ENDED_TTL_MS = 10 * 60 * 1000

export function sessionName(verb: string, issue: IssueId): string {
  return nameWith(config().sessionPrefix, verb, issue)
}

const parseName = (name: string) => parseSessionName(config().sessionPrefix, name)

function blank(name: string, state: SessionState, now: Date): Session {
  return { name, ...parseName(name), state, waitingOn: null, sessionId: null, remoteUrl: null, lastEvent: null, lastEventAt: now.toISOString(), startedAt: now.toISOString() }
}

export function nextState(event: string, payload: HookPayload): Pick<Session, 'state' | 'waitingOn'> {
  switch (event) {
    case 'PermissionRequest':
      return { state: 'waiting', waitingOn: 'permission' }
    case 'PreToolUse':
      return payload.tool_name === 'AskUserQuestion' ? { state: 'waiting', waitingOn: 'question' } : { state: 'running', waitingOn: null }
    case 'Stop':
      return { state: 'idle', waitingOn: null }
    case 'SessionEnd':
      return { state: 'ended', waitingOn: null }
    // SessionStart, PostToolUse, and anything else: the session is working again.
    default:
      return { state: 'running', waitingOn: null }
  }
}

export class Registry {
  private sessions = new Map<string, Session>()
  private saved = ''

  // Without a file the registry is in-memory only (tests).
  constructor(private file?: string) {
    if (!file) return
    try {
      // Files saved before startedAt existed fall back to the last event; older ones stored the issue as a number.
      for (const s of JSON.parse(readFileSync(file, 'utf8')) as Session[]) {
        this.sessions.set(s.name, { ...s, issue: s.issue === null ? null : String(s.issue), startedAt: s.startedAt ?? s.lastEventAt })
      }
    } catch {
      // No file yet, or unreadable: start empty and let reconcile adopt from tmux.
    }
    this.saved = JSON.stringify(this.list())
  }

  private save() {
    if (!this.file) return
    const json = JSON.stringify(this.list())
    if (json === this.saved) return
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      writeFileSync(this.file, json)
      this.saved = json
    } catch {
      // Persistence is best-effort; the in-memory registry still works.
    }
  }

  list(): Session[] {
    return [...this.sessions.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  live(): Session[] {
    return this.list().filter((s) => s.state !== 'ended')
  }

  starting(verb: string, issue: IssueId, now = new Date()) {
    const name = sessionName(verb, issue)
    this.sessions.set(name, blank(name, 'starting', now))
    this.save()
  }

  // The launcher returned, so the tmux session exists and the command was sent; from here
  // reconcile can end it, even if no hook ever arrives.
  launched(name: string) {
    const s = this.sessions.get(name)
    if (s?.state === 'starting') this.sessions.set(name, { ...s, state: 'running' })
    this.save()
  }

  remove(name: string) {
    this.sessions.delete(name)
    this.save()
  }

  // Returns false for a hook from a session devboard did not launch (no verb or no issue), which is ignored.
  hook(event: string, issue: IssueId | null, verb: string, payload: HookPayload, now = new Date()): boolean {
    if (!verb || issue === null) return false
    const name = sessionName(verb, issue)
    const session = this.sessions.get(name) ?? blank(name, 'running', now)
    this.sessions.set(name, {
      ...session,
      ...nextState(event, payload),
      sessionId: payload.session_id ?? session.sessionId,
      remoteUrl: session.remoteUrl ?? (payload.transcript_path ? remoteUrlFromTranscript(payload.transcript_path) : null),
      lastEvent: event,
      lastEventAt: now.toISOString(),
    })
    this.save()
    return true
  }

  // A known session whose tmux session is gone has ended; a <prefix>-* tmux session we do not know
  // (launched by hand, or this server restarted) is adopted as running.
  reconcile(tmuxNames: string[], now = new Date()) {
    const alive = new Set(tmuxNames.filter((n) => n.startsWith(`${config().sessionPrefix}-`)))
    for (const [name, s] of this.sessions) {
      if (!alive.has(name) && s.state !== 'ended' && s.state !== 'starting') {
        this.sessions.set(name, { ...s, state: 'ended', waitingOn: null, lastEventAt: now.toISOString() })
      }
    }
    for (const name of alive) {
      const known = this.sessions.get(name)
      if (!known || known.state === 'ended') this.sessions.set(name, blank(name, 'running', now))
    }
    for (const [name, s] of this.sessions) {
      if (s.state === 'ended' && now.getTime() - Date.parse(s.lastEventAt) > ENDED_TTL_MS) this.sessions.delete(name)
    }
    this.save()
  }
}
