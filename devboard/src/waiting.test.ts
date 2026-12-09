import { expect, test } from 'bun:test'
import type { BoardIssue, Session, Snapshot } from './types'
import { groupByOwner, waitingRows, type WaitingRow } from './waiting'

const issue = (number: number, over: Partial<BoardIssue>) => ({ number, title: `Ticket ${number}`, assignees: [], planPr: null, workPr: null, ...over }) as BoardIssue
const session = (name: string, issue: number, over: Partial<Session>) => ({ name, issue, state: 'running', waitingOn: null, ...over }) as Session
const board = (issues: BoardIssue[], sessions: Session[]) => ({ login: 'me', issues, sessions }) as Snapshot

test('waiting sessions come first, then reviews, with their titles and reasons', () => {
  const pr = { number: 9, url: 'https://github.com/o/r/pull/9', state: 'OPEN', isDraft: false, overviewUrl: null } as const
  const rows = waitingRows(
    board(
      [
        issue(1, { stage: 'plan_review', waitingOnHuman: true, planPr: pr, changesRequested: true }),
        issue(2, { stage: 'working', waitingOnHuman: false }),
      ],
      [session('af-work-2', 2, { state: 'waiting', waitingOn: 'question' }), session('af-plan-3', 3, { state: 'idle' })],
    ),
  )
  expect(rows.map((r) => [r.issue, r.title, r.owner, r.why])).toEqual([
    [2, 'Ticket 2', 'me', 'question'],
    [1, 'Ticket 1', null, 'plan review: changes requested, re-plan'],
  ])
  expect(rows[1].kind === 'review' && rows[1].pr).toEqual(pr)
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
