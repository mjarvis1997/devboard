// Opening the board in the browser when it is launched. See docs/devboard.md#starting-it.

export const OPEN_WAIT_MS = 6000
export const OPEN_POLL_MS = 250

type Env = Record<string, string | undefined>

export function overSsh(env: Env): boolean {
  return Boolean(env.SSH_CONNECTION || env.SSH_CLIENT || env.SSH_TTY)
}

// DEVBOARD_OPEN for the server: an existing value wins, so rc's decision survives the tmux server's environment.
export function openFlag(env: Env): '0' | '1' {
  if (env.DEVBOARD_OPEN === '0' || env.DEVBOARD_OPEN === '1') return env.DEVBOARD_OPEN
  return overSsh(env) ? '0' : '1'
}

export function openCommand(url: string, platform: string, has: (cmd: string) => boolean): string[] | null {
  if (platform === 'darwin') return ['open', url]
  return has('xdg-open') ? ['xdg-open', url] : null
}

// What the wait touches outside the process, stubbed in tests.
export interface OpenDeps {
  pageSeen: () => boolean
  open: () => Promise<void>
  sleep: (ms: number) => Promise<void>
}

// Open the board unless a page (a tab left from the previous run) connects first.
export async function openUnlessPage(deps: OpenDeps): Promise<void> {
  for (let waited = 0; ; waited += OPEN_POLL_MS) {
    if (deps.pageSeen()) return
    if (waited >= OPEN_WAIT_MS) break
    await deps.sleep(OPEN_POLL_MS)
  }
  await deps.open()
}

// Failures are silent: the URLs are printed either way.
export async function openBrowser(url: string): Promise<void> {
  const cmd = openCommand(url, process.platform, (c) => Bun.which(c) !== null)
  if (!cmd) return
  try {
    await Bun.spawn(cmd, { stdin: 'ignore', stdout: 'ignore', stderr: 'ignore' }).exited
  } catch {}
}
