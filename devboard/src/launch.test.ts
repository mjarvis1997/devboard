import { describe, expect, test } from 'bun:test'
import type { Session } from './sessions'
import { checkAssign, checkLaunch, launcherEnv, serveWorktree, type LaunchContext } from './launch'
import { TEST_ROOT as REPO_ROOT } from '../test/setup'
import { config, DEFAULT_BRANCH_PREFIX as P } from './config'
import { deriveStage, type Issue, type Pull, type LocalState } from './stage'

// `hasPlan`: this machine has the issue's plan file.
const NONE: LocalState = { plan: null, workSession: false, workTree: false, planSession: null, planUpdatedAt: null, refined: false, reviewSession: null }

function issue(over: Partial<Issue> = {}, hasPlan = false) {
  const base: Issue = { number: 42, title: 't', url: 'u', state: 'OPEN', createdAt: '', closedAt: null, updatedAt: '', commentCount: 0, labels: [], assignees: [], ...over }
  return deriveStage(base, [], { ...NONE, plan: hasPlan ? { steps: [], approachChoice: false } : null }, P)
}

function ctx(over: Partial<LaunchContext> = {}): LaunchContext {
  return { prefix: 'af', login: 'me', issue: issue(), tmuxNames: [], sessions: [], canServe: true, servingIssue: null, ...over }
}

const REPO = { key: 'o/r', root: REPO_ROOT, config: config() }
const me = { login: 'me', avatarUrl: '' }
const them = { login: 'them', avatarUrl: '' }

