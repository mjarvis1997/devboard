import { describe, expect, test } from 'bun:test'
import { backlogIssues, deriveStage, keepRecentDone, onBoard, type Issue, type Pull, type LocalState, type PlanSummary } from './stage'
import { DEFAULT_BRANCH_PREFIX as P } from './config'
import { workBranch } from './traces'

function issue(over: Partial<Issue> = {}): Issue {
  return {
    number: 42,
    title: 'A ticket',
    url: 'https://github.com/o/r/issues/42',
    state: 'OPEN',
    createdAt: '2026-10-01T00:00:00Z',
    closedAt: null,
    commentCount: 0,
    labels: [],
    assignees: [],
    updatedAt: '2026-10-01T00:00:00Z',
    ...over,
  }
}

let nextPr = 100
function pr(headRefName: string, over: Partial<Pull> = {}): Pull {
  const number = nextPr++
  return {
    number,
    url: `https://github.com/o/r/pull/${number}`,
    headRefName,
    isDraft: false,
    state: 'OPEN',
    mergedAt: null,
    closedAt: null,
    reviewDecision: 'REVIEW_REQUIRED',
    mergeable: 'MERGEABLE',
    ...over,
  }
}

const merged = (at = '2026-10-01T00:00:00Z') => ({ state: 'MERGED' as const, mergedAt: at })

// A plan with `done` of `total` steps ticked.
function plan(done: number, total: number, approachChoice = false): PlanSummary {
  return { steps: Array.from({ length: total }, (_, i) => ({ title: `Step ${i + 1}`, done: i < done })), approachChoice }
}

const NONE: LocalState = { plan: null, workSession: false, workTree: false, planSession: null, planUpdatedAt: null, refined: false, reviewSession: null }
const PLANNED_AT = '2026-10-05T00:00:00Z'
const withPlan = (p: PlanSummary, workSession = false): LocalState => ({ ...NONE, plan: p, workSession, planUpdatedAt: PLANNED_AT })
// A live plan session started at `startedAt`.
const planning = (startedAt: string, local: LocalState = NONE): LocalState => ({ ...local, planSession: { startedAt } })

