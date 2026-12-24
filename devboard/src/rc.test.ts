import { describe, expect, test } from 'bun:test'
import { parseConfig } from './config'
import { boardEnv, boardSession, launchBoard, parseEnvFile, portHolder, profileCommand, rcCommand, setupAdvice, setupCommand, stopBoard } from './rc'

const PLUGIN = '/pkg/plugin'

describe('rcCommand', () => {
  test("op secrets: caffeinate, op run on the profile's env file, the plugin, the repo's pin, the profile's, then the passed args", () => {
    const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, sessionPrefix: 'sf', runnerArgs: { claude: ['--model', 'm'] } })
    const p = { name: 'work', envFile: '/h/work.env', secrets: 'op' as const, runners: { claude: { type: 'claude', args: ['--effort', 'low'] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }
    expect(rcCommand(c, 4301, p, ['--effort', 'high'], () => true, undefined, PLUGIN)).toEqual({
      cmd: ['caffeinate', '-is', 'op', 'run', '--env-file=/h/work.env', '--no-masking', '--', 'claude', '--permission-mode', 'auto', '--remote-control', '--plugin-dir', '/pkg/plugin', '--model', 'm', '--effort', 'low', '--effort', 'high'],
      env: { DEVBOARD_PORT: '4301', DEVBOARD_PROFILE: 'work' },
    })
    expect(boardSession(c)).toBe('devboard-sf')
  })

  test('no secrets manager: the env file is loaded into the env, no caffeinate without it', () => {
    const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } })
    const read = (p: string) => (p === '/h/.env' ? 'GH_TOKEN=t\n' : '')
    expect(rcCommand(c, 20000, { name: 'me', envFile: '/h/.env', secrets: 'none', runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }, [], () => false, read, null)).toEqual({
      cmd: ['claude', '--permission-mode', 'auto', '--remote-control'],
      env: { DEVBOARD_PORT: '20000', DEVBOARD_PROFILE: 'me', GH_TOKEN: 't' },
    })
  })
})

describe('stopBoard', () => {
  const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, sessionPrefix: 'sf' })
  // `answers` is what the port check returns, in order; the last one repeats.
  function deps(killed: boolean, answers: boolean[], owner: string | null = null) {
    const seen = { kills: [] as string[], ports: [] as number[], sleeps: [] as number[] }
    let i = 0
    return {
      seen,
      port: () => 4301,
      root: () => '/code/here',
      owner: () => (owner ? { name: 'x', port: 4301, pid: 1, root: owner } : null),
      kill: async (session: string) => {
        seen.kills.push(session)
        return killed
      },
      serving: async (port: number) => {
        seen.ports.push(port)
        return answers[Math.min(i++, answers.length - 1)]
      },
      sleep: async (ms: number) => {
        seen.sleeps.push(ms)
      },
    }
  }

  test('killed and the port goes quiet: stopped, exit 0', async () => {
    const d = deps(true, [true, true, false])
    expect(await stopBoard(c, d)).toEqual({ line: 'Stopped devboard on port 4301 (tmux session devboard-sf)', code: 0 })
    expect(d.seen.kills).toEqual(['devboard-sf'])
    expect(d.seen.ports).toEqual([4301, 4301, 4301])
    expect(d.seen.sleeps).toEqual([250, 250])
  })

  test('killed but still answering after the wait: warning, exit 1', async () => {
    const d = deps(true, [true])
    expect(await stopBoard(c, d)).toEqual({ line: 'warning: killed tmux session devboard-sf, but something is still serving on port 4301', code: 1 })
    // 5 seconds of 250 ms polls.
    expect(d.seen.sleeps.length).toBe(20)
  })

  test('no session and a quiet port: nothing running, exit 0', async () => {
    const d = deps(false, [false])
    expect(await stopBoard(c, d)).toEqual({ line: 'No devboard is running for this repo (no tmux session devboard-sf, nothing on port 4301)', code: 0 })
    expect(d.seen.ports).toEqual([4301])
    expect(d.seen.sleeps).toEqual([])
  })

  test('no session but the port answers: rc did not start it, exit 1', async () => {
    const d = deps(false, [true])
    expect(await stopBoard(c, d)).toEqual({ line: 'devboard is serving on port 4301, but not in tmux session devboard-sf, so rc or devboard start did not start it; stop it with Ctrl-C where devboard start --foreground runs', code: 1 })
    expect(d.seen.ports).toEqual([4301])
    expect(d.seen.sleeps).toEqual([])
  })
})

