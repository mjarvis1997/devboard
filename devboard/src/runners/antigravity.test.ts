import { describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AntigravityRunner, overlayDir, refreshOverlay, remoteUrlFromLog } from './antigravity'

const tmp = () => mkdtempSync(join(tmpdir(), 'devboard-agy-'))
const LOGS = '/h/.devboard/logs'
const agy = new AntigravityRunner(() => LOGS)
const BASE = ['env', 'AGY_CLI_DISABLE_AUTO_UPDATE=true', 'agy', '--mode', 'auto', '--remote-control']
const TRUST = ['--settings', '{"trustedWorkspaces":["/repo"]}']

// The pane line agy prints once remote control is on, as captured from agy 1.5.30.
const READY_LINE = '     Open https://antigravity.google.com/r/9f18accc-a958-4783-8b03-bdc87a604721-v2 on another device to take over.'
// Log lines from agy 1.5.30's --log-file.
const LOG_LINES = [
  'I1214 03:11:58.135888     918 remote_control_v2.go:2258] [remote-control-9f18accc-a958-4783-8b03-bdc87a604721-v2] Starting V2 remote control connection to: https://jetski-webchannel.googleapis.com:443',
  'I1214 03:11:58.294786     918 remote_control_v2.go:2439] [remote-control-9f18accc-a958-4783-8b03-bdc87a604721-v2] Connection status: Connected',
]
const URL = 'https://antigravity.google.com/r/9f18accc-a958-4783-8b03-bdc87a604721-v2'

describe('commands', () => {
  test('a board session: auto mode, remote control, its log file, the repo trusted, the plugin overlay, then the args', () => {
    const { cmd, ready } = agy.session({ name: 'af-refine-42', prompt: '/devboard:refine 42', args: ['--model', 'm'], plugin: '/pkg/plugin', root: '/repo' })
    expect(cmd).toEqual([...BASE, '--log-file', `${LOGS}/af-refine-42.log`, ...TRUST, '--add-dir', '/repo/.devboard/agy', '--model', 'm'])
    expect(new RegExp(ready!).test(READY_LINE)).toBe(true)
  })

  test('an interactive session: no log file; without a repo, no trust and no plugin', () => {
    expect(agy.interactive({ args: ['--mode', 'accept-edits'], plugin: '/pkg/plugin', root: '/repo' })).toEqual([...BASE, ...TRUST, '--add-dir', '/repo/.devboard/agy', '--mode', 'accept-edits'])
    expect(agy.interactive({ args: [], plugin: null, root: '/repo' })).toEqual([...BASE, ...TRUST])
    expect(agy.interactive({ args: [], plugin: '/pkg/plugin', root: null })).toEqual(BASE)
  })

  test('a skill is a plugin slash command', () => {
    expect(agy.prompt('refine', '42')).toBe('/devboard:refine 42')
  })
})

describe('the plugin overlay', () => {
  const plugin = () => {
    const dir = tmp()
    mkdirSync(join(dir, 'skills', 'p'), { recursive: true })
    writeFileSync(join(dir, 'skills', 'p', 'SKILL.md'), 'v1')
    return dir
  }

  test('copies the plugin under .agents/plugins/devboard, ignoring itself, and replaces an older copy', () => {
    const root = tmp()
    const src = plugin()
    refreshOverlay(root, src)
    const skill = join(overlayDir(root), '.agents', 'plugins', 'devboard', 'skills', 'p', 'SKILL.md')
    expect(readFileSync(skill, 'utf8')).toBe('v1')
    expect(readFileSync(join(overlayDir(root), '.gitignore'), 'utf8')).toBe('*\n')
    writeFileSync(join(src, 'skills', 'p', 'SKILL.md'), 'v2')
    refreshOverlay(root, src)
    expect(readFileSync(skill, 'utf8')).toBe('v2')
    expect(readdirSync(join(root, '.devboard'))).toEqual(['agy'])
  })

  test('prepare makes the overlay only with a repo and a plugin', () => {
    const root = tmp()
    const logs = join(tmp(), 'logs')
    const runner = new AntigravityRunner(() => logs)
    runner.prepare({ plugin: null, root })
    runner.prepare({ plugin: plugin(), root: null })
    expect(existsSync(overlayDir(root))).toBe(false)
    expect(existsSync(logs)).toBe(true)
    runner.prepare({ plugin: plugin(), root })
    expect(existsSync(overlayDir(root))).toBe(true)
  })
})

