// Registry of the tmux sessions devboard launched, fed by bin/devboard-hook.sh and
// reconciled against `tmux list-sessions`. Saved to a file so a restart keeps each session's
// last hook state. States are described in docs/sessions.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { IssueId } from './issueId'
import { FREE_VERB, freeSessionName, parseSessionName, sessionName as nameWith } from './names'
import { hasRunner, runnerFor } from './runners'

export type SessionState = 'starting' | 'running' | 'waiting' | 'idle' | 'ended'

export interface Session {
  name: string
  verb: string | null
  issue: IssueId | null
  state: SessionState
  waitingOn: 'permission' | 'question' | null
  sessionId: string | null
  // The runner type the session runs; hook events and the Join link are read through it.
  runner: string
  // The session's Join link, from its runner; null when it has none (yet) or its runner has no Join link.
  joinUrl: string | null
  lastEvent: string | null
  lastEventAt: string
  startedAt: string
}

export interface HookPayload {
  session_id?: string
  tool_name?: string
  transcript_path?: string
}

// How long an ended session stays listed.
const ENDED_TTL_MS = 10 * 60 * 1000

export function sessionName(prefix: string, verb: string, issue: IssueId): string {
  return nameWith(prefix, verb, issue)
}

export const parseName = (prefix: string, name: string) => parseSessionName(prefix, name)

// Sessions from before runners existed, and ones adopted from tmux, are Claude Code's.
const DEFAULT_RUNNER = 'claude'

function blank(prefix: string, name: string, state: SessionState, now: Date, runner = DEFAULT_RUNNER): Session {
  return { name, ...parseName(prefix, name), runner, state, waitingOn: null, sessionId: null, joinUrl: null, lastEvent: null, lastEventAt: now.toISOString(), startedAt: now.toISOString() }
}

// A saved session as an older version wrote it: no startedAt or runner, remoteUrl for joinUrl, the issue as a number.
type SavedSession = Omit<Session, 'issue' | 'startedAt' | 'runner' | 'joinUrl'> & { issue: IssueId | number | null; startedAt?: string; runner?: string; joinUrl?: string | null; remoteUrl?: string | null }

function fromSaved({ remoteUrl, ...s }: SavedSession): Session {
  return {
    ...s,
    issue: s.issue === null ? null : String(s.issue),
    startedAt: s.startedAt ?? s.lastEventAt,
    runner: s.runner ?? DEFAULT_RUNNER,
    joinUrl: s.joinUrl ?? remoteUrl ?? null,
  }
}

export class Registry {
  private sessions = new Map<string, Session>()
  private saved = ''
  private file?: string
  readonly prefix: string

  // Without a file the registry is in-memory only (tests). prefix is the repo's sessionPrefix.
  constructor({ file, prefix }: { file?: string; prefix: string }) {
    this.file = file
    this.prefix = prefix
    if (!file) return
    try {
      for (const s of JSON.parse(readFileSync(file, 'utf8')) as SavedSession[]) this.sessions.set(s.name, fromSaved(s))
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

  starting(verb: string, issue: IssueId, now = new Date(), runner = DEFAULT_RUNNER) {
    this.startingNamed(sessionName(this.prefix, verb, issue), now, runner)
  }

  // A launch by name, for a free session.
  startingNamed(name: string, now = new Date(), runner = DEFAULT_RUNNER) {
    this.sessions.set(name, blank(this.prefix, name, 'starting', now, runner))
    this.save()
  }

  // The launcher returned, so the tmux session exists and the command was sent; from here
  // reconcile can end it, even if no hook ever arrives.
  launched(name: string) {
    const s = this.sessions.get(name)
    if (s?.state === 'starting') this.sessions.set(name, { ...s, state: 'running' })
    this.save()
  }

  // Puts a session back as it was, when replacing it failed.
  restore(session: Session) {
    this.sessions.set(session.name, session)
    this.save()
  }

  remove(name: string) {
    this.sessions.delete(name)
    this.save()
  }

  // Returns false for a hook from a session devboard did not launch (no verb or no issue), which is ignored.
  // A free session's hook has verb `session` and its number as the issue.
  // `runner` is the hook's X-Devboard-Runner; without a known one, the session's stored runner reads the event.
  hook(event: string, issue: IssueId | null, verb: string, raw: unknown, now = new Date(), runner: string | null = null): boolean {
    if (!verb || issue === null) return false
    if (verb === FREE_VERB && !/^[1-9][0-9]*$/.test(issue)) return false
    const name = verb === FREE_VERB ? freeSessionName(this.prefix, issue) : sessionName(this.prefix, verb, issue)
    const session = this.sessions.get(name) ?? blank(this.prefix, name, 'running', now)
    const type = runner && hasRunner(runner) ? runner : hasRunner(session.runner) ? session.runner : DEFAULT_RUNNER
    const r = runnerFor(type)
    const payload = r.payload(raw)
    this.sessions.set(name, {
      ...session,
      ...r.nextState(event, payload),
      runner: type,
      sessionId: payload.session_id ?? session.sessionId,
      joinUrl: session.joinUrl ?? (r.supports.join ? r.joinUrl(payload, { name }) : null),
      lastEvent: event,
      lastEventAt: now.toISOString(),
    })
    this.save()
    return true
  }

  // A known session whose tmux session is gone has ended; a <prefix>-* tmux session we do not know
  // (launched by hand, or this server restarted) is adopted as running.
  reconcile(tmuxNames: string[], now = new Date()) {
    const alive = new Set(tmuxNames.filter((n) => n.startsWith(`${this.prefix}-`)))
    for (const [name, s] of this.sessions) {
      if (!alive.has(name) && s.state !== 'ended' && s.state !== 'starting') {
        this.sessions.set(name, { ...s, state: 'ended', waitingOn: null, lastEventAt: now.toISOString() })
      }
    }
    for (const name of alive) {
      const known = this.sessions.get(name)
      if (!known || known.state === 'ended') this.sessions.set(name, blank(this.prefix, name, 'running', now))
    }
    for (const [name, s] of this.sessions) {
      if (s.state === 'ended' && now.getTime() - Date.parse(s.lastEventAt) > ENDED_TTL_MS) this.sessions.delete(name)
    }
    this.save()
  }
}
