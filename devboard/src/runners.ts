// The seam devboard drives an agent harness through, and the implementations by type. See docs/devboard.md#runners.
import { AntigravityRunner } from './runners/antigravity'
import { ClaudeRunner } from './runners/claude'
import type { HookPayload, Session } from './sessions'

// What the board may show for a runner's sessions.
export interface RunnerSupports {
  // The app a Join link opens; null when the runner has no Join link.
  join: { app: string } | null
  // Whether a session can stop to ask the user a question.
  question: boolean
  // Whether a session shows when it waits on a permission prompt.
  permission: boolean
}

// A doctor line, as hosts.ts's DoctorLine; declared here so the web build, which reads sessions.ts, never loads the hosts.
export type RunnerDoctorLine = { name: string; status: 'ok' | 'fail' | 'skip' | 'info'; detail?: string; fix?: string; hint?: string }

export interface RunnerDoctorContext {
  has: (cmd: string) => boolean
  // Never throws.
  run: (cmd: string[]) => Promise<{ code: number; stdout: string }>
}

export interface Runner {
  type: string
  // The harness's name in messages, e.g. rc's banner.
  label: string
  supports: RunnerSupports
  // An unattended board launch: the argv, and the regex of the line that means the harness is ready for the typed
  // prompt; null means the prompt is already in cmd. plugin is the bundled plugin's folder, root the repo's checkout.
  session(o: { name: string; prompt: string; args: string[]; plugin: string | null; root: string }): { cmd: string[]; ready: string | null }
  // devboard rc's interactive session; root is null outside a set-up repo.
  interactive(o: { args: string[]; plugin: string | null; root: string | null }): string[]
  // Run before session or interactive starts the harness, e.g. to put the plugin where the harness loads it.
  prepare(o: { plugin: string | null; root: string | null }): void
  // The text that starts a plugin skill on an issue.
  prompt(skill: string, issue: string): string
  // How the bundled plugin is loaded.
  pluginArgs(dir: string | null): string[]
  // A hook post's body in the common shape the board reads.
  payload(raw: unknown): HookPayload
  // A hook event's session state.
  nextState(event: string, payload: HookPayload): Pick<Session, 'state' | 'waitingOn'>
  // The session's Join link, from a hook's payload and the session's name; null when it has none (yet).
  joinUrl(payload: HookPayload, session: { name: string }): string | null
  doctor(ctx: RunnerDoctorContext): Promise<RunnerDoctorLine[]>
}

const builtIn = (): Record<string, Runner> => ({ claude: new ClaudeRunner(), antigravity: new AntigravityRunner() })

let runners: Record<string, Runner> | null = null

export function hasRunner(type: string): boolean {
  return Object.hasOwn((runners ??= builtIn()), type)
}

// What each runner type supports, for the board.
export function runnerSupports(): Record<string, RunnerSupports> {
  return Object.fromEntries(Object.entries((runners ??= builtIn())).map(([type, r]) => [type, r.supports]))
}

export function runnerFor(type: string): Runner {
  const r = (runners ??= builtIn())[type]
  if (!r) throw new Error(`unknown runner type ${type}`)
  return r
}

// Tests only: use these instead of the built-in ones; null restores them.
export function setRunners(r: Record<string, Runner> | null) {
  runners = r
}