describe('stopBoard with another checkout on the port', () => {
  test('says whose board it is and kills nothing', async () => {
    const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, sessionPrefix: 'sf' })
    const kills: string[] = []
    const d = { port: () => 4301, root: () => '/code/here', owner: () => ({ name: 'x', port: 4301, pid: 1, root: '/code/other' }), kill: async (s: string) => (kills.push(s), true), serving: async () => true, sleep: async () => {} }
    expect(await stopBoard(c, d)).toEqual({ line: 'No devboard is running for this repo; port 4301 is serving the board for /code/other (devboard stop there)', code: 0 })
    expect(kills).toEqual([])
  })
})

describe('portHolder', () => {
  const serving = (on: boolean) => async () => on
  const board = (root?: string) => () => ({ name: 'x', port: 20000, pid: 1, ...(root ? { root } : {}) })

  test('free when nothing answers, whatever the registry says', async () => {
    expect(await portHolder(20000, '/code/here', serving(false), board('/code/other'))).toEqual({ state: 'free' })
  })

  test("ours when this checkout's board is on it", async () => {
    expect(await portHolder(20000, '/code/here', serving(true), board('/code/here'))).toEqual({ state: 'ours' })
  })

  test("taken by another checkout's board, naming it", async () => {
    expect(await portHolder(20000, '/code/here', serving(true), board('/code/other'))).toEqual({ state: 'taken', why: 'port 20000 is in use by the board for /code/other (devboard stop there, or set "port" in ~/.devboard/settings.json)' })
  })

  test('taken with no entry, or an older one without a root, naming the port only', async () => {
    const why = 'port 20000 is in use, and not by a board for this checkout (stop what is on it, or set "port" in ~/.devboard/settings.json)'
    expect(await portHolder(20000, '/code/here', serving(true), () => null)).toEqual({ state: 'taken', why })
    expect(await portHolder(20000, '/code/here', serving(true), board())).toEqual({ state: 'taken', why })
  })
})

describe('boardEnv', () => {
  const p = { name: 'work', envFile: null, secrets: 'none' as const, runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }

  test('passes the set variables, the profile, and DEVBOARD_OPEN=1 from a plain shell', () => {
    expect(boardEnv(p, { PATH: '/bin', HOME: '/h', DEVBOARD_HOME: '/d', EDITOR: 'vi' })).toEqual(['-e', 'PATH=/bin', '-e', 'HOME=/h', '-e', 'DEVBOARD_HOME=/d', '-e', 'DEVBOARD_PROFILE=work', '-e', 'DEVBOARD_OPEN=1'])
  })

  test('DEVBOARD_OPEN=0 over SSH', () => {
    expect(boardEnv(p, { SSH_CONNECTION: '10.0.0.2 50000 10.0.0.1 22' })).toEqual(['-e', 'DEVBOARD_PROFILE=work', '-e', 'DEVBOARD_OPEN=0'])
  })
})