describe('checkLaunch', () => {
  test('a free To Do issue can be planned', () => {
    expect(checkLaunch('plan', '42', ctx())).toEqual({ ok: true })
  })

  test('refuses when the tmux session already exists', () => {
    expect(checkLaunch('plan', '42', ctx({ tmuxNames: ['af-plan-42'] }))).toMatchObject({ ok: false, reason: 'af-plan-42 is already running' })
  })

  test('refuses an issue that is not on the board', () => {
    expect(checkLaunch('plan', '42', ctx({ issue: undefined })).ok).toBe(false)
  })

  test('refuses when another login has claimed it', () => {
    const r = checkLaunch('plan', '42', ctx({ issue: issue({ assignees: [them] }) }))
    expect(r).toMatchObject({ ok: false, reason: '#42 is claimed by them' })
  })

  test('allows resuming or re-planning your own claim', () => {
    expect(checkLaunch('work', '42', ctx({ issue: issue({ assignees: [me] }, true) })).ok).toBe(true)
    expect(checkLaunch('plan', '42', ctx({ issue: issue({ assignees: [me] }, true) })).ok).toBe(true)
  })

  test('refuses work without a plan file on this machine, unless a work PR is open; Work on a plan ready to work is allowed', () => {
    const r = checkLaunch('work', '42', ctx({ issue: issue({}) }))
    expect(r).toMatchObject({ ok: false, reason: 'no plan for #42 on this machine; plan it here first' })
    const base: Issue = { number: 42, title: 't', url: 'u', state: 'OPEN', createdAt: '', closedAt: null, updatedAt: '', commentCount: 0, labels: [], assignees: [] }
    const pr = (state: Pull['state']): Pull => ({ number: 7, url: 'p', headRefName: 'claude/42-x', isDraft: false, state, mergedAt: null, closedAt: null, reviewDecision: null, mergeable: 'MERGEABLE' })
    const noPlan = NONE
    expect(checkLaunch('work', '42', ctx({ issue: deriveStage(base, [pr('OPEN')], noPlan, P) })).ok).toBe(true)
    expect(checkLaunch('work', '42', ctx({ issue: deriveStage(base, [pr('CLOSED')], noPlan, P) })).ok).toBe(false)
    expect(checkLaunch('work', '42', ctx({ issue: issue({}, true) })).ok).toBe(true)
  })

  test('refuses a re-plan beside a live work session, and work beside a plan session that is not idle', () => {
    const session = (verb: string, state: Session['state']): Session => ({ name: `af-${verb}-42`, verb, issue: '42', state, waitingOn: null, sessionId: null, runner: 'claude', joinUrl: null, lastEvent: null, lastEventAt: '', startedAt: '' })
    const ready = issue({ assignees: [me] }, true)
    expect(checkLaunch('plan', '42', ctx({ issue: ready, sessions: [session('work', 'starting')] }))).toMatchObject({ ok: false, reason: "af-work-42 is running on #42's plan; stop it or let it finish first" })
    expect(checkLaunch('work', '42', ctx({ issue: ready, sessions: [session('plan', 'waiting')] })).ok).toBe(false)
    expect(checkLaunch('work', '42', ctx({ issue: ready, sessions: [session('plan', 'idle')] })).ok).toBe(true)
    expect(checkLaunch('plan', '42', ctx({ issue: ready, sessions: [session('work', 'ended')] })).ok).toBe(true)
  })

  test('review: only your own ready work PR, never while one is reviewing; an idle review is let through to be replaced', () => {
    const session = (verb: string, state: Session['state']): Session => ({ name: `af-${verb}-42`, verb, issue: '42', state, waitingOn: null, sessionId: null, runner: 'claude', joinUrl: null, lastEvent: null, lastEventAt: '', startedAt: '' })
    const base: Issue = { number: 42, title: 't', url: 'u', state: 'OPEN', createdAt: '', closedAt: null, updatedAt: '', commentCount: 0, labels: [], assignees: [me] }
    const pr = (isDraft: boolean): Pull => ({ number: 7, url: 'p', headRefName: 'claude/42-x', isDraft, state: 'OPEN', mergedAt: null, closedAt: null, reviewDecision: null, mergeable: 'MERGEABLE' })
    const ready = deriveStage(base, [pr(false)], NONE, P)
    expect(checkLaunch('review', '42', ctx({ issue: ready }))).toEqual({ ok: true })
    expect(checkLaunch('review', '42', ctx({ issue: deriveStage(base, [pr(true)], NONE, P) }))).toMatchObject({ ok: false, reason: '#42 has no work PR ready for review (working)' })
    expect(checkLaunch('review', '42', ctx({ issue: deriveStage({ ...base, assignees: [them] }, [pr(false)], NONE, P) }))).toMatchObject({ ok: false, reason: '#42 is not yours: reviews run only on your own issues' })
    expect(checkLaunch('review', '42', ctx({ issue: deriveStage({ ...base, assignees: [] }, [pr(false)], NONE, P) })).ok).toBe(false)
    expect(checkLaunch('review', '42', ctx({ issue: ready, login: null })).ok).toBe(false)
    expect(checkLaunch('review', '42', ctx({ issue: ready, tmuxNames: ['af-review-42'], sessions: [session('review', 'running')] }))).toMatchObject({ ok: false, reason: 'already reviewing #42' })
    expect(checkLaunch('review', '42', ctx({ issue: ready, tmuxNames: ['af-review-42'], sessions: [session('review', 'idle')] }))).toEqual({ ok: true })
    expect(checkLaunch('review', '42', ctx({ issue: ready, tmuxNames: ['af-review-42'] }))).toMatchObject({ ok: false, reason: 'af-review-42 is already running' })
    // A live work session (the one firing work-ready) does not block it.
    expect(checkLaunch('review', '42', ctx({ issue: ready, sessions: [session('work', 'running')] }))).toEqual({ ok: true })
  })

  test('refuses a Re-work while a review is reading the PR, and allows it once the review is idle', () => {
    const session = (state: Session['state']): Session => ({ name: 'af-review-42', verb: 'review', issue: '42', state, waitingOn: null, sessionId: null, runner: 'claude', joinUrl: null, lastEvent: null, lastEventAt: '', startedAt: '' })
    const mine = issue({ assignees: [me] }, true)
    expect(checkLaunch('work', '42', ctx({ issue: mine, sessions: [session('running')] }))).toMatchObject({ ok: false, reason: "af-review-42 is reviewing #42's work PR; let it finish first" })
    expect(checkLaunch('work', '42', ctx({ issue: mine, sessions: [session('idle')] })).ok).toBe(true)
  })

  test('refuses plan/work without GITHUB_USERNAME', () => {
    expect(checkLaunch('plan', '42', ctx({ login: null })).ok).toBe(false)
  })

  test('serve needs no claim, and asks to confirm replacing another issue\'s stack', () => {
    const claimed = issue({ assignees: [them] })
    expect(checkLaunch('serve', '42', ctx({ issue: claimed, login: null })).ok).toBe(true)
    expect(checkLaunch('serve', '42', ctx({ servingIssue: '42' })).ok).toBe(true)
    expect(checkLaunch('serve', '42', ctx({ servingIssue: '7' }))).toMatchObject({ ok: false, confirm: true })
    expect(checkLaunch('serve', '42', ctx({ servingIssue: '7' }), true).ok).toBe(true)
  })

  test('serve is refused without a dev-servers station', () => {
    expect(checkLaunch('serve', '42', ctx({ canServe: false }))).toMatchObject({ ok: false, reason: expect.stringContaining('no dev-servers station') })
  })
})

describe('checkLaunch: refine', () => {

  test('refine a To Do issue, claim rules as for plan', () => {
    expect(checkLaunch('refine', '42', ctx()).ok).toBe(true)
    expect(checkLaunch('refine', '42', ctx({ issue: issue({ assignees: [them] }) }))).toMatchObject({ ok: false, reason: '#42 is claimed by them' })
    expect(checkLaunch('refine', '42', ctx({ login: null })).ok).toBe(false)
  })

  test('refuses refining an issue past To Do', () => {
    const r = checkLaunch('refine', '42', ctx({ issue: issue({}, true) }))
    expect(r).toMatchObject({ ok: false, reason: '#42 is past refining (plan_review)' })
  })
})

