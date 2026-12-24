import { describe, expect, test } from 'bun:test'
import { finished, planClash, PLAN_DONE } from './finished'
import { DEFAULT_BRANCH_PREFIX as P } from './config'
import { deriveStage, type Issue, type LocalState } from './stage'
import type { BoardIssue, Session } from './types'

const NONE: LocalState = { plan: null, workSession: false, workTree: false, planSession: null, planUpdatedAt: null, refined: false, reviewSession: null }

function issue(over: Partial<Issue> = {}, local: Partial<LocalState> = {}): BoardIssue {
  const base: Issue = { number: 42, title: 't', url: 'u', state: 'OPEN', createdAt: '', closedAt: null, updatedAt: '2026-10-05T11:00:00Z', commentCount: 0, labels: [], assignees: [], ...over }
  return { ...deriveStage(base, [], { ...NONE, ...local }, P), teammate: false }
}

function session(verb: string, issue: string | null, over: Partial<Session> = {}): Session {
  const at = '2026-10-05T12:00:00.000Z'
  return { name: '', verb, issue, state: 'idle', waitingOn: null, sessionId: null, runner: 'claude', joinUrl: null, lastEvent: 'Stop', lastEventAt: at, startedAt: at, ...over }
}

describe('finished', () => {
  test('only idle sessions finish', () => {
    expect(finished(session('refine', '42', { state: 'running' }), issue({ updatedAt: '2026-10-05T13:00:00Z' }))).toBe(false)
  })

  test('refine: once the issue is closed or changed since the session started', () => {
    expect(finished(session('refine', '42'), issue())).toBe(false)
    expect(finished(session('refine', '42'), issue({ updatedAt: '2026-10-05T13:00:00Z' }))).toBe(true)
    expect(finished(session('refine', '42'), issue({ state: 'CLOSED' }))).toBe(true)
  })

  test('plan: once the plan is written (Plan ready) or further along', () => {
    const plan = { steps: [{ title: 'Step 1', done: false }], approachChoice: false }
    const planSession = { startedAt: '2026-10-05T12:00:00.000Z' }
    expect(finished(session('plan', '42'), issue({}, { planSession }))).toBe(false)
    expect(finished(session('plan', '42'), issue({}, { planSession, plan, planUpdatedAt: '2026-10-05T12:30:00Z' }))).toBe(true)
    expect(PLAN_DONE).not.toContain('todo')
  })

  test('review: as soon as it is idle, since it runs one turn', () => {
    expect(finished(session('review', '42'), issue())).toBe(true)
    expect(finished(session('review', '42', { state: 'running' }), issue())).toBe(false)
  })
})

describe('planClash', () => {
  test('work clashes with a plan or review session that is not idle', () => {
    expect(planClash('work', '42', [session('review', '42', { state: 'running' })])?.verb).toBe('review')
    expect(planClash('work', '42', [session('review', '42', { state: 'waiting' })])?.verb).toBe('review')
    expect(planClash('work', '42', [session('review', '42')])).toBeUndefined()
    expect(planClash('work', '42', [session('review', '7', { state: 'running' })])).toBeUndefined()
    expect(planClash('review', '42', [session('work', '42', { state: 'running' })])).toBeUndefined()
  })
})