describe('deriveStage', () => {
  test('refined passes through from local state, in To Do and later stages', () => {
    expect(deriveStage(issue(), [], NONE, P)).toMatchObject({ stage: 'todo', refined: false })
    expect(deriveStage(issue(), [], { ...NONE, refined: true }, P)).toMatchObject({ stage: 'todo', refined: true })
    expect(deriveStage(issue(), [], { ...withPlan(plan(0, 3)), refined: true }, P)).toMatchObject({ stage: 'plan_review', refined: true })
    expect(deriveStage(issue({ state: 'CLOSED' }), [], { ...NONE, refined: true }, P)).toMatchObject({ stage: 'done', refined: true })
  })

  test('no PRs, sessions, or plan is To Do', () => {
    expect(deriveStage(issue(), [], NONE, P).stage).toBe('todo')
  })

  test('a local plan file is plan review, waiting on a human', () => {
    const s = deriveStage(issue(), [], withPlan(plan(0, 3)), P)
    expect(s).toMatchObject({ stage: 'plan_review', waitingOnHuman: true, hasPlan: true, stepsDone: 0, stepsTotal: 3 })
  })

  test('a live plan session is planning until the plan is written after it started', () => {
    expect(deriveStage(issue(), [], planning('2026-10-06T00:00:00Z'), P).stage).toBe('planning')
    // A re-plan: the plan file predates the session.
    expect(deriveStage(issue(), [], planning('2026-10-06T00:00:00Z', withPlan(plan(0, 3))), P).stage).toBe('planning')
    // The session wrote the plan: an idle plan session no longer holds the card.
    expect(deriveStage(issue(), [], planning('2026-10-04T00:00:00Z', withPlan(plan(0, 3))), P).stage).toBe('plan_review')
  })

  test('a ticked step, a live work session, or the work worktree is working, even beside a plan session', () => {
    expect(deriveStage(issue(), [], withPlan(plan(1, 3)), P).stage).toBe('working')
    expect(deriveStage(issue(), [], withPlan(plan(0, 3), true), P).stage).toBe('working')
    expect(deriveStage(issue(), [], { ...NONE, workSession: true }, P).stage).toBe('working')
    expect(deriveStage(issue(), [], { ...NONE, workTree: true }, P).stage).toBe('working')
    expect(deriveStage(issue(), [], planning('2026-10-06T00:00:00Z', { ...NONE, workSession: true }), P).stage).toBe('working')
  })

  test('the approach marker flags a plan in review only', () => {
    expect(deriveStage(issue(), [], withPlan(plan(0, 2, true)), P).needsApproachChoice).toBe(true)
    expect(deriveStage(issue(), [], withPlan(plan(1, 2, true)), P).needsApproachChoice).toBe(false)
  })

  test('changes requested on a ready work PR, but not while its draft is reworked', () => {
    const ready = deriveStage(issue(), [pr(workBranch('42', 'x', P), { reviewDecision: 'CHANGES_REQUESTED' })], NONE, P)
    expect(ready.stage).toBe('work_review')
    expect(ready.changesRequested).toBe(true)
    const draft = deriveStage(issue(), [pr(workBranch('42', 'x', P), { isDraft: true, reviewDecision: 'CHANGES_REQUESTED' })], NONE, P)
    expect(draft.stage).toBe('working')
    expect(draft.changesRequested).toBe(false)
  })

  test('merge conflict on an open work PR, draft or ready; not while UNKNOWN or once merged', () => {
    const draft = deriveStage(issue(), [pr(workBranch('42', 'x', P), { isDraft: true, mergeable: 'CONFLICTING' })], NONE, P)
    expect(draft.stage).toBe('working')
    expect(draft.mergeConflict).toBe(true)
    expect(deriveStage(issue(), [pr(workBranch('42', 'x', P), { mergeable: 'CONFLICTING' })], NONE, P).mergeConflict).toBe(true)
    expect(deriveStage(issue(), [pr(workBranch('42', 'x', P), { mergeable: 'UNKNOWN' })], NONE, P).mergeConflict).toBe(false)
    expect(deriveStage(issue(), [pr(workBranch('42', 'x', P), { ...merged(), mergeable: 'CONFLICTING' })], NONE, P).mergeConflict).toBe(false)
  })

  test('draft work PR is working, with progress from the plan ticks', () => {
    const s = deriveStage(issue(), [pr(workBranch('42', 'a ticket', P), { isDraft: true })], withPlan(plan(2, 3)), P)
    expect(s.stage).toBe('working')
    expect(s.stepsDone).toBe(2)
    expect(s.stepsTotal).toBe(3)
    expect(s.workPr?.isDraft).toBe(true)
  })

  test('a review session working on the ready PR holds it out of Waiting on you until it goes idle', () => {
    const ready = [pr(workBranch('42', 'a ticket', P))]
    const reviewing = deriveStage(issue(), ready, { ...NONE, reviewSession: { idle: false } }, P)
    expect([reviewing.stage, reviewing.reviewing, reviewing.waitingOnHuman]).toEqual(['work_review', true, false])
    const posted = deriveStage(issue(), ready, { ...NONE, reviewSession: { idle: true } }, P)
    expect([posted.reviewing, posted.waitingOnHuman]).toEqual([false, true])
    // Not reviewing once the PR is back to draft.
    const draft = deriveStage(issue(), [pr(workBranch('42', 'a ticket', P), { isDraft: true })], { ...NONE, reviewSession: { idle: false } }, P)
    expect(draft.reviewing).toBe(false)
  })

  test('ready work PR is work review, waiting on a human', () => {
    const s = deriveStage(issue(), [pr(workBranch('42', 'a ticket', P))], withPlan(plan(3, 3)), P)
    expect(s.stage).toBe('work_review')
    expect(s.waitingOnHuman).toBe(true)
    expect(s.needsApproachChoice).toBe(false)
  })

  test('merged work PR is done, completed when it merged, and keeps its plan', () => {
    const s = deriveStage(issue(), [pr(workBranch('42', 'a ticket', P), merged('2026-10-02T00:00:00Z'))], withPlan(plan(3, 3)), P)
    expect(s.stage).toBe('done')
    expect(s.completedAt).toBe('2026-10-02T00:00:00Z')
    expect(s.hasPlan).toBe(true)
  })

  test('closed issue is done, whatever its PRs and plan, completed when it closed', () => {
    const s = deriveStage(issue({ state: 'CLOSED', closedAt: '2026-10-02T00:00:00Z' }), [pr(workBranch('42', 'x', P))], withPlan(plan(0, 2)), P)
    expect(s.stage).toBe('done')
    expect(s.waitingOnHuman).toBe(false)
    expect(s.completedAt).toBe('2026-10-02T00:00:00Z')
  })

  test('only done issues have a completedAt', () => {
    expect(deriveStage(issue(), [], NONE, P).completedAt).toBeNull()
  })

  test('keepRecentDone keeps every in-flight issue and the latest done ones', () => {
    const closed = (number: number, day: number) =>
      deriveStage(issue({ number, state: 'CLOSED', closedAt: `2026-10-0${day}T00:00:00Z` }), [], NONE, P)
    const todo = deriveStage(issue({ number: 1 }), [], NONE, P)
    const kept = keepRecentDone([closed(10, 1), todo, closed(11, 3), closed(12, 2)], 2)
    expect(kept.map((i) => i.id)).toEqual(['1', '11', '12'])
  })

  test("other issues' PRs and non-ticket branches, old plan branches included, are ignored", () => {
    const s = deriveStage(issue(), [
      pr(`${P}plan-42`),
      pr(workBranch('4', 'other', P)),
      pr(`${P}issue-skill`),
      pr('feature/42-x'),
    ], NONE, P)
    expect(s.stage).toBe('todo')
    expect(s.workPr).toBeNull()
  })

  test('a configured prefix finds its own work PRs and ignores the default', () => {
    const custom = pr(workBranch('42', 'x', 'feature/'), { isDraft: true })
    expect(deriveStage(issue(), [custom], NONE, 'feature/').workPr?.number).toBe(custom.number)
    expect(deriveStage(issue(), [custom], NONE, P).workPr).toBeNull()
    expect(deriveStage(issue(), [pr(workBranch('42', 'x', P))], NONE, 'feature/').workPr).toBeNull()
  })

  test('resume: the open work PR wins over an earlier merged one', () => {
    const open = pr(workBranch('42', 'x', P), { isDraft: true })
    const s = deriveStage(issue(), [pr(workBranch('42', 'x', P), merged()), open], NONE, P)
    expect(s.stage).toBe('working')
    expect(s.workPr?.number).toBe(open.number)
  })

  test('claimedBy lists assignee logins', () => {
    const s = deriveStage(issue({ assignees: [{ login: 'alice', avatarUrl: 'a' }] }), [], NONE, P)
    expect(s.claimedBy).toEqual(['alice'])
  })
})