describe('hooks', () => {
  // As agy 1.5.30 posts it, trimmed.
  const pre = (tool: string) => ({
    conversationId: '587e3d70-162e-4a76-9a55-b548f0b7c0df',
    cwd: '/repo',
    hookEventName: 'PreToolUse',
    toolCall: { args: {}, id: 'call_1', name: tool },
    transcriptPath: '/h/.gemini/antigravity-cli/brain/587e3d70-162e-4a76-9a55-b548f0b7c0df/.system_generated/logs/transcript.jsonl',
  })

  test('payload maps the camelCase fields to the common ones', () => {
    expect(agy.payload(pre('ask_question'))).toEqual({
      session_id: '587e3d70-162e-4a76-9a55-b548f0b7c0df',
      tool_name: 'ask_question',
      transcript_path: '/h/.gemini/antigravity-cli/brain/587e3d70-162e-4a76-9a55-b548f0b7c0df/.system_generated/logs/transcript.jsonl',
    })
    expect(agy.payload(null)).toEqual({ session_id: undefined, tool_name: undefined, transcript_path: undefined })
    expect(agy.payload({ conversationId: 5, toolCall: 'x' })).toEqual({ session_id: undefined, tool_name: undefined, transcript_path: undefined })
  })

  test('hook transition table: a question waits, Stop is idle, the rest runs; no permission or end state', () => {
    const state = (event: string, raw: object = {}) => agy.nextState(event, agy.payload(raw))
    expect(state('SessionStart')).toEqual({ state: 'running', waitingOn: null })
    expect(state('PreToolUse', pre('ask_question'))).toEqual({ state: 'waiting', waitingOn: 'question' })
    expect(state('PreToolUse', pre('run_command'))).toEqual({ state: 'running', waitingOn: null })
    expect(state('PostToolUse', pre('ask_question'))).toEqual({ state: 'running', waitingOn: null })
    expect(state('Stop', { terminationReason: 'NO_TOOL_CALL' })).toEqual({ state: 'idle', waitingOn: null })
    expect(agy.supports).toEqual({ join: { app: 'Antigravity' }, question: true, permission: false })
  })
})

describe('joinUrl', () => {
  test("builds the link from the session log's last remote-control id", () => {
    const logs = tmp()
    const runner = new AntigravityRunner(() => logs)
    writeFileSync(join(logs, 'af-plan-7.log'), ['I1214 starting', ...LOG_LINES, ''].join('\n'))
    expect(runner.joinUrl({}, { name: 'af-plan-7' })).toBe(URL)
    writeFileSync(join(logs, 'af-plan-8.log'), [LOG_LINES[0].replace('9f18accc', '00000000'), ...LOG_LINES].join('\n'))
    expect(runner.joinUrl({}, { name: 'af-plan-8' })).toBe(URL)
  })

  test('null with no log, or no remote-control id in it yet', () => {
    const logs = tmp()
    writeFileSync(join(logs, 'early.log'), 'I1214 starting\n')
    expect(remoteUrlFromLog(join(logs, 'early.log'))).toBeNull()
    expect(remoteUrlFromLog(join(logs, 'missing.log'))).toBeNull()
  })
})

describe('doctor', () => {
  test('on PATH and signed in', async () => {
    expect(await agy.doctor({ has: () => true, run: async () => ({ code: 0, stdout: '{}' }) })).toEqual([
      { name: 'agy on PATH', status: 'ok' },
      { name: 'Antigravity signed in', status: 'ok' },
    ])
  })

  test('signed out; not installed, so no sign-in check', async () => {
    expect((await agy.doctor({ has: () => true, run: async () => ({ code: 1, stdout: '' }) }))[1]).toMatchObject({ status: 'fail', fix: 'run agy login' })
    expect(await agy.doctor({ has: () => false, run: async () => ({ code: 0, stdout: '' }) })).toMatchObject([{ name: 'agy on PATH', status: 'fail' }])
  })
})
