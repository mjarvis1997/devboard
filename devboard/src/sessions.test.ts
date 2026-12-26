import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setRunners, type Runner } from './runners'
import { ClaudeRunner } from './runners/claude'
import { Registry } from './sessions'

const t0 = new Date('2026-10-03T12:00:00Z')

function transcript(lines: object[]): string {
  const path = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'transcript.jsonl')
  writeFileSync(path, lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  return path
}

const URL = 'https://claude.ai/code/session_01abc'
const BRIDGE = { type: 'system', subtype: 'bridge_status', content: '/remote-control is active', url: URL }

describe('Registry', () => {
  test('ignores hooks without an issue (a dev\'s own session)', () => {
    const r = new Registry({ prefix: 'af' })
    expect(r.hook('SessionStart', null, '', {}, t0)).toBe(false)
    expect(r.list()).toEqual([])
  })

  test('ignores an issue-less hook for every verb', () => {
    const r = new Registry({ prefix: 'af' })
    for (const verb of ['plan', 'work', 'serve', 'refine']) expect(r.hook('SessionStart', null, verb, {}, t0)).toBe(false)
    expect(r.list()).toEqual([])
  })

  test("a free session's hooks reach <prefix>-session-<n>, with no issue", () => {
    const r = new Registry({ prefix: 'af' })
    r.startingNamed('af-session-2', t0)
    expect(r.list()).toMatchObject([{ name: 'af-session-2', verb: 'session', issue: null, state: 'starting' }])
    expect(r.hook('SessionStart', '2', 'session', { session_id: 's2' }, t0)).toBe(true)
    expect(r.hook('Stop', '3', 'session', {}, t0)).toBe(true)
    expect(r.list()).toMatchObject([
      { name: 'af-session-2', issue: null, state: 'running', sessionId: 's2' },
      { name: 'af-session-3', verb: 'session', issue: null, state: 'idle' },
    ])
    expect(r.hook('Stop', 'ENG-3', 'session', {}, t0)).toBe(false)
    expect(r.list()).toHaveLength(2)
  })

  test('restore puts back a finished review whose replacement could not stop it', () => {
    const r = new Registry({ prefix: 'af' })
    r.starting('review', '56', t0)
    r.hook('Stop', '56', 'review', {}, t0)
    const finished = r.live()[0]
    expect(finished.state).toBe('idle')
    r.starting('review', '56', t0)
    expect(r.live()[0].state).toBe('starting')
    r.restore(finished)
    expect(r.live()).toEqual([finished])
  })

  test('refine sessions are named by their issue', () => {
    const r = new Registry({ prefix: 'af' })
    r.starting('refine', '144', t0)
    expect(r.list()).toMatchObject([{ name: 'af-refine-144', verb: 'refine', issue: '144', startedAt: t0.toISOString() }])
  })

  test('starting → running → waiting → running → idle, keeping session_id', () => {
    const r = new Registry({ prefix: 'af' })
    r.starting('plan', '42', t0)
    expect(r.list()[0]).toMatchObject({ name: 'af-plan-42', verb: 'plan', issue: '42', state: 'starting' })
    r.hook('SessionStart', '42', 'plan', { session_id: 's1' }, t0)
    expect(r.list()[0]).toMatchObject({ state: 'running', sessionId: 's1', lastEvent: 'SessionStart' })
    r.hook('PreToolUse', '42', 'plan', { tool_name: 'AskUserQuestion' }, t0)
    expect(r.list()[0]).toMatchObject({ state: 'waiting', waitingOn: 'question', sessionId: 's1' })
    r.hook('PostToolUse', '42', 'plan', { tool_name: 'AskUserQuestion' }, t0)
    expect(r.list()[0]).toMatchObject({ state: 'running', waitingOn: null })
    r.hook('Stop', '42', 'plan', {}, t0)
    expect(r.list()[0].state).toBe('idle')
  })

  test('keeps the remote URL once a hook\'s transcript has it', () => {
    const r = new Registry({ prefix: 'af' })
    r.hook('SessionStart', '42', 'plan', { transcript_path: transcript([{ type: 'user' }]) }, t0)
    expect(r.list()[0].joinUrl).toBeNull()
    r.hook('Stop', '42', 'plan', { transcript_path: transcript([BRIDGE]) }, t0)
    expect(r.list()[0].joinUrl).toBe(URL)
    r.hook('Stop', '42', 'plan', {}, t0)
    expect(r.list()[0].joinUrl).toBe(URL)
  })

  test('reconcile ends sessions whose tmux session is gone, but not ones still starting', () => {
    const r = new Registry({ prefix: 'af' })
    r.hook('SessionStart', '1', 'work', {}, t0)
    r.starting('plan', '2', t0)
    r.reconcile([], t0)
    expect(r.list().map((s) => [s.name, s.state])).toEqual([['af-plan-2', 'starting'], ['af-work-1', 'ended']])
    expect(r.live().map((s) => s.name)).toEqual(['af-plan-2'])
  })

  test('a launched session that never sends a hook ends when its tmux session goes', () => {
    const r = new Registry({ prefix: 'af' })
    r.starting('serve', '7', t0)
    r.launched('af-serve-7')
    r.reconcile(['af-serve-7'], t0)
    expect(r.list()[0].state).toBe('running')
    r.reconcile([], t0)
    expect(r.list()[0].state).toBe('ended')
  })

  test('reconcile adopts unknown af-* tmux sessions and ignores others', () => {
    const r = new Registry({ prefix: 'af' })
    r.reconcile(['af-serve-7', 'scratch'], t0)
    expect(r.list()).toMatchObject([
      { name: 'af-serve-7', verb: 'serve', issue: '7', state: 'running', lastEvent: null },
    ])
  })

  test('ended sessions drop off after a while', () => {
    const r = new Registry({ prefix: 'af' })
    r.hook('SessionEnd', '1', 'plan', {}, t0)
    r.reconcile([], new Date(t0.getTime() + 60_000))
    expect(r.list()).toHaveLength(1)
    r.reconcile([], new Date(t0.getTime() + 11 * 60_000))
    expect(r.list()).toHaveLength(0)
  })

  test('a restart keeps the last hook state instead of adopting the session as running', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'sessions.json')
    const before = new Registry({ file, prefix: 'af' })
    before.hook('Stop', '116', 'plan', { session_id: 's1' }, t0)
    const after = new Registry({ file, prefix: 'af' })
    after.reconcile(['af-plan-116'], t0)
    expect(after.list()).toMatchObject([{ name: 'af-plan-116', state: 'idle', sessionId: 's1', lastEvent: 'Stop' }])
  })

  test('a restart ends saved sessions whose tmux session went away meanwhile', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'sessions.json')
    new Registry({ file, prefix: 'af' }).hook('SessionStart', '3', 'work', {}, t0)
    const after = new Registry({ file, prefix: 'af' })
    after.reconcile([], t0)
    expect(after.list()[0].state).toBe('ended')
  })

  test('a file saved before runners loads as Claude Code sessions, remoteUrl as joinUrl', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'sessions.json')
    const at = t0.toISOString()
    writeFileSync(file, JSON.stringify([{ name: 'af-plan-7', verb: 'plan', issue: '7', state: 'idle', waitingOn: null, sessionId: null, remoteUrl: URL, lastEvent: 'Stop', lastEventAt: at, startedAt: at }]))
    const [s] = new Registry({ file, prefix: 'af' }).list()
    expect(s).toMatchObject({ runner: 'claude', joinUrl: URL })
    expect(s).not.toHaveProperty('remoteUrl')
  })

  test('a file saved with numeric issues loads them as ids', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'sessions.json')
    const at = t0.toISOString()
    writeFileSync(file, JSON.stringify([{ name: 'af-plan-7', verb: 'plan', issue: '7', state: 'idle', waitingOn: null, sessionId: null, remoteUrl: null, lastEvent: 'Stop', lastEventAt: at, startedAt: at }]))
    expect(new Registry({ file, prefix: 'af' }).list()[0].issue).toBe('7')
  })

  describe('runners', () => {
    // A runner with no Join link, whose Stop means it is waiting on a question.
    const claude = new ClaudeRunner()
    const stub: Runner = {
      session: (o) => claude.session(o),
      interactive: (o) => claude.interactive(o),
      prompt: (skill, issue) => claude.prompt(skill, issue),
      pluginArgs: (dir) => claude.pluginArgs(dir),
      prepare: () => {},
      payload: (raw) => claude.payload(raw),
      doctor: async () => [],
      type: 'stub',
      label: 'Stub',
      supports: { join: null, question: true, permission: false },
      nextState: (event) => (event === 'Stop' ? { state: 'waiting', waitingOn: 'question' } : { state: 'running', waitingOn: null }),
      joinUrl: () => 'https://never',
    }
    beforeEach(() => setRunners({ claude, stub }))
    afterEach(() => setRunners(null))

    test("a session starts with its launch's runner, and its hooks read through it; no Join link without join", () => {
      const r = new Registry({ prefix: 'af' })
      r.starting('plan', '42', t0, 'stub')
      r.hook('Stop', '42', 'plan', { transcript_path: transcript([BRIDGE]) }, t0)
      expect(r.list()[0]).toMatchObject({ runner: 'stub', state: 'waiting', waitingOn: 'question', joinUrl: null })
    })

    test('the X-Devboard-Runner header wins over the stored runner; an unknown one falls back to it', () => {
      const r = new Registry({ prefix: 'af' })
      r.starting('plan', '42', t0)
      r.hook('Stop', '42', 'plan', {}, t0, 'stub')
      expect(r.list()[0]).toMatchObject({ runner: 'stub', state: 'waiting' })
      r.hook('Stop', '42', 'plan', {}, t0, 'nope')
      expect(r.list()[0]).toMatchObject({ runner: 'stub', state: 'waiting' })
      r.hook('Stop', '42', 'plan', {}, t0, 'claude')
      expect(r.list()[0]).toMatchObject({ runner: 'claude', state: 'idle' })
    })
  })

  test('an Antigravity post is read through its runner: the session id from conversationId, a question from ask_question', () => {
    const r = new Registry({ prefix: 'af' })
    r.starting('refine', '42', t0, 'antigravity')
    r.hook('PreToolUse', '42', 'refine', { conversationId: 'conv-1', toolCall: { name: 'ask_question' } }, t0, 'antigravity')
    expect(r.list()[0]).toMatchObject({ runner: 'antigravity', sessionId: 'conv-1', state: 'waiting', waitingOn: 'question' })
  })

  test('tracker keys name sessions too', () => {
    const r = new Registry({ prefix: 'af' })
    r.starting('plan', 'ENG-45', t0)
    expect(r.list()).toMatchObject([{ name: 'af-plan-ENG-45', verb: 'plan', issue: 'ENG-45' }])
  })
})
