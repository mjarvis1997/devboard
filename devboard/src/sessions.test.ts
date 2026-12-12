import { describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { nextState, Registry, remoteUrlFromTranscript } from './sessions'

const t0 = new Date('2026-10-03T12:00:00Z')

describe('nextState', () => {
  test('hook transition table', () => {
    expect(nextState('SessionStart', {})).toEqual({ state: 'running', waitingOn: null })
    expect(nextState('PermissionRequest', { tool_name: 'Bash' })).toEqual({ state: 'waiting', waitingOn: 'permission' })
    expect(nextState('PreToolUse', { tool_name: 'AskUserQuestion' })).toEqual({ state: 'waiting', waitingOn: 'question' })
    expect(nextState('PreToolUse', { tool_name: 'Bash' })).toEqual({ state: 'running', waitingOn: null })
    expect(nextState('PostToolUse', { tool_name: 'AskUserQuestion' })).toEqual({ state: 'running', waitingOn: null })
    expect(nextState('Stop', {})).toEqual({ state: 'idle', waitingOn: null })
    expect(nextState('SessionEnd', {})).toEqual({ state: 'ended', waitingOn: null })
    expect(nextState('SomethingNew', {})).toEqual({ state: 'running', waitingOn: null })
  })
})

function transcript(lines: object[]): string {
  const path = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'transcript.jsonl')
  writeFileSync(path, lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  return path
}

const URL = 'https://claude.ai/code/session_01abc'
const BRIDGE = { type: 'system', subtype: 'bridge_status', content: '/remote-control is active', url: URL }

describe('remoteUrlFromTranscript', () => {
  test('reads the bridge_status url', () => {
    expect(remoteUrlFromTranscript(transcript([{ type: 'user', message: 'hi' }, BRIDGE]))).toBe(URL)
  })

  test('null without remote control, or without a file', () => {
    expect(remoteUrlFromTranscript(transcript([{ type: 'user', message: URL }]))).toBeNull()
    expect(remoteUrlFromTranscript('/nonexistent/transcript.jsonl')).toBeNull()
  })
})

describe('Registry', () => {
  test('ignores hooks without an issue (a dev\'s own session)', () => {
    const r = new Registry()
    expect(r.hook('SessionStart', null, '', {}, t0)).toBe(false)
    expect(r.list()).toEqual([])
  })

  test('ignores an issue-less hook for every verb', () => {
    const r = new Registry()
    for (const verb of ['plan', 'work', 'serve', 'refine']) expect(r.hook('SessionStart', null, verb, {}, t0)).toBe(false)
    expect(r.list()).toEqual([])
  })

  test('refine sessions are named by their issue', () => {
    const r = new Registry()
    r.starting('refine', '144', t0)
    expect(r.list()).toMatchObject([{ name: 'af-refine-144', verb: 'refine', issue: '144', startedAt: t0.toISOString() }])
  })

  test('starting → running → waiting → running → idle, keeping session_id', () => {
    const r = new Registry()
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
    const r = new Registry()
    r.hook('SessionStart', '42', 'plan', { transcript_path: transcript([{ type: 'user' }]) }, t0)
    expect(r.list()[0].remoteUrl).toBeNull()
    r.hook('Stop', '42', 'plan', { transcript_path: transcript([BRIDGE]) }, t0)
    expect(r.list()[0].remoteUrl).toBe(URL)
    r.hook('Stop', '42', 'plan', {}, t0)
    expect(r.list()[0].remoteUrl).toBe(URL)
  })

  test('reconcile ends sessions whose tmux session is gone, but not ones still starting', () => {
    const r = new Registry()
    r.hook('SessionStart', '1', 'work', {}, t0)
    r.starting('plan', '2', t0)
    r.reconcile([], t0)
    expect(r.list().map((s) => [s.name, s.state])).toEqual([['af-plan-2', 'starting'], ['af-work-1', 'ended']])
    expect(r.live().map((s) => s.name)).toEqual(['af-plan-2'])
  })

  test('a launched session that never sends a hook ends when its tmux session goes', () => {
    const r = new Registry()
    r.starting('serve', '7', t0)
    r.launched('af-serve-7')
    r.reconcile(['af-serve-7'], t0)
    expect(r.list()[0].state).toBe('running')
    r.reconcile([], t0)
    expect(r.list()[0].state).toBe('ended')
  })

  test('reconcile adopts unknown af-* tmux sessions and ignores others', () => {
    const r = new Registry()
    r.reconcile(['af-serve-7', 'scratch'], t0)
    expect(r.list()).toMatchObject([
      { name: 'af-serve-7', verb: 'serve', issue: '7', state: 'running', lastEvent: null },
    ])
  })

  test('ended sessions drop off after a while', () => {
    const r = new Registry()
    r.hook('SessionEnd', '1', 'plan', {}, t0)
    r.reconcile([], new Date(t0.getTime() + 60_000))
    expect(r.list()).toHaveLength(1)
    r.reconcile([], new Date(t0.getTime() + 11 * 60_000))
    expect(r.list()).toHaveLength(0)
  })

  test('a restart keeps the last hook state instead of adopting the session as running', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'sessions.json')
    const before = new Registry(file)
    before.hook('Stop', '116', 'plan', { session_id: 's1' }, t0)
    const after = new Registry(file)
    after.reconcile(['af-plan-116'], t0)
    expect(after.list()).toMatchObject([{ name: 'af-plan-116', state: 'idle', sessionId: 's1', lastEvent: 'Stop' }])
  })

  test('a restart ends saved sessions whose tmux session went away meanwhile', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'sessions.json')
    new Registry(file).hook('SessionStart', '3', 'work', {}, t0)
    const after = new Registry(file)
    after.reconcile([], t0)
    expect(after.list()[0].state).toBe('ended')
  })

  test('a file saved with numeric issues loads them as ids', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'sessions.json')
    const at = t0.toISOString()
    writeFileSync(file, JSON.stringify([{ name: 'af-plan-7', verb: 'plan', issue: '7', state: 'idle', waitingOn: null, sessionId: null, remoteUrl: null, lastEvent: 'Stop', lastEventAt: at, startedAt: at }]))
    expect(new Registry(file).list()[0].issue).toBe('7')
  })

  test('tracker keys name sessions too', () => {
    const r = new Registry()
    r.starting('plan', 'ENG-45', t0)
    expect(r.list()).toMatchObject([{ name: 'af-plan-ENG-45', verb: 'plan', issue: 'ENG-45' }])
  })
})
