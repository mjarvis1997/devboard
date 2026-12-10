import { describe, expect, test } from 'bun:test'
import { finished, PLAN_DONE } from './finished'
import { deriveStage, type GhIssue } from './stage'
import type { BoardIssue, ScoutReport, Session } from './types'

function issue(over: Partial<GhIssue> = {}): BoardIssue {
  const base: GhIssue = { number: 42, title: 't', url: 'u', state: 'OPEN', createdAt: '', closedAt: null, commentCount: 0, labels: [], assignees: [], status: null, ...over }
  return { ...deriveStage(base, [], { plan: null, workSession: false, workTree: false }), claimStale: false }
}

function session(verb: string, issue: number | null, over: Partial<Session> = {}): Session {
  const at = '2026-10-05T12:00:00.000Z'
  return { name: '', verb, issue, state: 'idle', waitingOn: null, sessionId: null, remoteUrl: null, lastEvent: 'Stop', lastEventAt: at, startedAt: at, ...over }
}

const report = (number: number, createdAt = '2026-10-05T11:00:00Z'): ScoutReport => ({ number, title: 'Scout: code', url: 'u', createdAt, commentCount: 0 })

describe('finished', () => {
  test('only idle sessions finish', () => {
    expect(finished(session('refine', 42, { state: 'running' }), issue({ status: 'To Do' }), [])).toBe(false)
  })

  test('refine: once the issue left Backlog', () => {
    expect(finished(session('refine', 42), issue(), [])).toBe(false)
    expect(finished(session('refine', 42), issue({ status: 'To Do' }), [])).toBe(true)
    expect(finished(session('refine', 42), issue({ state: 'CLOSED' }), [])).toBe(true)
  })

  test('plan: once the plan is ready (In Review) or further along', () => {
    expect(finished(session('plan', 42), issue({ status: 'In Progress' }), [])).toBe(false)
    expect(finished(session('plan', 42), issue({ status: 'In Review' }), [])).toBe(true)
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
