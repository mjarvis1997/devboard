// The tracker actions devboard.json maps to named workflow moments, run by `devboard track`. See docs/devboard.md#configuration.
import { CONFIG_FILE, ConfigError } from './config'
import { issueRef, type IssueId } from './issueId'

export const MOMENTS = ['filed', 'refined', 'plan-started', 'plan-ready', 'work-started', 'work-ready'] as const
export type Moment = (typeof MOMENTS)[number]

export type TrackerAction = { move: { field: string; option: string } } | { comment: string } | { assign: string }
export type Moments = Partial<Record<Moment, TrackerAction[]>>

export function isMoment(s: string): s is Moment {
  return (MOMENTS as readonly string[]).includes(s)
}

type Obj = Record<string, unknown>

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function fail(at: string, what: string, label: string): never {
  throw new ConfigError(`${label}: ${at} ${what}`)
}

function nonEmpty(v: unknown, at: string, label: string): string {
  if (typeof v !== 'string' || v === '') fail(at, 'must be a non-empty string', label)
  return v
}

function parseAction(raw: unknown, at: string, label: string, kind: string, supported: readonly string[]): TrackerAction {
  if (!isObj(raw) || Object.keys(raw).length !== 1) fail(at, 'must be an object with one of move, comment, assign', label)
  const [key] = Object.keys(raw)
  if (['move', 'comment', 'assign'].includes(key) && !supported.includes(key)) throw new ConfigError(`${label}: ${at}: ${key} is not supported by the ${kind} tracker`)
  const v = raw[key]
  switch (key) {
    case 'move': {
      if (!isObj(v)) fail(`${at}.move`, 'must be an object with field and option', label)
      for (const k of Object.keys(v)) if (k !== 'field' && k !== 'option') fail(`${at}.move`, `has unknown key ${k}`, label)
      const field = v.field === undefined ? 'Status' : nonEmpty(v.field, `${at}.move.field`, label)
      return { move: { field, option: nonEmpty(v.option, `${at}.move.option`, label) } }
    }
    case 'comment':
      return { comment: nonEmpty(v, `${at}.comment`, label) }
    case 'assign':
      return { assign: nonEmpty(v, `${at}.assign`, label) }
  }
  fail(at, `has unknown action ${key}; one of move, comment, assign`, label)
}

// supported: the actions the configured tracker kind can run; any other is a config error.
export function parseTracker(raw: unknown, label: string = CONFIG_FILE, kind = 'github', supported: readonly string[] = ['move', 'comment', 'assign']): Moments {
  if (raw === undefined) return {}
  if (!isObj(raw)) fail('tracker', 'must be an object', label)
  const tracker: Moments = {}
  for (const [moment, actions] of Object.entries(raw)) {
    if (!isMoment(moment)) fail('tracker', `has unknown moment ${moment}; one of ${MOMENTS.join(', ')}`, label)
    if (!Array.isArray(actions)) fail(`tracker.${moment}`, 'must be an array of actions', label)
    tracker[moment] = actions.map((a, i) => parseAction(a, `tracker.${moment}[${i}]`, label, kind, supported))
  }
  return tracker
}

// What the actions touch, stubbed in tests.
export interface TrackerDeps {
  move: (issue: IssueId, field: string, option: string) => Promise<void>
  comment: (issue: IssueId, body: string) => Promise<void>
  assign: (issue: IssueId, login: string) => Promise<void>
  // The dev's login, for `me`; gh's @me would be the session's bot account.
  username: string | undefined
}

function describeAction(a: TrackerAction): string {
  if ('move' in a) return `${a.move.field} → ${a.move.option}`
  if ('comment' in a) return 'comment'
  return `assign ${a.assign}`
}

async function runAction(issue: IssueId, a: TrackerAction, deps: TrackerDeps): Promise<string> {
  if ('move' in a) {
    await deps.move(issue, a.move.field, a.move.option)
    return describeAction(a)
  }
  if ('comment' in a) {
    await deps.comment(issue, a.comment)
    return 'commented'
  }
  const login = a.assign === 'me' ? deps.username : a.assign
  if (!login) throw new Error('assign me needs $GITHUB_USERNAME, which is unset')
  await deps.assign(issue, login)
  return `assigned ${login}`
}

// Each action in order; a failure is reported and the next one still runs.
export async function runMoment(moment: Moment, issue: IssueId, actions: TrackerAction[], deps: TrackerDeps): Promise<{ ok: boolean; line: string }[]> {
  const results: { ok: boolean; line: string }[] = []
  for (const a of actions) {
    const at = `${issueRef(issue)} ${moment}:`
    try {
      results.push({ ok: true, line: `${at} ${await runAction(issue, a, deps)}` })
    } catch (e) {
      results.push({ ok: false, line: `${at} ${describeAction(a)} failed: ${e instanceof Error ? e.message : String(e)}` })
    }
  }
  return results
}
