// The Antigravity CLI (agy) runner: auto mode, remote control for the Join link, the plugin from a copy under the
// repo's .devboard/agy/. See docs/sessions.md#antigravity.
import { cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { devboardHome } from '../home'
import type { Runner, RunnerDoctorContext, RunnerDoctorLine } from '../runners'
import type { HookPayload, Session } from '../sessions'

// agy skips a symlinked plugin and ignores .agents/plugins.json in an --add-dir folder, so it loads a real copy from
// here. The folder sorts after the repo, so agy still runs commands in the repo.
export const overlayDir = (root: string) => join(root, '.devboard', 'agy')

// Copy the plugin to the overlay, staged beside it and swapped in, so a running session never reads a half-written copy.
// The overlay ignores itself, so git never shows it.
export function refreshOverlay(root: string, plugin: string) {
  const dir = overlayDir(root)
  const tag = `${process.pid}-${Date.now()}`
  const stage = `${dir}.new-${tag}`
  const old = `${dir}.old-${tag}`
  try {
    cpSync(plugin, join(stage, '.agents', 'plugins', 'devboard'), { recursive: true, dereference: true })
    writeFileSync(join(stage, '.gitignore'), '*\n')
    mkdirSync(join(root, '.devboard'), { recursive: true })
    try {
      renameSync(dir, old)
    } catch {
      // No copy yet.
    }
    renameSync(stage, dir)
  } finally {
    rmSync(stage, { recursive: true, force: true })
    rmSync(old, { recursive: true, force: true })
  }
}

// agy logs `[remote-control-<id>-v2]` once remote control connects; the Join link is built from the last one.
export function remoteUrlFromLog(path: string): string | null {
  let log: string
  try {
    log = readFileSync(path, 'utf8')
  } catch {
    return null
  }
  const ids = [...log.matchAll(/\[remote-control-([0-9a-f-]+-v2)\]/g)]
  return ids.length ? `https://antigravity.google.com/r/${ids[ids.length - 1][1]}` : null
}

// The auto-update must be "true": agy keeps updating with "1".
const BASE = ['env', 'AGY_CLI_DISABLE_AUTO_UPDATE=true', 'agy', '--mode', 'auto', '--remote-control']

// agy's remote-control line, printed about 2s after launch; the prompt typed after it runs once.
const READY = 'on another device to take over'

type Payload = { conversationId?: unknown; transcriptPath?: unknown; toolCall?: { name?: unknown } }
const str = (v: unknown) => (typeof v === 'string' ? v : undefined)

export class AntigravityRunner implements Runner {
  readonly type = 'antigravity'
  readonly label = 'Antigravity'
  // A PreToolUse that will prompt looks like one that won't, so there is no permission state.
  readonly supports = { join: { app: 'Antigravity' }, question: true, permission: false }

  constructor(private readonly logs: () => string = () => join(devboardHome(), 'logs')) {}

  logPath(name: string) {
    return join(this.logs(), `${name}.log`)
  }

  session({ name, args, plugin, root }: { name: string; prompt: string; args: string[]; plugin: string | null; root: string }) {
    return { cmd: [...BASE, '--log-file', this.logPath(name), ...this.repoArgs(plugin, root), ...args], ready: READY }
  }

  interactive({ args, plugin, root }: { args: string[]; plugin: string | null; root: string | null }) {
    return [...BASE, ...(root ? this.repoArgs(plugin, root) : []), ...args]
  }

  // Trust the repo for this session only, so a launch never stops at "Do you trust this folder?", and load the plugin.
  private repoArgs(plugin: string | null, root: string) {
    return ['--settings', JSON.stringify({ trustedWorkspaces: [root] }), ...this.pluginArgs(plugin ? overlayDir(root) : null)]
  }

  prepare({ plugin, root }: { plugin: string | null; root: string | null }) {
    if (plugin && root) refreshOverlay(root, plugin)
    mkdirSync(this.logs(), { recursive: true })
  }

  prompt(skill: string, issue: string) {
    return `/devboard:${skill} ${issue}`
  }

  // dir is the overlay holding the plugin copy.
  pluginArgs(dir: string | null) {
    return dir ? ['--add-dir', dir] : []
  }

  payload(raw: unknown): HookPayload {
    const p = (raw && typeof raw === 'object' ? raw : {}) as Payload
    return { session_id: str(p.conversationId), tool_name: str(p.toolCall?.name), transcript_path: str(p.transcriptPath) }
  }

  // No end event: /exit fires no hook, so the tmux reconcile ends the session.
  nextState(event: string, payload: HookPayload): Pick<Session, 'state' | 'waitingOn'> {
    if (event === 'PreToolUse' && payload.tool_name === 'ask_question') return { state: 'waiting', waitingOn: 'question' }
    if (event === 'Stop') return { state: 'idle', waitingOn: null }
    return { state: 'running', waitingOn: null }
  }

  joinUrl(_payload: HookPayload, { name }: { name: string }) {
    return remoteUrlFromLog(this.logPath(name))
  }

  async doctor(ctx: RunnerDoctorContext): Promise<RunnerDoctorLine[]> {
    if (!ctx.has('agy')) return [{ name: 'agy on PATH', status: 'fail', detail: 'not found', fix: 'install the Antigravity CLI (agy) and sign in' }]
    const usage = await ctx.run(['agy', 'usage', '--json'])
    return [
      { name: 'agy on PATH', status: 'ok' },
      usage.code === 0
        ? { name: 'Antigravity signed in', status: 'ok' }
        : { name: 'Antigravity signed in', status: 'fail', detail: 'not signed in', fix: 'run agy login' },
    ]
  }
}
