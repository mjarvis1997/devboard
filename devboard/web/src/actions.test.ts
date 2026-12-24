import { describe, expect, test } from 'bun:test'
import type { BoardIssue, Session } from '../../src/types'
import { cardActions } from './actions'

function todo(over: Partial<BoardIssue> = {}): BoardIssue {
  return {
    id: '7',
    title: 't',
    url: 'u',
    labels: [],
    assignees: [],
    updatedAt: '',
    stage: 'todo',
    waitingOnHuman: false,
    needsApproachChoice: false,
    changesRequested: false,
    mergeConflict: false,
    stepsDone: null,
    stepsTotal: null,
    completedAt: null,
    claimedBy: [],
    workPr: null,
    hasPlan: false,
    refined: false,
    teammate: false,
    ...over,
  }
}

function session(verb: string): Session {
  return { name: `db-${verb}-7`, verb, issue: '7', state: 'running', waitingOn: null, sessionId: null, runner: 'claude', joinUrl: null, lastEvent: null, lastEventAt: '', startedAt: '' }
}

const labels = (issue: BoardIssue, live: Session[] = []) => cardActions(issue, live, null, false).map((a) => a.label)

describe('cardActions on a To Do card', () => {
  test('unrefined: Refine, then Plan', () => {
    expect(labels(todo())).toEqual(['Refine', 'Plan'])
  })
  test('refined on this machine: only Plan', () => {
    expect(labels(todo({ refined: true }))).toEqual(['Plan'])
  })
  test('a running refine session hides Refine', () => {
    expect(labels(todo(), [session('refine')])).toEqual(['Plan', 'Stop refine'])
  })
  test("a teammate's card drops the launches", () => {
    expect(labels(todo({ teammate: true }))).toEqual([])
  })
})
