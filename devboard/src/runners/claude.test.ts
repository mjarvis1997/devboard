import { describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ClaudeRunner, remoteUrlFromTranscript } from './claude'

const claude = new ClaudeRunner()

function transcript(lines: object[]): string {
  const path = join(mkdtempSync(join(tmpdir(), 'devboard-')), 'transcript.jsonl')
  writeFileSync(path, lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  return path
}

const URL = 'https://claude.ai/code/session_01abc'
const BRIDGE = { type: 'system', subtype: 'bridge_status', content: '/remote-control is active', url: URL }

describe('commands', () => {
  test('a board session: auto mode, Remote Control named after the session, the plugin, then the args; the prompt is typed at ❯', () => {
    expect(claude.session({ name: 'af-plan-42', prompt: '/devboard:p 42', args: ['--effort', 'low'], plugin: '/pkg/plugin', root: '/repo' })).toEqual({
      cmd: ['claude', '--permission-mode', 'auto', '--remote-control', 'af-plan-42', '--plugin-dir', '/pkg/plugin', '--effort', 'low'],
      ready: '^❯',
    })
  })

  test('an interactive session, with and without the plugin', () => {
    expect(claude.interactive({ args: ['--model', 'm'], plugin: '/p', root: '/repo' })).toEqual(['claude', '--permission-mode', 'auto', '--remote-control', '--plugin-dir', '/p', '--model', 'm'])
    expect(claude.interactive({ args: [], plugin: null, root: null })).toEqual(['claude', '--permission-mode', 'auto', '--remote-control'])
  })

  test('a skill is a plugin slash command', () => {
    expect(claude.prompt('p', '42')).toBe('/devboard:p 42')
    expect(claude.prompt('work', 'ENG-7')).toBe('/devboard:work ENG-7')
  })
})

describe('nextState', () => {
  test('hook transition table', () => {
    expect(claude.nextState('SessionStart', {})).toEqual({ state: 'running', waitingOn: null })
    expect(claude.nextState('PermissionRequest', { tool_name: 'Bash' })).toEqual({ state: 'waiting', waitingOn: 'permission' })
    expect(claude.nextState('PreToolUse', { tool_name: 'AskUserQuestion' })).toEqual({ state: 'waiting', waitingOn: 'question' })
    expect(claude.nextState('PreToolUse', { tool_name: 'Bash' })).toEqual({ state: 'running', waitingOn: null })
    expect(claude.nextState('PostToolUse', { tool_name: 'AskUserQuestion' })).toEqual({ state: 'running', waitingOn: null })
    expect(claude.nextState('Stop', {})).toEqual({ state: 'idle', waitingOn: null })
    expect(claude.nextState('SessionEnd', {})).toEqual({ state: 'ended', waitingOn: null })
    expect(claude.nextState('SomethingNew', {})).toEqual({ state: 'running', waitingOn: null })
  })
})

describe('joinUrl', () => {
  test("reads Remote Control's bridge_status url from the transcript", () => {
    expect(remoteUrlFromTranscript(transcript([{ type: 'user', message: 'hi' }, BRIDGE]))).toBe(URL)
    expect(claude.joinUrl({ transcript_path: transcript([BRIDGE]) })).toBe(URL)
  })

  test('finds the line after a long start, and stops looking past 1 MB', () => {
    const entry = { type: 'user', message: 'é'.repeat(50_000) }
    expect(remoteUrlFromTranscript(transcript([entry, entry, BRIDGE]))).toBe(URL)
    expect(remoteUrlFromTranscript(transcript([...Array(11).fill(entry), BRIDGE]))).toBeNull()
  })

  test('null without remote control, without a file, or without a transcript', () => {
    expect(remoteUrlFromTranscript(transcript([{ type: 'user', message: URL }]))).toBeNull()
    expect(remoteUrlFromTranscript('/nonexistent/transcript.jsonl')).toBeNull()
    expect(claude.joinUrl({})).toBeNull()
  })
})

describe('doctor', () => {
  const run = (stdout: string) => async () => ({ code: 0, stdout })

  test('on PATH and logged in', async () => {
    expect(await claude.doctor({ has: () => true, run: run('{ "loggedIn": true }') })).toEqual([
      { name: 'claude on PATH', status: 'ok' },
      { name: 'Claude Code logged in', status: 'ok' },
    ])
  })

  test('not logged in; not installed, so no login check', async () => {
    expect((await claude.doctor({ has: () => true, run: run('{ "loggedIn": false }') }))[1]).toMatchObject({ status: 'fail', detail: 'not logged in' })
    expect(await claude.doctor({ has: () => false, run: run('') })).toMatchObject([{ name: 'claude on PATH', status: 'fail' }])
  })
})