describe('checkAssign', () => {
  const open = { id: '7', title: 'Up for grabs', url: 'u', labels: [], createdAt: '', updatedAt: '', commentCount: 0, refined: false }

  test('needs a login and an issue in the backlog', () => {
    expect(checkAssign('7', { login: 'me', backlog: [open] })).toEqual({ ok: true })
    expect(checkAssign('7', { login: null, backlog: [open] })).toMatchObject({ ok: false, reason: expect.stringContaining('GITHUB_USERNAME is unset') })
    expect(checkAssign('8', { login: 'me', backlog: [open] })).toMatchObject({ ok: false, reason: '#8 is not an unassigned open issue' })
  })
})

describe('serveWorktree', () => {
  test('only serve-* worktrees under this repo, in the new folder or the old one', () => {
    for (const dir of ['.devboard/worktrees', '.claude/worktrees']) {
      const wt = `${REPO_ROOT}/${dir}/serve-104`
      expect(serveWorktree(REPO, wt)).toBe(wt)
      expect(serveWorktree(REPO, `${REPO_ROOT}/${dir}/plan-13`)).toBeNull()
      expect(serveWorktree(REPO, `${REPO_ROOT}/${dir}/serve-1/../../..`)).toBeNull()
    }
    expect(serveWorktree(REPO, REPO_ROOT)).toBeNull()
    expect(serveWorktree(REPO, `${REPO_ROOT}/elsewhere/serve-1`)).toBeNull()
    expect(serveWorktree(REPO, null)).toBeNull()
  })
})

describe('launcherEnv', () => {
  test("the board's profile gives the env file; no launch, no runner command", () => {
    const env = launcherEnv(REPO, null, { name: 'work', envFile: '/h/work.env', secrets: 'op', runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }, '/pkg/plugin')
    expect(env).toMatchObject({ DEVBOARD_ROOT: REPO_ROOT, DEVBOARD_PREFIX: 'af', DEVBOARD_ENV_FILE: '/h/work.env', DEVBOARD_REPO: 'o/r' })
    expect(env.DEVBOARD_CMD).toBeUndefined()
    expect(launcherEnv(REPO, null, null, null)).toMatchObject({ DEVBOARD_ENV_FILE: '' })
  })

  test("a launch: the runner's command with the plugin then the profile's args, the skill's prompt, the ready pattern, and the runner type", () => {
    const env = launcherEnv(REPO, { verb: 'plan', issue: '42' }, { name: 'work', envFile: '/h/work.env', secrets: 'op', runners: { claude: { type: 'claude', args: ['--effort', 'low'] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }, '/pkg/plugin')
    expect(env).toMatchObject({
      DEVBOARD_CMD: JSON.stringify(['claude', '--permission-mode', 'auto', '--remote-control', 'af-plan-42', '--plugin-dir', '/pkg/plugin', '--effort', 'low']),
      DEVBOARD_PROMPT: '/devboard:p 42',
      DEVBOARD_READY: '^❯',
      DEVBOARD_RUNNER: 'claude',
    })
    expect(launcherEnv(REPO, { verb: 'work', issue: '7' }, null, null).DEVBOARD_PROMPT).toBe('/devboard:work 7')
  })

  test('a free launch: the named runner, the session name, and no prompt', () => {
    const env = launcherEnv(REPO, { free: '3', runner: { name: 'quick', type: 'claude', args: ['--effort', 'low'] } }, null, '/pkg/plugin')
    expect(env).toMatchObject({
      DEVBOARD_CMD: JSON.stringify(['claude', '--permission-mode', 'auto', '--remote-control', 'af-session-3', '--plugin-dir', '/pkg/plugin', '--effort', 'low']),
      DEVBOARD_PROMPT: '',
      DEVBOARD_RUNNER: 'claude',
    })
  })

  test("a stage mapped to another runner gets that runner's args; the others the default's", () => {
    const p = {
      name: 'work',
      envFile: null,
      secrets: 'none' as const,
      runners: { claude: { type: 'claude', args: ['--model', 'm'] }, quick: { type: 'claude', args: ['--effort', 'low'] } },
      defaultRunner: 'claude',
      stages: { plan: 'quick' },
      autoReview: 'off' as const,
    }
    const args = (verb: 'plan' | 'work') => (JSON.parse(launcherEnv(REPO, { verb, issue: '1' }, p, null).DEVBOARD_CMD) as string[]).slice(5)
    expect(args('plan')).toEqual(['--effort', 'low'])
    expect(args('work')).toEqual(['--model', 'm'])
  })
})
