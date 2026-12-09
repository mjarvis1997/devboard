import { describe, expect, test } from 'bun:test'
import { deriveStage, keepRecentDone, splitScoutReports, type GhIssue, type GhPull } from './stage'
import { APPROACH_MARKER, BRANCH_PREFIX, planBranch, STATUS, stepComment, workBranch } from './traces'

function issue(over: Partial<GhIssue> = {}): GhIssue {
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
    status: null,
    ...over,
  }
}

let nextPr = 100
function pr(headRefName: string, over: Partial<GhPull> = {}): GhPull {
  const number = nextPr++
  return {
    number,
    url: `https://github.com/o/r/pull/${number}`,
    headRefName,
    headRefOid: 'abc123',
    isDraft: false,
    state: 'OPEN',
    mergedAt: null,
    closedAt: null,
    body: '',
    reviewDecision: 'REVIEW_REQUIRED',
    mergeable: 'MERGEABLE',
    comments: [],
    files: [],
    ...over,
  }
}

const merged = (at = '2026-10-01T00:00:00Z') => ({ state: 'MERGED' as const, mergedAt: at })

const closed = (at = '2026-10-02T00:00:00Z') => ({ state: 'CLOSED' as const, closedAt: at })

describe('deriveStage', () => {
  test('a plan PR closed unmerged sends an In Review issue back to To Do', () => {
    const s = deriveStage(issue({ status: STATUS.inReview }), [pr(planBranch(42), closed('2026-10-01T00:00:00Z')), pr(planBranch(42), closed())])
    expect(s.stage).toBe('todo')
    expect(s.planPr).toBeNull()
    expect(s.planClosedAt).toBe('2026-10-02T00:00:00Z')
    // A re-plan running again, or a later open or merged plan PR, wins.
    expect(deriveStage(issue({ status: STATUS.inProgress }), [pr(planBranch(42), closed())]).stage).toBe('planning')
    expect(deriveStage(issue({ status: STATUS.inReview }), [pr(planBranch(42), closed()), pr(planBranch(42))])).toMatchObject({ stage: 'plan_review', planClosedAt: null })
    expect(deriveStage(issue({ status: STATUS.inReview }), [pr(planBranch(42), closed()), pr(planBranch(42), merged())]).planClosedAt).toBeNull()
  })

  test('no PRs falls back to Status', () => {
    expect(deriveStage(issue(), []).stage).toBe('backlog')
    expect(deriveStage(issue({ status: 'Backlog' }), []).stage).toBe('backlog')
    expect(deriveStage(issue({ status: STATUS.todo }), []).stage).toBe('todo')
    expect(deriveStage(issue({ status: STATUS.inProgress }), []).stage).toBe('planning')
  })

  test('open plan PR is plan review, waiting on a human', () => {
    const s = deriveStage(issue({ status: STATUS.inReview }), [pr(planBranch(42))])
    expect(s.stage).toBe('plan_review')
    expect(s.waitingOnHuman).toBe(true)
    expect(s.planPr?.state).toBe('OPEN')
  })

  test('plan PR flags: approach choice and changes requested', () => {
    const s = deriveStage(issue(), [
      pr(planBranch(42), { body: `- **${APPROACH_MARKER}**: see Decisions`, reviewDecision: 'CHANGES_REQUESTED' }),
    ])
    expect(s.needsApproachChoice).toBe(true)
    expect(s.changesRequested).toBe(true)
  })

  test('flags are off once the plan PR merged', () => {
    const s = deriveStage(issue(), [
      pr(planBranch(42), { ...merged(), body: APPROACH_MARKER, reviewDecision: 'CHANGES_REQUESTED' }),
    ])
    expect(s.needsApproachChoice).toBe(false)
    expect(s.changesRequested).toBe(false)
  })

  test('changes requested on a ready work PR, but not while its draft is reworked', () => {
    const plan = pr(planBranch(42), merged())
    const ready = deriveStage(issue(), [plan, pr(workBranch(42, 'x'), { reviewDecision: 'CHANGES_REQUESTED' })])
    expect(ready.stage).toBe('work_review')
    expect(ready.changesRequested).toBe(true)
    const draft = deriveStage(issue(), [plan, pr(workBranch(42, 'x'), { isDraft: true, reviewDecision: 'CHANGES_REQUESTED' })])
    expect(draft.stage).toBe('working')
    expect(draft.changesRequested).toBe(false)
  })

  test('merge conflict on an open plan or work PR, draft or ready', () => {
    const plan = deriveStage(issue(), [pr(planBranch(42), { mergeable: 'CONFLICTING' })])
    expect(plan.stage).toBe('plan_review')
    expect(plan.mergeConflict).toBe(true)
    const done = pr(planBranch(42), merged())
    const draft = deriveStage(issue(), [done, pr(workBranch(42, 'x'), { isDraft: true, mergeable: 'CONFLICTING' })])
    expect(draft.stage).toBe('working')
    expect(draft.mergeConflict).toBe(true)
    const ready = deriveStage(issue(), [done, pr(workBranch(42, 'x'), { mergeable: 'CONFLICTING' })])
    expect(ready.stage).toBe('work_review')
    expect(ready.mergeConflict).toBe(true)
  })

  test('no merge conflict while UNKNOWN or once the PR merged', () => {
    expect(deriveStage(issue(), [pr(planBranch(42), { mergeable: 'UNKNOWN' })]).mergeConflict).toBe(false)
    const s = deriveStage(issue(), [pr(planBranch(42), { ...merged(), mergeable: 'CONFLICTING' })])
    expect(s.workPr).toBeNull()
    expect(s.mergeConflict).toBe(false)
  })

  test('merged plan, no work PR is ready to work', () => {
    const s = deriveStage(issue({ status: STATUS.inReview }), [pr(planBranch(42), merged())])
    expect(s.stage).toBe('ready_to_work')
    expect(s.waitingOnHuman).toBe(false)
  })

  test('merged plan and In Progress is working (before the first push)', () => {
    expect(deriveStage(issue({ status: STATUS.inProgress }), [pr(planBranch(42), merged())]).stage).toBe('working')
  })

  test('draft work PR is working, with step progress', () => {
    const s = deriveStage(issue({ status: STATUS.inProgress }), [
      pr(planBranch(42), merged()),
      pr(workBranch(42, 'a ticket'), {
        isDraft: true,
        comments: [stepComment(1, 3, 'First'), 'looks good', stepComment(2, 3, 'Second', 'Details'), 'nit: rename'],
      }),
    ])
    expect(s.stage).toBe('working')
    expect(s.stepsDone).toBe(2)
    expect(s.stepsTotal).toBe(3)
    expect(s.workPr?.isDraft).toBe(true)
  })

  test('ready work PR is work review, waiting on a human', () => {
    const s = deriveStage(issue({ status: STATUS.inReview }), [pr(planBranch(42), merged()), pr(workBranch(42, 'a ticket'))])
    expect(s.stage).toBe('work_review')
    expect(s.waitingOnHuman).toBe(true)
  })

  test('merged work PR is done, completed when it merged', () => {
    const s = deriveStage(issue(), [pr(planBranch(42), merged()), pr(workBranch(42, 'a ticket'), merged('2026-10-02T00:00:00Z'))])
    expect(s.stage).toBe('done')
    expect(s.completedAt).toBe('2026-10-02T00:00:00Z')
  })

  test('closed issue is done, whatever its PRs, completed when it closed', () => {
    const s = deriveStage(issue({ state: 'CLOSED', closedAt: '2026-10-02T00:00:00Z' }), [pr(planBranch(42))])
    expect(s.stage).toBe('done')
    expect(s.waitingOnHuman).toBe(false)
    expect(s.completedAt).toBe('2026-10-02T00:00:00Z')
  })

  test('only done issues have a completedAt', () => {
    expect(deriveStage(issue({ status: STATUS.todo }), []).completedAt).toBeNull()
  })

  test('keepRecentDone keeps every in-flight issue and the latest done ones', () => {
    const closed = (number: number, day: number) =>
      deriveStage(issue({ number, state: 'CLOSED', closedAt: `2026-10-0${day}T00:00:00Z` }), [])
    const todo = deriveStage(issue({ number: 1, status: STATUS.todo }), [])
    const kept = keepRecentDone([closed(10, 1), todo, closed(11, 3), closed(12, 2)], 2)
    expect(kept.map((i) => i.number)).toEqual([1, 11, 12])
  })

  test("other issues' PRs and non-ticket branches are ignored", () => {
    const s = deriveStage(issue({ status: STATUS.todo }), [
      pr(planBranch(420)),
      pr(workBranch(4, 'other')),
      pr(`${BRANCH_PREFIX}issue-skill`),
      pr('feature/42-x'),
    ])
    expect(s.stage).toBe('todo')
    expect(s.planPr).toBeNull()
    expect(s.workPr).toBeNull()
  })

  test('re-plan: the open plan PR wins over an earlier merged one', () => {
    const open = pr(planBranch(42))
    const s = deriveStage(issue(), [pr(planBranch(42), merged()), open])
    expect(s.stage).toBe('plan_review')
    expect(s.planPr?.number).toBe(open.number)
  })

  test('several merged plan PRs: the latest is used', () => {
    const latest = pr(planBranch(42), merged('2026-10-02T00:00:00Z'))
    const s = deriveStage(issue(), [pr(planBranch(42), merged('2026-09-01T00:00:00Z')), latest])
    expect(s.planPr?.number).toBe(latest.number)
  })

  test('plan PR links its OVERVIEW.md at the head commit, open or merged', () => {
    const files = ['plans/todo/2026-10-05-x/01-a.md', 'plans/todo/2026-10-05-x/OVERVIEW.md']
    const url = 'https://github.com/o/r/blob/abc123/plans/todo/2026-10-05-x/OVERVIEW.md'
    expect(deriveStage(issue(), [pr(planBranch(42), { files })]).planPr?.overviewUrl).toBe(url)
    expect(deriveStage(issue(), [pr(planBranch(42), { files, ...merged() })]).planPr?.overviewUrl).toBe(url)
  })

  test('plan PR without an OVERVIEW.md has no overview link', () => {
    const s = deriveStage(issue(), [pr(planBranch(42), { files: ['plans/todo/2026-01-01-x.md'] })])
    expect(s.planPr?.overviewUrl).toBeNull()
  })

  test('work PR never has an overview link, even when it ticks one', () => {
    const work = pr(workBranch(42, 'x'), { isDraft: true, files: ['plans/todo/2026-10-05-x/OVERVIEW.md'] })
    expect(deriveStage(issue(), [pr(planBranch(42), merged()), work]).workPr?.overviewUrl).toBeNull()
  })

  test('claimedBy lists assignee logins', () => {
    const s = deriveStage(issue({ assignees: [{ login: 'alice', avatarUrl: 'a' }] }), [])
    expect(s.claimedBy).toEqual(['alice'])
  })
})

describe('splitScoutReports', () => {
  const scout = [{ name: 'scout', color: '5319e7' }]

  test('open scout reports leave the pipeline, newest first; closed ones are dropped', () => {
    const older = issue({ number: 50, labels: scout, createdAt: '2026-10-01T00:00:00Z', commentCount: 2 })
    const newer = issue({ number: 51, labels: scout, createdAt: '2026-10-04T00:00:00Z' })
    const closed = issue({ number: 49, labels: scout, state: 'CLOSED' })
    const ticket = issue({ number: 7, labels: [{ name: 'bug', color: 'f00' }] })
    const { issues, scoutReports } = splitScoutReports([ticket, older, closed, newer])
    expect(issues.map((i) => i.number)).toEqual([7])
    expect(scoutReports.map((r) => r.number)).toEqual([51, 50])
    expect(scoutReports[1]).toEqual({ number: 50, title: 'A ticket', url: older.url, createdAt: '2026-10-01T00:00:00Z', commentCount: 2 })
  })
})
