import { expect, test } from 'bun:test'
import { attention } from './attention'
import type { BoardIssue, Session } from './types'

const session = (over: Partial<Session>): Session => ({ name: 'x', verb: 'plan', issue: '1', state: 'running', waitingOn: null, sessionId: null, runner: 'claude', joinUrl: null, lastEvent: null, lastEventAt: '', startedAt: '', ...over })
const issue = (id: string, stage: BoardIssue['stage']) => ({ id, stage }) as BoardIssue

test('waiting sessions only, not idle plan sessions whose plan is done', () => {
  const sessions = [
    session({ name: 'a', state: 'waiting', verb: 'work', issue: '1' }),
    // Finished: the board closes it, so it is not counted.
    session({ name: 'b', state: 'idle', verb: 'plan', issue: '2' }),
    // Still planning: idle, but no plan yet.
    session({ name: 'c', state: 'idle', verb: 'plan', issue: '3' }),
    // Work that finished is not counted.
    session({ name: 'd', state: 'idle', verb: 'work', issue: '4' }),
    session({ name: 'e', state: 'running', verb: 'plan', issue: '5' }),
  ]
  const issues = [issue('2', 'plan_review'), issue('3', 'planning'), issue('4', 'work_review'), issue('5', 'plan_review')]
  expect(attention({ sessions })).toBe(1)
  expect(attention({ sessions: [] })).toBe(0)
})
