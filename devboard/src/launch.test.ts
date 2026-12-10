import { describe, expect, test } from 'bun:test'
import { checkLaunch, checkReady, launcherEnv, serveWorktree, type LaunchContext } from './launch'
import { TEST_ROOT as REPO_ROOT } from '../test/setup'
import { deriveStage, type GhIssue, type GhPull } from './stage'

function issue(over: Partial<GhIssue> = {}, prs: GhPull[] = []) {
  const base: GhIssue = { number: 42, title: 't', url: 'u', state: 'OPEN', createdAt: '', closedAt: null, commentCount: 0, labels: [], assignees: [], status: 'To Do', ...over }
  return deriveStage(base, prs)
}

const planPr = (state: GhPull['state']): GhPull => ({
  number: 9, url: 'u', headRefName: 'claude/plan-42', headRefOid: 'abc123', isDraft: false, state, mergedAt: null, closedAt: null, body: '', reviewDecision: null, mergeable: 'MERGEABLE', comments: [], files: [],
})

function ctx(over: Partial<LaunchContext> = {}): LaunchContext {
  return { login: 'me', issue: issue(), tmuxNames: [], canServe: true, servingIssue: null, scoutReports: [], ...over }
}

const me = { login: 'me', avatarUrl: '' }
const them = { login: 'them', avatarUrl: '' }

describe('checkLaunch', () => {
  test('a free To Do issue can be planned', () => {
    expect(checkLaunch('plan', 42, ctx())).toEqual({ ok: true })
  })

  test('refuses when the tmux session already exists', () => {
    expect(checkLaunch('plan', 42, ctx({ tmuxNames: ['af-plan-42'] }))).toMatchObject({ ok: false, reason: 'af-plan-42 is already running' })
  })

  test('refuses an issue that is not on the board', () => {
    expect(checkLaunch('plan', 42, ctx({ issue: undefined })).ok).toBe(false)
  })

  test('refuses when another login has claimed it', () => {
    const r = checkLaunch('plan', 42, ctx({ issue: issue({ assignees: [them], status: 'In Progress' }) }))
    expect(r).toMatchObject({ ok: false, reason: '#42 is claimed by them' })
  })

  test('allows resuming or re-planning your own claim', () => {
    expect(checkLaunch('work', 42, ctx({ issue: issue({ assignees: [me], status: 'In Progress' }, [planPr('MERGED')]) })).ok).toBe(true)
    expect(checkLaunch('plan', 42, ctx({ issue: issue({ assignees: [me], status: 'In Review' }, [planPr('OPEN')]) })).ok).toBe(true)
  })

  test('refuses In Progress with no assignee', () => {
    expect(checkLaunch('work', 42, ctx({ issue: issue({ status: 'In Progress' }, [planPr('MERGED')]) })).ok).toBe(false)
  })

  test('refuses work while the plan PR is open', () => {
    const r = checkLaunch('work', 42, ctx({ issue: issue({ status: 'In Review' }, [planPr('OPEN')]) }))
    expect(r).toMatchObject({ ok: false, reason: 'the plan PR #9 is still open; merge it first' })
  })

  test('refuses plan/work without GITHUB_USERNAME', () => {
    expect(checkLaunch('plan', 42, ctx({ login: null })).ok).toBe(false)
  })

  test('serve needs no claim, and asks to confirm replacing another issue\'s stack', () => {
    const claimed = issue({ assignees: [them], status: 'In Progress' })
    expect(checkLaunch('serve', 42, ctx({ issue: claimed, login: null })).ok).toBe(true)
    expect(checkLaunch('serve', 42, ctx({ servingIssue: 42 })).ok).toBe(true)
    expect(checkLaunch('serve', 42, ctx({ servingIssue: 7 }))).toMatchObject({ ok: false, confirm: true })
    expect(checkLaunch('serve', 42, ctx({ servingIssue: 7 }), true).ok).toBe(true)
  })

  test('serve is refused without a dev-servers station', () => {
    expect(checkLaunch('serve', 42, ctx({ canServe: false }))).toMatchObject({ ok: false, reason: expect.stringContaining('no dev-servers station') })
  })
})