describe('profileCommand', () => {
  test('op secrets: the profile env file as given, the plugin, the plan folder, the pin, the passed args, and no DEVBOARD_PORT', () => {
    const p = { name: 'work', envFile: '/h/.devboard/work.env', secrets: 'op' as const, runners: { claude: { type: 'claude', args: ['--model', 'm'] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }
    expect(profileCommand(p, ['--effort', 'high'], () => true, undefined, PLUGIN)).toEqual({
      cmd: ['caffeinate', '-is', 'op', 'run', '--env-file=/h/.devboard/work.env', '--no-masking', '--', 'claude', '--permission-mode', 'auto', '--remote-control', '--plugin-dir', '/pkg/plugin', '--model', 'm', '--effort', 'high'],
      env: {},
    })
  })

  test('no secrets manager: the env file is loaded into the env; no env file, nothing added', () => {
    const read = (path: string) => (path === '/e' ? 'GH_TOKEN=t\n' : '')
    expect(profileCommand({ name: 'p', envFile: '/e', secrets: 'none', runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }, [], () => false, read).env).toEqual({ GH_TOKEN: 't' })
    expect(profileCommand({ name: 'p', envFile: null, secrets: 'none', runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }, [], () => false, read, null)).toEqual({
      cmd: ['claude', '--permission-mode', 'auto', '--remote-control'],
      env: {},
    })
  })
})

describe('parseEnvFile', () => {
  test('KEY=value lines; comments, blanks, and quotes; empty values kept', () => {
    expect(parseEnvFile('# c\nA=1\n\nB="two words"\nC=\nnot a line\n')).toEqual({ A: '1', B: 'two words', C: '' })
  })
})

describe('setupAdvice', () => {
  test('outside a git checkout: no setup to run', () => {
    const a = setupAdvice('/tmp/x', null, PLUGIN)
    expect(a.canRun).toBe(false)
    expect(a.lines[0]).toContain('/tmp/x is not a git checkout')
  })

  test('a checkout without a config, committed or per-user: the setup steps, loading the bundled plugin', () => {
    expect(setupAdvice('/r/sub', '/r', PLUGIN, () => '/h/.devboard/repos/o/r/devboard.json')).toEqual({
      lines: ['/r is not set up for the devboard workflow (no devboard.json in it or at /h/.devboard/repos/o/r/devboard.json).', '', 'To set it up:', '  claude --plugin-dir /pkg/plugin /devboard:setup', '  devboard doctor', '  devboard rc'],
      canRun: true,
    })
  })
})

describe('setupCommand', () => {
  test('claude with the plugin loaded, then the skill', () => {
    expect(setupCommand(PLUGIN)).toEqual(['claude', '--plugin-dir', '/pkg/plugin', '/devboard:setup'])
    expect(setupCommand(null)).toEqual(['claude', '/devboard:setup'])
  })
})

describe('launchBoard', () => {
  const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, sessionPrefix: 'sf' })
  const profile = { name: 'work', envFile: '/h/work.env', secrets: 'none' as const, runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }
  // `answers` is what the port check returns, in order (the first is portHolder's); the last one repeats.
  function deps(answers: boolean[], o: { owner?: string; tmuxCode?: number; session?: boolean } = {}) {
    const seen = { tmux: [] as string[][], sleeps: 0, envAsked: false }
    let i = 0
    return {
      seen,
      env: async () => {
        seen.envAsked = true
        return { PATH: '/bin' }
      },
      d: {
        serving: async () => answers[Math.min(i++, answers.length - 1)],
        owner: () => (o.owner ? { name: 'x', port: 4301, pid: 1, root: o.owner } : null),
        tmux: async (args: string[]) => {
          seen.tmux.push(args)
          return { code: o.tmuxCode ?? 0, stderr: o.tmuxCode ? 'no server\n' : '' }
        },
        hasSession: async () => o.session ?? true,
        sleep: async () => {
          seen.sleeps++
        },
      },
    }
  }

  test('a free port: starts start --foreground in the session at the root, then waits until it serves', async () => {
    const { d, seen, env } = deps([false, false, false, true])
    expect(await launchBoard(c, '/code/here', 4301, profile, env, d)).toEqual({ state: 'started' })
    expect(seen.tmux).toHaveLength(1)
    const args = seen.tmux[0]
    expect(args.slice(0, 6)).toEqual(['new-session', '-d', '-s', 'devboard-sf', '-c', '/code/here'])
    expect(args).toContain('PATH=/bin')
    expect(args).toContain('DEVBOARD_PROFILE=work')
    expect(args.at(-1)).toEndWith('cli.ts start --foreground')
    expect(seen.sleeps).toBe(2)
  })

  test("this checkout's board already serves: no tmux, env never asked for", async () => {
    const { d, seen, env } = deps([true], { owner: '/code/here' })
    expect(await launchBoard(c, '/code/here', 4301, profile, env, d)).toEqual({ state: 'already' })
    expect(seen.tmux).toEqual([])
    expect(seen.envAsked).toBe(false)
  })

  test("another checkout's board: taken, with portHolder's message", async () => {
    const { d, seen, env } = deps([true], { owner: '/code/other' })
    const r = await launchBoard(c, '/code/here', 4301, profile, env, d)
    expect(r).toEqual({ state: 'taken', why: 'port 4301 is in use by the board for /code/other (devboard stop there, or set "port" in ~/.devboard/settings.json)' })
    expect(seen.tmux).toEqual([])
  })

  test("tmux fails: failed, with tmux's stderr", async () => {
    const { d, env } = deps([false], { tmuxCode: 1 })
    expect(await launchBoard(c, '/code/here', 4301, profile, env, d)).toEqual({ state: 'failed', why: 'could not start devboard in tmux: no server' })
  })

  test('the session ends before the port answers: failed at once, not after the timeout', async () => {
    const { d, seen, env } = deps([false], { session: false })
    expect(await launchBoard(c, '/code/here', 4301, profile, env, d)).toEqual({ state: 'failed', why: 'the board exited before serving; run devboard start --foreground to see why' })
    expect(seen.sleeps).toBe(0)
  })

  test('never serves: failed after the wait', async () => {
    const { d, seen, env } = deps([false])
    const r = await launchBoard(c, '/code/here', 4301, profile, env, d)
    expect(r).toEqual({ state: 'failed', why: 'devboard did not come up on port 4301 within 120s; see tmux attach -t devboard-sf' })
    expect(seen.sleeps).toBe(120)
  })
})
