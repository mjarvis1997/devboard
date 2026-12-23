// The Claude Code runner: auto permission mode, Remote Control for the Join link, the plugin by --plugin-dir. See docs/devboard.md#runners.
import { closeSync, openSync, readSync } from 'node:fs'
import type { Runner, RunnerDoctorContext, RunnerDoctorLine } from '../runners'
import type { HookPayload, Session } from '../sessions'

// Remote Control writes its URL in a `bridge_status` line once it connects, which can be well after the session's first entries.
const TRANSCRIPT_SCAN_BYTES = 1024 * 1024
const CHUNK_BYTES = 64 * 1024

function bridgeUrl(line: string): string | null {
  if (!line.includes('"bridge_status"')) return null
  try {
    const url = (JSON.parse(line) as { url?: unknown }).url
    return typeof url === 'string' && url.startsWith('https://claude.ai/') ? url : null
  } catch {
    // A line cut off at the scan limit, or not JSON.
    return null
  }
}

export function remoteUrlFromTranscript(path: string): string | null {
  let fd: number
  try {
    fd = openSync(path, 'r')
  } catch {
    return null
  }
  try {
    const buf = Buffer.alloc(CHUNK_BYTES)
    // Bytes, not a string, so a character split across two chunks survives.
    let rest: Buffer = Buffer.alloc(0)
    for (let at = 0; at < TRANSCRIPT_SCAN_BYTES; ) {
      const n = readSync(fd, buf, 0, buf.length, at)
      if (n === 0) break
      at += n
      const data = Buffer.concat([rest, buf.subarray(0, n)])
      const end = data.lastIndexOf(10)
      for (const line of data.toString('utf8', 0, end + 1).split('\n')) {
        const url = bridgeUrl(line)
        if (url) return url
      }
      rest = data.subarray(end + 1)
    }
    return bridgeUrl(rest.toString('utf8'))
  } catch {
    return null
  } finally {
    closeSync(fd)
  }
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
