// The Claude Code runner: auto permission mode, Remote Control for the Join link, the plugin by --plugin-dir. See docs/devboard.md#runners.
import { closeSync, openSync, readSync } from 'node:fs'
import type { Runner, RunnerDoctorContext, RunnerDoctorLine } from '../runners'
import type { HookPayload, Session } from '../sessions'

// Remote Control writes its URL in a `bridge_status` line near the start of the transcript.
const TRANSCRIPT_HEAD_BYTES = 64 * 1024

export function remoteUrlFromTranscript(path: string): string | null {
  let head: string
  try {
    const fd = openSync(path, 'r')
    try {
      const buf = Buffer.alloc(TRANSCRIPT_HEAD_BYTES)
      head = buf.toString('utf8', 0, readSync(fd, buf, 0, buf.length, 0))
    } finally {
      closeSync(fd)
    }
  } catch {
    return null
  }
  for (const line of head.split('\n')) {
    if (!line.includes('"bridge_status"')) continue
    try {
      const url = (JSON.parse(line) as { url?: unknown }).url
      if (typeof url === 'string' && url.startsWith('https://claude.ai/')) return url
    } catch {
      // A line cut off at the end of the head, or not JSON.
    }
  }
  return null
}

const BASE = ['claude', '--permission-mode', 'auto', '--remote-control']

export class ClaudeRunner implements Runner {
  readonly type = 'claude'
  readonly label = 'Claude Code'
  readonly supports = { join: { app: 'Claude app' }, question: true, permission: true }

  session({ name, args, plugin }: { name: string; prompt: string; args: string[]; plugin: string | null; root: string }) {
    // The prompt is typed once the input prompt shows, as a slash command.
    return { cmd: [...BASE, name, ...this.pluginArgs(plugin), ...args], ready: '^❯' }
  }

  interactive({ args, plugin }: { args: string[]; plugin: string | null; root: string | null }) {
    return [...BASE, ...this.pluginArgs(plugin), ...args]
  }

  // --plugin-dir loads the plugin where it is.
  prepare() {}

  prompt(skill: string, issue: string) {
    return `/devboard:${skill} ${issue}`
  }

  pluginArgs(dir: string | null) {
    return dir ? ['--plugin-dir', dir] : []
  }

  payload(raw: unknown): HookPayload {
    return raw && typeof raw === 'object' ? (raw as HookPayload) : {}
  }

  nextState(event: string, payload: HookPayload): Pick<Session, 'state' | 'waitingOn'> {
    switch (event) {
      case 'PermissionRequest':
        return { state: 'waiting', waitingOn: 'permission' }
      case 'PreToolUse':
        return payload.tool_name === 'AskUserQuestion' ? { state: 'waiting', waitingOn: 'question' } : { state: 'running', waitingOn: null }
      case 'Stop':
        return { state: 'idle', waitingOn: null }
      case 'SessionEnd':
        return { state: 'ended', waitingOn: null }
      // SessionStart, PostToolUse, and anything else: the session is working again.
      default:
        return { state: 'running', waitingOn: null }
    }
  }

  joinUrl(payload: HookPayload) {
    return payload.transcript_path ? remoteUrlFromTranscript(payload.transcript_path) : null
  }

  async doctor(ctx: RunnerDoctorContext): Promise<RunnerDoctorLine[]> {
    if (!ctx.has('claude')) return [{ name: 'claude on PATH', status: 'fail', detail: 'not found', fix: 'install Claude Code: https://claude.com/claude-code' }]
    const auth = await ctx.run(['claude', 'auth', 'status'])
    return [
      { name: 'claude on PATH', status: 'ok' },
      /"loggedIn":\s*true/.test(auth.stdout)
        ? { name: 'Claude Code logged in', status: 'ok' }
        : { name: 'Claude Code logged in', status: 'fail', detail: 'not logged in', fix: 'run claude once and log in with your claude.ai account (Remote Control needs it)' },
    ]
  }
}