describe('checkLaunch: refine, promote, scout', () => {
  const report = { number: 51, title: 'Scout: code', url: 'u', createdAt: '', commentCount: 1 }

  test('refine a Backlog or To Do issue, claim rules as for plan', () => {
    expect(checkLaunch('refine', 42, ctx({ issue: issue({ status: null }) })).ok).toBe(true)
    expect(checkLaunch('refine', 42, ctx()).ok).toBe(true)
    expect(checkLaunch('refine', 42, ctx({ issue: issue({ assignees: [them] }) }))).toMatchObject({ ok: false, reason: '#42 is claimed by them' })
    expect(checkLaunch('refine', 42, ctx({ login: null })).ok).toBe(false)
  })

  test('refuses refining an issue past To Do', () => {
    const r = checkLaunch('refine', 42, ctx({ issue: issue({ status: 'In Review' }, [planPr('OPEN')]) }))
    expect(r).toMatchObject({ ok: false, reason: '#42 is past refining (plan_review)' })
  })

  test('promote needs an open scout report, not a board issue', () => {
    expect(checkLaunch('promote', 51, ctx({ issue: undefined, scoutReports: [report] })).ok).toBe(true)
    expect(checkLaunch('promote', 42, ctx({ scoutReports: [report] }))).toMatchObject({ ok: false, reason: '#42 is not an open scout report' })
    expect(checkLaunch('promote', 51, ctx({ scoutReports: [report], tmuxNames: ['af-promote-51'] })).ok).toBe(false)
  })

  test('scout runs without an issue, one at a time', () => {
    expect(checkLaunch('scout', null, ctx({ issue: undefined, login: null })).ok).toBe(true)
    expect(checkLaunch('scout', null, ctx({ tmuxNames: ['af-scout'] }))).toMatchObject({ ok: false, reason: 'af-scout is already running' })
    expect(checkLaunch('plan', null, ctx()).ok).toBe(false)
  })
})

describe('checkReady', () => {
  test('a Backlog issue can be marked ready', () => {
    expect(checkReady(issue({ status: null }), 42)).toEqual({ ok: true })
  })

  test('refuses anything not in Backlog', () => {
    expect(checkReady(issue(), 42)).toEqual({ ok: false, reason: '#42 is not in Backlog' })
    expect(checkReady(issue({ status: null }, [planPr('OPEN')]), 42).ok).toBe(false)
    expect(checkReady(undefined, 42).ok).toBe(false)
  })
})

describe('serveWorktree', () => {
  test('only serve-* worktrees under this repo', () => {
    const wt = `${REPO_ROOT}/.claude/worktrees/serve-104`
    expect(serveWorktree(wt)).toBe(wt)
    expect(serveWorktree(REPO_ROOT)).toBeNull()
    expect(serveWorktree(`${REPO_ROOT}/.claude/worktrees/plan-13`)).toBeNull()
    expect(serveWorktree(`${REPO_ROOT}/.claude/worktrees/serve-1/../../..`)).toBeNull()
    expect(serveWorktree(null)).toBeNull()
  })
})

describe('launcherEnv', () => {
  test("the board's profile gives the env file and adds its Claude args after the plugin and the plan folder; no profile, neither", () => {
    const env = launcherEnv({ name: 'work', envFile: '/h/work.env', secrets: 'op', claudeArgs: ['--effort', 'low'] }, ['--plugin-dir', '/pkg/plugin'], '/plans')
    expect(env).toMatchObject({ DEVBOARD_ROOT: REPO_ROOT, DEVBOARD_PREFIX: 'af', DEVBOARD_ENV_FILE: '/h/work.env', DEVBOARD_CLAUDE_ARGS: '["--plugin-dir","/pkg/plugin","--add-dir","/plans","--effort","low"]' })
    expect(launcherEnv(null, [], '/plans')).toMatchObject({ DEVBOARD_ENV_FILE: '', DEVBOARD_CLAUDE_ARGS: '["--add-dir","/plans"]' })
  })
})
