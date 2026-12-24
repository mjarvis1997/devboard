import { expect, test } from 'bun:test'
import type { BoardIssue, Session, Snapshot } from './types'
import { groupByOwner, waitingRows, type WaitingRow } from './waiting'

const issue = (n: number, over: Partial<BoardIssue>) => ({ id: String(n), title: `Ticket ${n}`, assignees: [], workPr: null, hasPlan: false, ...over }) as BoardIssue
const session = (name: string, issue: number, over: Partial<Session>) => ({ name, issue: String(issue), state: 'running', waitingOn: null, ...over }) as Session
const board = (issues: BoardIssue[], sessions: Session[]) => ({ login: 'me', issues, sessions }) as Snapshot

test('waiting sessions come first, then reviews, with their titles and reasons', () => {
  const pr = { number: 9, url: 'https://github.com/o/r/pull/9', state: 'OPEN', isDraft: false } as const
  const rows = waitingRows(
    board(
      [
        issue(1, { stage: 'plan_review', waitingOnHuman: true, hasPlan: true, needsApproachChoice: true }),
        issue(2, { stage: 'working', waitingOnHuman: false }),
        issue(4, { stage: 'work_review', waitingOnHuman: true, workPr: pr, changesRequested: true }),
        issue(5, { stage: 'plan_review', waitingOnHuman: true }),
      ],
      [session('af-work-2', 2, { state: 'waiting', waitingOn: 'question' }), session('af-plan-3', 3, { state: 'idle' })],
    ),
  )
  expect(rows.map((r) => [r.issue, r.title, r.owner, r.why])).toEqual([
    ['2', 'Ticket 2', 'me', 'question'],
    ['1', 'Ticket 1', null, 'plan ready: choose an approach'],
    ['4', 'Ticket 4', null, 'work review: changes requested, re-work'],
    ['5', 'Ticket 5', null, 'plan ready'],
  ])
  // A plan review links the plan page when the plan is on this machine; a work review its PR.
  expect(rows.slice(1).map((r) => r.kind === 'review' && [r.plan, r.pr])).toEqual([
    ['/plan/1', null],
    [null, pr],
    [null, null],
  ])
})

test('no review row while a review session works on the PR; its own waiting session still shows', () => {
  const rows = waitingRows(board([issue(4, { stage: 'work_review', waitingOnHuman: false, reviewing: true })], [session('af-review-4', 4, { state: 'waiting', waitingOn: 'permission' })]))
  expect(rows.map((r) => [r.kind, r.issue])).toEqual([['session', '4']])
})

test('a waiting session belongs to the first assignee when your login is unknown', () => {
  const b = { ...board([issue(2, { assignees: [{ login: 'alice', avatarUrl: '' }] })], [session('af-work-2', 2, { state: 'waiting' })]), login: null }
  expect(waitingRows(b).map((r) => r.owner)).toEqual(['alice'])
})

test('groupByOwner puts you first, other devs alphabetically, unclaimed last, keeping row order', () => {
  const row = (key: string, owner: string | null) => ({ key, owner }) as WaitingRow
  const groups = groupByOwner([row('a', null), row('b', 'zed'), row('c', 'me'), row('d', 'alice'), row('e', 'zed'), row('f', 'me')], 'me')
  expect(groups.map((g) => [g.owner, g.rows.map((r) => r.key)])).toEqual([
    ['me', ['c', 'f']],
    ['alice', ['d']],
    ['zed', ['b', 'e']],
    [null, ['a']],
  ])
})
