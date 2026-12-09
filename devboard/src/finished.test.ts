import { describe, expect, test } from 'bun:test'
import { closedPlanActions, finished } from './finished'
import { deriveStage, type GhIssue } from './stage'
import type { BoardIssue, ScoutReport, Session } from './types'

function issue(over: Partial<GhIssue> = {}): BoardIssue {
  const base: GhIssue = { number: 42, title: 't', url: 'u', state: 'OPEN', createdAt: '', closedAt: null, commentCount: 0, labels: [], assignees: [], status: null, ...over }
  return { ...deriveStage(base, []), claimStale: false }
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

  test('promote: once its report is no longer open', () => {
    expect(finished(session('promote', 51), undefined, [report(51)])).toBe(false)
    expect(finished(session('promote', 51), undefined, [report(50)])).toBe(true)
  })

  test('scout: once an open report newer than the session exists', () => {
    expect(finished(session('scout', null), undefined, [report(50)])).toBe(false)
    expect(finished(session('scout', null), undefined, [report(50), report(52, '2026-10-05T12:30:00Z')])).toBe(true)
  })
})

describe('closedPlanActions', () => {
  const rejected = (over: Partial<BoardIssue> = {}): BoardIssue => ({ ...issue({ status: 'In Review', assignees: [{ login: 'me', avatarUrl: '' }] }), planClosedAt: '2026-10-05T13:00:00Z', ...over })

  test('stops the plan session that wrote it and releases your claim', () => {
    expect(closedPlanActions(rejected(), 'me', [session('plan', 42)])).toEqual({ stopPlan: true, release: true })
    expect(closedPlanActions(rejected(), 'me', [])).toEqual({ stopPlan: false, release: true })
  })

  test('leaves a session started after the close, and anything without a closed plan', () => {
    const later = session('plan', 42, { startedAt: '2026-10-05T14:00:00Z' })
    expect(closedPlanActions(rejected(), 'me', [later])).toEqual({ stopPlan: false, release: false })
    expect(closedPlanActions(rejected({ planClosedAt: null }), 'me', [session('plan', 42)])).toEqual({ stopPlan: false, release: false })
  })

  test("never releases another dev's claim or a status moved on by hand", () => {
    expect(closedPlanActions(rejected(), 'other', []).release).toBe(false)
    expect(closedPlanActions(rejected(), null, []).release).toBe(false)
    expect(closedPlanActions(rejected({ status: 'Backlog' }), 'me', []).release).toBe(false)
  })
})
