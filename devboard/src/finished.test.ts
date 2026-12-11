import { describe, expect, test } from 'bun:test'
import { finished, PLAN_DONE } from './finished'
import { DEFAULT_BRANCH_PREFIX as P } from './config'
import { deriveStage, type GhIssue, type LocalState } from './stage'
import type { BoardIssue, ScoutReport, Session } from './types'

const NONE: LocalState = { plan: null, workSession: false, workTree: false, planSession: null, planUpdatedAt: null }

function issue(over: Partial<GhIssue> = {}, local: Partial<LocalState> = {}): BoardIssue {
  const base: GhIssue = { number: 42, title: 't', url: 'u', state: 'OPEN', createdAt: '', closedAt: null, updatedAt: '2026-10-05T11:00:00Z', commentCount: 0, labels: [], assignees: [], ...over }
  return { ...deriveStage(base, [], { ...NONE, ...local }, P), teammate: false }
}

function session(verb: string, issue: number | null, over: Partial<Session> = {}): Session {
  const at = '2026-10-05T12:00:00.000Z'
  return { name: '', verb, issue, state: 'idle', waitingOn: null, sessionId: null, remoteUrl: null, lastEvent: 'Stop', lastEventAt: at, startedAt: at, ...over }
}

const report = (number: number, createdAt = '2026-10-05T11:00:00Z'): ScoutReport => ({ number, title: 'Scout: code', url: 'u', createdAt, commentCount: 0 })

describe('finished', () => {
  test('only idle sessions finish', () => {
    expect(finished(session('refine', 42, { state: 'running' }), issue({ updatedAt: '2026-10-05T13:00:00Z' }), [])).toBe(false)
  })

  test('refine: once the issue is closed or changed since the session started', () => {
    expect(finished(session('refine', 42), issue(), [])).toBe(false)
    expect(finished(session('refine', 42), issue({ updatedAt: '2026-10-05T13:00:00Z' }), [])).toBe(true)
    expect(finished(session('refine', 42), issue({ state: 'CLOSED' }), [])).toBe(true)
  })

  test('plan: once the plan is written (Plan ready) or further along', () => {
    const plan = { steps: [{ title: 'Step 1', done: false }], approachChoice: false }
    const planSession = { startedAt: '2026-10-05T12:00:00.000Z' }
    expect(finished(session('plan', 42), issue({}, { planSession }), [])).toBe(false)
    expect(finished(session('plan', 42), issue({}, { planSession, plan, planUpdatedAt: '2026-10-05T12:30:00Z' }), [])).toBe(true)
    expect(PLAN_DONE).not.toContain('todo')
  })

  test('promote: once its report is no longer open', () => {
    expect(finished(session('promote', 51), undefined, [report(51)])).toBe(false)
    expect(finished(session('promote', 51), undefined, [report(50)])).toBe(true)
  })

  test('scout: once an open report newer than the session exists', () => {
    expect(finished(session('scout', null), undefined, [report(50)])).toBe(false)
    expect(finished(session('scout', null), undefined, [report(50), report(52, '2026-10-05T12:30:00Z')])).toBe(true)
  })
})
