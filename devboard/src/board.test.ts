import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Board, pollDue, UNVIEWED_POLL_MS, VIEWED_POLL_MS } from './board'
import { config, forbidSingletons } from './config'
import type { CodeHost, IssueTracker } from './hosts'
import type { Repo } from './repo'
import type { Session } from './sessions'
import type { Issue } from './stage'

// Read before forbidSingletons.
const BASE = config()

const issue = (n: number): Issue => ({ number: n, title: `t${n}`, url: 'u', state: 'OPEN', createdAt: '', closedAt: null, updatedAt: '', commentCount: 0, labels: [], assignees: [{ login: 'me', avatarUrl: '' }] })

// A repo in a temp folder whose hosts are stubs; fail makes its issue poll throw.
function repo(key: string, prefix: string, issues: Issue[], fail = false) {
  const dir = mkdtempSync(join(tmpdir(), 'devboard-board-'))
  const calls = { list: 0 }
  const issuesHost = { kind: 'github', actions: new Set(), listIssues: async () => {
    calls.list++
    if (fail) throw new Error(`${key} is down`)
    return issues
  } } as unknown as IssueTracker
  const code = { kind: 'github', actions: new Set(), listWorkPulls: async () => [], listMerged: async () => [] } as unknown as CodeHost
  const r: Repo = { key, name: key.split('/')[1], root: join(dir, key.split('/')[1]), config: { ...BASE, sessionPrefix: prefix }, stateDir: join(dir, 'state'), plansDir: join(dir, 'plans'), refinedDir: join(dir, 'refined'), hosts: { issues: issuesHost, code } }
  return { repo: r, calls }
}

describe('Board', () => {
  // Every board reads its Repo, never the singletons.
  beforeAll(() => forbidSingletons())
  afterAll(() => forbidSingletons(false))

  test('two boards poll independently: an error stays on its own board, and each names its own checkout', async () => {
    const a = new Board(repo('o/a', 'ta', [issue(1)]).repo, { login: 'me' })
    const b = new Board(repo('o/b', 'tb', [], true).repo, { login: 'me' })
    await Promise.all([a.pollGithub(), b.pollGithub()])
    expect(a.getSnapshot()).toMatchObject({ repo: 'a', sessionPrefix: 'ta' })
    expect(a.getSnapshot().issues.map((i) => i.id)).toEqual(['1'])
    expect(a.getSnapshot().error).toBeUndefined()
    expect(b.getSnapshot()).toMatchObject({ repo: 'b', sessionPrefix: 'tb' })
    expect(b.getSnapshot().error).toContain('o/b is down')
  })

  test('close() stops further polls and drops listeners', async () => {
    const { repo: r, calls } = repo('o/c', 'tc', [issue(2)])
    const b = new Board(r, { login: 'me' })
    let pushed = 0
    b.subscribe(() => pushed++)
    await b.pollGithub()
    expect([calls.list, pushed]).toEqual([1, 1])
    b.close()
    await b.pollGithub()
    await b.pollLocal()
    expect([calls.list, pushed]).toEqual([1, 1])
  })

  test("a hook to one board's registry leaves the other's alone", () => {
    const a = new Board(repo('o/d', 'td', []).repo, { login: 'me' })
    const b = new Board(repo('o/e', 'te', []).repo, { login: 'me' })
    expect(a.registry.hook('SessionStart', '5', 'work', {})).toBe(true)
    a.refresh()
    expect(a.getSnapshot().sessions.map((s) => s.name)).toEqual(['td-work-5'])
    expect(b.getSnapshot().sessions).toEqual([])
  })
})

describe('auto-close', () => {
  beforeAll(() => forbidSingletons())
  afterAll(() => forbidSingletons(false))

  // A board whose closes are recorded (or fail while fail.on is set); started marks it as start() would, without its timers.
  function closingBoard(key: string, started = true) {
    const closed: string[] = []
    const fail = { on: false }
    const b = new Board(repo(key, key.replace('/', ''), [issue(7)]).repo, {
      login: 'me',
      closeSession: async (s: Session) => {
        closed.push(s.name)
        if (fail.on) throw new Error('tmux gone')
      },
    })
    if (started) (b as unknown as { started: boolean }).started = true
    return { b, closed, fail }
  }

  test('an idle review closes once after start(), however often the board refreshes', async () => {
    const { b, closed } = closingBoard('o/g')
    await b.pollGithub()
    b.registry.hook('Stop', '7', 'review', {})
    b.refresh()
    b.refresh()
    await Bun.sleep(0)
    expect(closed).toEqual(['og-review-7'])
  })

  test('a board that was never started closes nothing', async () => {
    const { b, closed } = closingBoard('o/h', false)
    b.registry.hook('Stop', '7', 'review', {})
    b.refresh()
    await Bun.sleep(0)
    expect(closed).toEqual([])
  })

  test('running and waiting sessions, and an idle plan whose issue has no plan yet, stay open', async () => {
    const { b, closed } = closingBoard('o/i')
    await b.pollGithub()
    b.registry.hook('PostToolUse', '7', 'review', {})
    b.registry.hook('PermissionRequest', '7', 'refine', {})
    b.registry.hook('Stop', '7', 'plan', {})
    b.refresh()
    await Bun.sleep(0)
    expect(b.getSnapshot().issues.find((i) => i.id === '7')?.stage).not.toBe('plan_review')
    expect(closed).toEqual([])
  })

  test('a failed close is tried again on the next refresh', async () => {
    const { b, closed, fail } = closingBoard('o/j')
    fail.on = true
    b.registry.hook('Stop', '7', 'review', {})
    b.refresh()
    await Bun.sleep(0)
    fail.on = false
    b.refresh()
    await Bun.sleep(0)
    expect(closed).toEqual(['oj-review-7', 'oj-review-7'])
  })
})

describe('pollDue', () => {
  test('never polled is due; a minute with a page open, five without', () => {
    expect(pollDue(null, 0, 0)).toBe(true)
    expect(pollDue(0, 1, VIEWED_POLL_MS - 1)).toBe(false)
    expect(pollDue(0, 1, VIEWED_POLL_MS)).toBe(true)
    expect(pollDue(0, 0, VIEWED_POLL_MS)).toBe(false)
    expect(pollDue(0, 0, UNVIEWED_POLL_MS)).toBe(true)
  })

  test('the first viewer polls at once only when the last poll is over a minute old', async () => {
    let now = 1_000_000
    const { repo: r, calls } = repo('o/f', 'tf', [])
    const b = new Board(r, { login: 'me', now: () => now })
    await b.pollGithub()
    now += 30_000
    b.setViewers(1)
    await Bun.sleep(0)
    expect(calls.list).toBe(1)
    b.setViewers(0)
    now += VIEWED_POLL_MS
    b.setViewers(1)
    await Bun.sleep(0)
    expect(calls.list).toBe(2)
  })
})
