import { describe, expect, test } from 'bun:test'
import { parseConfig } from './config'
import { boardEnv, boardSession, launchBoard, parseEnvFile, profileCommand, rcCommand, serverRefusal, setupAdvice, setupCommand, stopBoard, type ServerOn } from './rc'

const PLUGIN = '/pkg/plugin'

describe('rcCommand', () => {
  test("op secrets: caffeinate, op run on the profile's env file, the plugin, the repo's pin, the profile's, then the passed args", () => {
    const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, sessionPrefix: 'sf', runnerArgs: { claude: ['--model', 'm'] } })
    const p = { name: 'work', envFile: '/h/work.env', secrets: 'op' as const, runners: { claude: { type: 'claude', args: ['--effort', 'low'] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }
    expect(rcCommand(c, 4301, p, ['--effort', 'high'], () => true, undefined, PLUGIN)).toEqual({
      cmd: ['caffeinate', '-is', 'op', 'run', '--env-file=/h/work.env', '--no-masking', '--', 'claude', '--permission-mode', 'auto', '--remote-control', '--plugin-dir', '/pkg/plugin', '--model', 'm', '--effort', 'low', '--effort', 'high'],
      env: { DEVBOARD_PORT: '4301', DEVBOARD_PROFILE: 'work' },
    })
    expect(boardSession(20000, 20000)).toBe('devboard')
    expect(boardSession(4301, 20000)).toBe('devboard-4301')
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
  const SERVER: ServerOn = { state: 'server', profile: 'work', preview: false }
  // `answers` is what the port check returns, in order; the last one repeats. `killable` are the sessions that exist.
  function deps(killable: string[], answers: boolean[], server: ServerOn = SERVER) {
    const seen = { kills: [] as string[], ports: [] as number[], sleeps: [] as number[] }
    let i = 0
    return {
      seen,
      port: () => 4301,
      server: async () => server,
      session: () => 'devboard',
      kill: async (session: string) => {
        seen.kills.push(session)
        return killable.includes(session)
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

  test('killed and the port goes quiet: stopped, sessions kept, exit 0', async () => {
    const d = deps(['devboard'], [true, true, false])
    expect(await stopBoard(c, d)).toEqual({ line: 'Stopped devboard on port 4301 (tmux session devboard); sessions and dev servers keep running', code: 0 })
    expect(d.seen.kills).toEqual(['devboard'])
    expect(d.seen.ports).toEqual([4301, 4301, 4301])
    expect(d.seen.sleeps).toEqual([250, 250])
  })

  test('killed but still answering after the wait: warning, exit 1', async () => {
    const d = deps(['devboard'], [true])
    expect(await stopBoard(c, d)).toEqual({ line: 'warning: killed tmux session devboard, but something is still serving on port 4301', code: 1 })
    // 5 seconds of 250 ms polls.
    expect(d.seen.sleeps.length).toBe(20)
  })

  test('no session and a quiet port: nothing running, exit 0', async () => {
    const d = deps([], [false], { state: 'none' })
    expect(await stopBoard(c, d)).toEqual({ line: 'No devboard is running (no tmux session devboard, nothing on port 4301)', code: 0 })
    expect(d.seen.sleeps).toEqual([])
  })

  test('no session but the server answers: rc did not start it, exit 1', async () => {
    const d = deps([], [true])
    expect(await stopBoard(c, d)).toEqual({ line: 'devboard is serving on port 4301, but not in tmux session devboard, so rc or devboard start did not start it; stop it with Ctrl-C where devboard start --foreground runs', code: 1 })
  })

  test("an older devboard on the port: this checkout's old session is stopped", async () => {
    const d = deps(['devboard-sf'], [true, false], { state: 'foreign' })
    expect(await stopBoard(c, d)).toEqual({ line: 'Stopped devboard on port 4301 (tmux session devboard-sf); sessions and dev servers keep running', code: 0 })
    expect(d.seen.kills).toEqual(['devboard', 'devboard-sf'])
  })

  test('something else on the port, with no session to kill: says so, exit 1', async () => {
    const d = deps([], [true], { state: 'foreign' })
    expect((await stopBoard(null, d)).line).toContain('not by a devboard server')
    expect(d.seen.kills).toEqual(['devboard'])
  })
})

describe('serverRefusal', () => {
  test('none for no server or the same profile; the profile, preview and foreign cases each say what to do', () => {
    expect(serverRefusal({ state: 'none' }, 20000, 'work')).toBeNull()
    expect(serverRefusal({ state: 'server', profile: 'work', preview: false }, 20000, 'work')).toBeNull()
    expect(serverRefusal({ state: 'server', profile: 'bot', preview: false }, 20000, 'work')).toBe('the board on port 20000 runs as profile bot; start this repo with DEVBOARD_PROFILE=bot (or devboard rc --profile bot), or run a separate board with DEVBOARD_PORT=<another port>')
    expect(serverRefusal({ state: 'server', profile: null, preview: false }, 20000, 'work')).toBe('the board on port 20000 runs with no profile; run devboard stop and start it again, or run a separate board with DEVBOARD_PORT=<another port>')
    expect(serverRefusal({ state: 'server', profile: 'work', preview: true }, 20000, 'work')).toContain('a devboard preview')
    expect(serverRefusal({ state: 'foreign' }, 20000, 'work')).toContain('run devboard stop once')
  })
})

describe('boardEnv', () => {
  const p = { name: 'work', envFile: null, secrets: 'none' as const, runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }

  test('passes the set variables, the profile, DEVBOARD_OPEN=1 from a plain shell, and the checkout to join', () => {
    expect(boardEnv(p, { PATH: '/bin', HOME: '/h', DEVBOARD_HOME: '/d', DEVBOARD_PORT: '4301', EDITOR: 'vi' }, '/code/here')).toEqual(['-e', 'PATH=/bin', '-e', 'HOME=/h', '-e', 'DEVBOARD_HOME=/d', '-e', 'DEVBOARD_PORT=4301', '-e', 'DEVBOARD_PROFILE=work', '-e', 'DEVBOARD_OPEN=1', '-e', 'DEVBOARD_JOIN=/code/here'])
  })

  test('DEVBOARD_OPEN=0 over SSH', () => {
    expect(boardEnv(p, { SSH_CONNECTION: '10.0.0.2 50000 10.0.0.1 22' }, '/r')).toEqual(['-e', 'DEVBOARD_PROFILE=work', '-e', 'DEVBOARD_OPEN=0', '-e', 'DEVBOARD_JOIN=/r'])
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
  const profile = { name: 'work', envFile: '/h/work.env', secrets: 'none' as const, runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }
  // `servers` is what the port answers, in order; the last one repeats.
  function deps(servers: ServerOn[], o: { tmuxCode?: number; session?: boolean; join?: { ok: true; key: string; already: boolean } | { ok: false; error: string } } = {}) {
    const seen = { tmux: [] as string[][], sleeps: 0, envAsked: false, joins: [] as string[] }
    let i = 0
    return {
      seen,
      env: async () => {
        seen.envAsked = true
        return { PATH: '/bin' }
      },
      d: {
        server: async () => servers[Math.min(i++, servers.length - 1)],
        join: async (_port: number, root: string) => {
          seen.joins.push(root)
          return o.join ?? { ok: true as const, key: 'o/here', already: false }
        },
        session: () => 'devboard',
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
  const NONE: ServerOn = { state: 'none' }
  const SAME: ServerOn = { state: 'server', profile: 'work', preview: false }

  test('nothing on the port: starts start --foreground joining this checkout, then waits until it answers and joins', async () => {
    const { d, seen, env } = deps([NONE, NONE, NONE, SAME], { join: { ok: true, key: 'o/here', already: true } })
    expect(await launchBoard('/code/here', 4301, profile, env, d)).toEqual({ state: 'started', key: 'o/here' })
    expect(seen.tmux).toHaveLength(1)
    const args = seen.tmux[0]
    expect(args.slice(0, 6)).toEqual(['new-session', '-d', '-s', 'devboard', '-c', '/code/here'])
    expect(args).toContain('PATH=/bin')
    expect(args).toContain('DEVBOARD_PROFILE=work')
    expect(args).toContain('DEVBOARD_JOIN=/code/here')
    expect(args.at(-1)).toEndWith('cli.ts start --foreground')
    expect(seen.joins).toEqual(['/code/here'])
    expect(seen.sleeps).toBe(2)
  })

  test('the new server refuses the repo: failed at once with its error, not after the timeout', async () => {
    const { d, seen, env } = deps([NONE, SAME], { join: { ok: false, error: 'o/here is already on the board from /code/other' } })
    expect(await launchBoard('/code/here', 4301, profile, env, d)).toEqual({ state: 'failed', why: 'o/here is already on the board from /code/other' })
    expect(seen.sleeps).toBe(0)
  })

  test('a server as the same profile: joins, no tmux, env never asked for', async () => {
    const { d, seen, env } = deps([SAME])
    expect(await launchBoard('/code/here', 4301, profile, env, d)).toEqual({ state: 'joined', key: 'o/here' })
    expect(seen.joins).toEqual(['/code/here'])
    expect(seen.tmux).toEqual([])
    expect(seen.envAsked).toBe(false)
    const again = deps([SAME], { join: { ok: true, key: 'o/here', already: true } })
    expect(await launchBoard('/code/here', 4301, profile, again.env, again.d)).toEqual({ state: 'already', key: 'o/here' })
    const refused = deps([SAME], { join: { ok: false, error: 'sessionPrefix "dev" is already used' } })
    expect(await launchBoard('/code/here', 4301, profile, refused.env, refused.d)).toEqual({ state: 'failed', why: 'sessionPrefix "dev" is already used' })
  })

  test('a server as another profile, or something else on the port: taken, nothing joined or started', async () => {
    for (const server of [{ state: 'server', profile: 'bot', preview: false }, { state: 'foreign' }] as ServerOn[]) {
      const { d, seen, env } = deps([server])
      expect((await launchBoard('/code/here', 4301, profile, env, d)).state).toBe('taken')
      expect([seen.joins, seen.tmux]).toEqual([[], []])
    }
  })

  test("tmux fails: failed, with tmux's stderr", async () => {
    const { d, env } = deps([NONE], { tmuxCode: 1 })
    expect(await launchBoard('/code/here', 4301, profile, env, d)).toEqual({ state: 'failed', why: 'could not start devboard in tmux: no server' })
  })

  test('the session ends before the repo is up: failed at once, not after the timeout', async () => {
    const { d, seen, env } = deps([NONE], { session: false })
    expect(await launchBoard('/code/here', 4301, profile, env, d)).toEqual({ state: 'failed', why: 'the board exited before serving; run devboard start --foreground to see why' })
    expect(seen.sleeps).toBe(0)
  })

  test('never comes up: failed after the wait', async () => {
    const { d, seen, env } = deps([NONE])
    const r = await launchBoard('/code/here', 4301, profile, env, d)
    expect(r).toEqual({ state: 'failed', why: 'devboard did not come up on port 4301 within 120s; see tmux attach -t devboard' })
    expect(seen.sleeps).toBe(120)
  })
})