describe('onBoard', () => {
  const alice = [{ login: 'alice', avatarUrl: 'a' }]

  test('an open issue is on the board only when assigned; a closed one always is', () => {
    expect(onBoard(issue())).toBe(false)
    expect(onBoard(issue({ assignees: alice }))).toBe(true)
    expect(onBoard(issue({ state: 'CLOSED' }))).toBe(true)
  })
})

describe('backlogIssues', () => {
  test('open unassigned issues only, most recently updated first', () => {
    const alice = [{ login: 'alice', avatarUrl: 'a' }]
    const bug = [{ name: 'bug', color: 'f00' }]
    const older = issue({ number: 1, labels: bug, updatedAt: '2026-10-01T00:00:00Z', commentCount: 3 })
    const newer = issue({ number: 2, updatedAt: '2026-10-03T00:00:00Z' })
    const taken = issue({ number: 3, assignees: alice })
    const closed = issue({ number: 4, state: 'CLOSED' })
    const backlog = backlogIssues([older, taken, newer, closed])
    expect(backlog.map((i) => i.id)).toEqual(['2', '1'])
    expect(backlog[1]).toEqual({ id: '1', title: 'A ticket', url: older.url, labels: bug, createdAt: older.createdAt, updatedAt: '2026-10-01T00:00:00Z', commentCount: 3, refined: false })
  })

  test('refined comes from the predicate, false without one', () => {
    const backlog = backlogIssues([issue({ number: 1 }), issue({ number: 2 })], (id) => id === '2')
    expect(backlog.map((i) => [i.id, i.refined])).toEqual([['1', false], ['2', true]])
    expect(backlogIssues([issue({ number: 1 })])[0].refined).toBe(false)
  })
})
