import { describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { plain } from './style'
import { cli, cloneScript, configValue, linkLine, notifyBoard, serverCommand, USAGE, type Deps } from './cli'
import { ConfigError, DEFAULT_COMMIT_FORMAT, defaultConfig, NoConfigError, parseConfig, type Config } from './config'
import pkg from '../package.json'
import { GitHubClient } from './github/gh'
import { GitHubCodeHost } from './github/code'
import { GitHubIssueTracker } from './github/issues'
import { HostError, type CodeHost, type IssueTracker } from './hosts'

const FIXTURES = new URL('../test/fixtures/locks', import.meta.url).pathname
const servers = { lockDir: FIXTURES, up: 'bin/up --app', down: 'bin/down', appPort: 3000 }

describe('serverCommand', () => {
  const server = expect.stringMatching(/src\/server\.ts$/)
  test('op secrets run the server under op run, and caffeinate when present', () => {
    const p = { name: 'work', envFile: '/h/work.env', secrets: 'op' as const, runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }
    expect(serverCommand(p, () => true)).toEqual(['caffeinate', '-is', 'op', 'run', '--env-file=/h/work.env', '--no-masking', '--', 'bun', 'run', server])
  })
  test('no secrets manager: Bun loads the env file, if any', () => {
    expect(serverCommand({ name: 'me', envFile: '/h/.env', secrets: 'none', runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }, () => false)).toEqual(['bun', '--env-file=/h/.env', 'run', server])
    expect(serverCommand({ name: 'me', envFile: null, secrets: 'none', runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const }, () => false)).toEqual(['bun', 'run', server])
  })
})

describe('configValue', () => {
  test('dotted keys; unknown is undefined', () => {
    const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, runnerArgs: { claude: ['--model', 'm'] }, stations: { servers: { lockDir: '/l', up: 'u', down: 'd' } } })
    expect(configValue(c, 'runnerArgs.claude')).toEqual(['--model', 'm'])
    expect(configValue(c, 'stations.servers.up')).toBe('u')
    expect(configValue(c, 'stations.testDb')).toBeNull()
    expect(configValue(c, 'stations.nope')).toBeUndefined()
    expect(configValue(c, 'project.length')).toBeUndefined()
  })
})

// Records gh calls and output; `replies` answers gh by its first two arguments.
function stub(
  replies: Record<string, string> = {},
  stdin: string | null = null,
  c: Config = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, stations: { servers } }),
  remote: string | null = null,
) {
  const calls: string[][] = []
  const disk: Record<string, string> = {}
  const out: string[] = []
  const err: string[] = []
  const client = new GitHubClient(async (args) => {
    calls.push(args)
    return replies[args.slice(0, 2).join(' ')] ?? ''
  })
  const deps: Deps = {
    tracker: () => new GitHubIssueTracker({ kind: 'github', project: 'test-project' }, client),
    code: () => new GitHubCodeHost(client),
    config: () => c,
    setupConfig: () => c,
    configured: () => true,
    remote: async () => remote,
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    paint: () => plain,
    stdin: async () => stdin,
    doctor: () => { throw new Error('not in this test') },
    stop: async () => { throw new Error('not in this test') },
    pluginDir: () => '/pkg/plugin',
    plansDir: () => '/data/devboard/plans/o/r',
    refinedDir: () => '/data/devboard/refined/o/r',
    me: async () => 'dev',
    readFile: (path) => disk[path] ?? '',
    configFile: () => '/r/devboard.json',
    git: async () => { throw new Error('not in this test') },
    boardPort: () => undefined,
    repoKey: () => 'o/r',
    notifyBoard: async () => { throw new Error('not in this test') },
    files: () => ({
      committed: '/r/devboard.json',
      user: '/h/.devboard/repos/o/r/devboard.json',
      exists: (path) => path in disk,
      read: (path) => disk[path],
      write: (path, text) => {
        disk[path] = text
      },
    }),
  }
  return { deps, calls, out, err, disk }
}

describe('linkLine', () => {
  test('the board URLs with the issue in the hash; remote only with a base URL', () => {
    expect(linkLine('7', 4300, 'http://mac.tail.ts.net', 'o/r')).toBe('local=http://localhost:4300/o/r/#7 remote=http://mac.tail.ts.net:4300/o/r/#7')
    expect(linkLine('7', 4300, 'https://box.example.ts.net', 'o/r')).toBe('local=http://localhost:4300/o/r/#7 remote=https://box.example.ts.net:4300/o/r/#7')
    expect(linkLine('7', 4301, null, 'local/repo')).toBe('local=http://localhost:4301/local/repo/#7')
    expect(linkLine('ENG-45', 4301, null, 'o/r')).toBe('local=http://localhost:4301/o/r/#ENG-45')
  })
  test('with plan, the plan page', () => {
    expect(linkLine('7', 4300, 'http://mac.tail.ts.net', 'o/r', true)).toBe('local=http://localhost:4300/o/r/plan/7 remote=http://mac.tail.ts.net:4300/o/r/plan/7')
  })
})

describe('cli helpers', () => {
  test('argument errors exit 2 with the usage', async () => {
    for (const args of [[], ['nope'], ['status'], ['status', 'x'], ['step', '1', '2', '3', 't'], ['branch', 'work', '5'], ['branch', 'plan', '5'], ['branch', 'prefix', 'x'], ['approach-marker', 'x'], ['plan'], ['plan', 'dir', 'x'], ['plan', 'path'], ['plan', 'path', '0'], ['plan', 'path', '038'], ['plan', 'path', '../x'], ['plan', 'path', 'ENG'], ['config', '--raw'], ['config', 'a', 'b'], ['config', 'set', 'port'], ['init'], ['init', '--project'], ['init', '--committed'], ['serving', 'x'], ['start', 'x'], ['start', '--nope'], ['start', '--foreground', 'x'], ['stop', 'x'], ['link'], ['link', '0'], ['link', '1', '2'], ['link', '--plan'], ['link', '--plan', '0'], ['--version', 'x'], ['plugin-dir', 'x'], ['track'], ['track', 'filed'], ['track', 'filed', '0'], ['track', 'filed', 'a.b-1'], ['track', 'filed', '1', '2']]) {
      const s = stub()
      expect(await cli(args, s.deps)).toBe(2)
      expect(s.err).toEqual([USAGE])
      expect(s.calls).toEqual([])
    }
  })

  test('help prints the usage in its three groups, everyday first, with every command main handles', async () => {
    const s = stub()
    expect(await cli(['help'], s.deps)).toBe(0)
    expect(s.out).toEqual([USAGE])
    const titles = ['Everyday', 'Setup', 'Called by the skills'].map((t) => USAGE.indexOf(`\n${t}\n`))
    expect(titles.every((i) => i > 0)).toBe(true)
    expect([...titles].sort((a, b) => a - b)).toEqual(titles)
    const src = await Bun.file(new URL('./cli.ts', import.meta.url)).text()
    const main = src.slice(src.indexOf('export async function main('), src.indexOf('// Off GitHub with no config'))
    const cases = [...main.matchAll(/case '([a-z][a-z-]*)'/g)].map((m) => m[1])
    expect(cases.length).toBeGreaterThan(20)
    for (const c of cases) expect(USAGE).toMatch(new RegExp(`\\n  ${c}( |\\n|$)`))
  })

  test('stop prints its line to out on exit 0 and to err on exit 1', async () => {
    const ok = stub()
    ok.deps.stop = async () => ({ line: 'Stopped devboard', code: 0 })
    expect(await cli(['stop'], ok.deps)).toBe(0)
    expect(ok.out).toEqual(['Stopped devboard'])
    expect(ok.err).toEqual([])
    const bad = stub()
    bad.deps.stop = async () => ({ line: 'warning: still serving', code: 1 })
    expect(await cli(['stop'], bad.deps)).toBe(1)
    expect(bad.out).toEqual([])
    expect(bad.err).toEqual(['warning: still serving'])
  })

  test('plugin-dir prints the bundled plugin folder, or fails without one', async () => {
    const s = stub()
    expect(await cli(['plugin-dir'], s.deps)).toBe(0)
    expect(s.out).toEqual(['/pkg/plugin'])
    const none = stub()
    expect(await cli(['plugin-dir'], { ...none.deps, pluginDir: () => null })).toBe(1)
    expect(none.err[0]).toContain('reinstall devboard')
  })

  test('version prints the package version', async () => {
    for (const flag of ['version', '--version', '-v']) {
      const s = stub()
      expect(await cli([flag], s.deps)).toBe(0)
      expect(s.out).toEqual([pkg.version])
    }
  })

  test('status prints the configured project\'s Status', async () => {
    const projectItems = [{ title: 'other', status: { name: 'Done' } }, { title: 'test-project', status: { name: 'In Review' } }]
    const s = stub({ 'issue view': JSON.stringify({ projectItems }) })
    expect(await cli(['status', '252'], s.deps)).toBe(0)
    expect(s.out).toEqual(['In Review'])
  })

  test('status with an unknown value exits 1 without calling gh', async () => {
    const s = stub()
    expect(await cli(['status', '252', 'Done'], s.deps)).toBe(1)
    expect(s.err[0]).toContain('unknown status "Done"')
    expect(s.calls).toEqual([])
  })

  test('status sets the option on the project item', async () => {
    const s = stub({
      'repo view': 'owner\n',
      'project list': JSON.stringify({ projects: [{ title: 'test-project', number: 3, id: 'P' }] }),
      'project field-list': JSON.stringify({ fields: [{ id: 'F', name: 'Status', options: [{ id: 'O', name: 'In Progress' }] }] }),
      'issue view': 'https://github.com/o/r/issues/252\n',
      'project item-add': JSON.stringify({ id: 'I' }),
    })
    expect(await cli(['status', '252', 'In Progress'], s.deps)).toBe(0)
    expect(s.calls.at(-1)).toEqual(['project', 'item-edit', '--id', 'I', '--project-id', 'P', '--field-id', 'F', '--single-select-option-id', 'O'])
    expect(s.out).toEqual(['#252 → In Progress'])
  })

  test("status on a tracker that can't move says so and exits 1", async () => {
    const s = stub()
    const readOnly = readOnlyTracker()
    s.deps.tracker = () => readOnly
    expect(await cli(['status', '252', 'In Progress'], s.deps)).toBe(1)
    expect(s.err).toEqual(["the test tracker can't move issues"])
    expect(await cli(['status', '252'], s.deps)).toBe(0)
    expect(s.out).toEqual(['Open'])
  })

  test('status with no project board: an empty Status, and no move', async () => {
    const s = stub()
    s.deps.tracker = () => new GitHubIssueTracker({ kind: 'github' }, new GitHubClient(async () => ''))
    expect(await cli(['status', '252'], s.deps)).toBe(0)
    expect(await cli(['status', '252', 'In Progress'], s.deps)).toBe(1)
    expect(s.out).toEqual([''])
    expect(s.err).toEqual(["the github tracker can't move issues"])
  })

  test('track with nothing mapped prints nothing and exits 0', async () => {
    const s = stub()
    expect(await cli(['track', 'plan-ready', '252'], s.deps)).toBe(0)
    expect(await cli(['track', 'plan-ready', 'ENG-45'], s.deps)).toBe(0)
    expect([...s.out, ...s.err, ...s.calls]).toEqual([])
  })

  test('track tells the board the moment only with DEVBOARD_PORT, prints its line, and exits 0 whatever it says', async () => {
    const s = stub()
    const told: unknown[][] = []
    s.deps.notifyBoard = async (...args) => {
      told.push(args)
      return '#56 review started (autoReview once)'
    }
    expect(await cli(['track', 'work-ready', '56'], s.deps)).toBe(0)
    expect(told).toEqual([])
    s.deps.boardPort = () => '20100'
    expect(await cli(['track', 'work-ready', '56'], s.deps)).toBe(0)
    expect(told).toEqual([['20100', 'o/r', 'work-ready', '56']])
    expect(s.out).toEqual(['#56 review started (autoReview once)'])
    s.deps.notifyBoard = async () => null
    expect(await cli(['track', 'work-ready', '56'], s.deps)).toBe(0)
    expect(s.out).toHaveLength(1)
  })

  test("notifyBoard posts the moment as JSON and returns the board's line; no board or an error answer is null", async () => {
    const got: unknown[] = []
    const board = Bun.serve({
      port: 0,
      hostname: '127.0.0.1',
      fetch: async (req) => {
        got.push([new URL(req.url).pathname, req.headers.get('content-type'), await req.json()])
        return got.length === 1 ? Response.json({ ok: true, line: 'started' }) : Response.json({ error: 'no' }, { status: 500 })
      },
    })
    try {
      expect(await notifyBoard(String(board.port), 'o/r', 'work-ready', '56')).toBe('started')
      expect(got).toEqual([['/o/r/api/moment', 'application/json', { moment: 'work-ready', issue: '56' }]])
      expect(await notifyBoard(String(board.port), 'o/r', 'work-ready', '56')).toBeNull()
    } finally {
      board.stop(true)
    }
    // A port nothing listens on: refused at once.
    expect(await notifyBoard('1', 'o/r', 'work-ready', '56', 500)).toBeNull()
  })

  test('track with an unknown moment exits 1 listing the moments', async () => {
    const s = stub()
    expect(await cli(['track', 'done', '252'], s.deps)).toBe(1)
    expect(s.err[0]).toContain('unknown moment "done"; one of: filed, refined, plan-started')
    expect(s.calls).toEqual([])
  })

  test('track runs the mapped actions; a failure goes to err and still exits 0', async () => {
    const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, tracker: { 'work-ready': [{ move: { option: 'Gone' } }, { comment: 'Ready.' }, { assign: 'me' }] } })
    const s = stub({
      'repo view': 'owner\n',
      'project list': JSON.stringify({ projects: [{ title: 'test-project', number: 3, id: 'P' }] }),
      'project field-list': JSON.stringify({ fields: [{ id: 'F', name: 'Status', options: [{ id: 'O', name: 'In Review' }] }] }),
    }, null, c)
    expect(await cli(['track', 'work-ready', '252'], s.deps)).toBe(0)
    expect(s.err).toEqual(['#252 work-ready: Status → Gone failed: no "Gone" option on the test-project project\'s Status field'])
    expect(s.out).toEqual(['#252 work-ready: commented', '#252 work-ready: assigned dev'])
    expect(s.calls.slice(-2)).toEqual([['issue', 'comment', '252', '--body', 'Ready.'], ['issue', 'edit', '252', '--add-assignee', 'dev']])
  })

  test('track refined records the marker here, with no config or nothing mapped; other moments record nothing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'devboard-refined-'))
    try {
      const none = stub()
      none.deps.refinedDir = () => join(dir, 'a')
      none.deps.configured = () => false
      expect(await cli(['track', 'refined', '7'], none.deps)).toBe(0)
      expect(none.out).toEqual(['#7 refined: recorded on this machine', 'no board set up for this repo; nothing tracked (devboard init sets one up)'])
      expect(existsSync(join(dir, 'a', 'issue-7'))).toBe(true)
      const unmapped = stub({}, null, parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, tracker: { filed: [{ comment: 'Filed.' }] } }))
      unmapped.deps.refinedDir = () => join(dir, 'b')
      expect(await cli(['track', 'refined', '8'], unmapped.deps)).toBe(0)
      expect(unmapped.out).toEqual(['#8 refined: recorded on this machine'])
      expect(unmapped.calls).toEqual([])
      expect(existsSync(join(dir, 'b', 'issue-8'))).toBe(true)
      const other = stub()
      other.deps.refinedDir = () => join(dir, 'c')
      expect(await cli(['track', 'plan-ready', '9'], other.deps)).toBe(0)
      expect(existsSync(join(dir, 'c'))).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('track refined reports a failed write on err and still exits 0', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'devboard-refined-'))
    try {
      const s = stub()
      s.deps.refinedDir = () => join(dir, 'issue-file', 'x')
      await Bun.write(join(dir, 'issue-file'), 'not a folder')
      expect(await cli(['track', 'refined', '7'], s.deps)).toBe(0)
      expect(s.err[0]).toStartWith('#7 refined: recording on this machine failed: ')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('branch work and approach-marker print', async () => {
    const s = stub()
    await cli(['branch', 'work', '252', 'Extract', 'devboard'], s.deps)
    await cli(['approach-marker'], s.deps)
    expect(s.out).toEqual(['claude/252-extract-devboard', 'Choose an approach when work starts'])
  })

  test('branch work and branch prefix use the configured prefix', async () => {
    const s = stub({}, null, parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, branchPrefix: 'feature/' }))
    s.disk['/r/devboard.json'] = '{}'
    await cli(['branch', 'work', '24', 'A', 'ticket'], s.deps)
    await cli(['branch', 'prefix'], s.deps)
    expect(s.out).toEqual(['feature/24-a-ticket', 'feature/'])
  })

  test('branch prefix and branch work use the default off GitHub with no config; an invalid config still errors', async () => {
    const s = stub()
    s.deps.config = () => {
      throw new NoConfigError('no devboard.json')
    }
    expect(await cli(['branch', 'prefix'], s.deps)).toBe(0)
    expect(await cli(['branch', 'work', '5', 'Fix it'], s.deps)).toBe(0)
    expect(s.out).toEqual(['claude/', 'claude/5-fix-it'])
    const bad = stub()
    bad.deps.config = () => {
      throw new ConfigError('devboard.json: sessionPrefix must be letters, digits, and _')
    }
    expect(await cli(['branch', 'prefix'], bad.deps)).toBe(1)
    expect(bad.err).toEqual(['devboard.json: sessionPrefix must be letters, digits, and _'])
  })

  test('with no config: track prints one line and exits 0, running nothing', async () => {
    const s = stub()
    s.deps.configured = () => false
    s.deps.config = () => {
      throw new Error('not read')
    }
    expect(await cli(['track', 'work-started', '7'], s.deps)).toBe(0)
    expect(s.out).toEqual(['no board set up for this repo; nothing tracked (devboard init sets one up)'])
    expect(s.err).toEqual([])
    expect(s.calls).toEqual([])
  })

  test('the board commands need a config: setupConfig\'s error, exit 1', async () => {
    for (const args of [['serving'], ['link', '7']]) {
      const s = stub()
      s.deps.setupConfig = () => {
        throw new NoConfigError('no devboard.json in /r; run devboard init')
      }
      expect(await cli(args, s.deps)).toBe(1)
      expect(s.err).toEqual(['no devboard.json in /r; run devboard init'])
    }
  })

  test('stop needs no config: the server is every repo\'s; a config only names a pre-0.51 board\'s session', async () => {
    const s = stub()
    const got: unknown[] = []
    s.deps.stop = async (c) => (got.push(c?.sessionPrefix ?? null), { line: 'Stopped devboard on port 1', code: 0 })
    s.deps.config = () => {
      throw new NoConfigError('no devboard.json')
    }
    expect(await cli(['stop'], s.deps)).toBe(0)
    expect(got).toEqual([null])
  })

  test('config with no file names the defaults', async () => {
    const s = stub()
    s.deps.configFile = () => null
    expect(await cli(['config'], s.deps)).toBe(0)
    expect(s.out[0]).toBe('Config: GitHub defaults, no devboard.json')
  })

  test('plan dir and plan path print the plan folder and an issue file in it', async () => {
    const s = stub()
    expect(await cli(['plan', 'dir'], s.deps)).toBe(0)
    expect(await cli(['plan', 'path', '5'], s.deps)).toBe(0)
    expect(await cli(['plan', 'path', 'ENG-45'], s.deps)).toBe(0)
    expect(s.out).toEqual(['/data/devboard/plans/o/r', '/data/devboard/plans/o/r/issue-5.md', '/data/devboard/plans/o/r/issue-ENG-45.md'])
  })

  test('Backlog is a status that can be set', async () => {
    const s = stub()
    expect(await cli(['status', '252', 'Backlog'], s.deps)).not.toBe(2)
    expect(s.err.join()).not.toContain('unknown status')
  })

  test('config prints dotted keys as JSON, strings raw with --raw', async () => {
    const s = stub()
    expect(await cli(['config', 'stations.servers.up'], s.deps)).toBe(0)
    expect(await cli(['config', '--raw', 'stations.servers.up'], s.deps)).toBe(0)
    expect(await cli(['config', '--raw', 'stations.servers.appPort'], s.deps)).toBe(0)
    expect(s.out).toEqual(['"bin/up --app"', 'bin/up --app', '3000'])
  })

  test('config with a missing key exits 1 with no output', async () => {
    const s = stub()
    expect(await cli(['config', '--raw', 'stations.testDb.lockDir'], s.deps)).toBe(1)
    expect(await cli(['config', 'nope'], s.deps)).toBe(1)
    expect(await cli(['config', 'stations.testDb'], s.deps)).toBe(1)
    expect([...s.out, ...s.err]).toEqual([])
  })

  test('config with no key prints the file, then the whole config', async () => {
    const s = stub({}, null, parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } }))
    expect(await cli(['config'], s.deps)).toBe(0)
    expect(s.out[0]).toBe('Config from /r/devboard.json')
    expect(JSON.parse(s.out.slice(1).join('\n'))).toEqual({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, sessionPrefix: 'dev', branchPrefix: 'claude/', runnerArgs: {}, stations: { testDb: null, servers: null }, tracker: {}, workflow: parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } }).workflow })
  })

  test('config workflow prints the defaults when the file has no workflow', async () => {
    const s = stub({}, null, parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } }))
    expect(await cli(['config', 'workflow'], s.deps)).toBe(0)
    expect(JSON.parse(s.out[0])).toMatchObject({ verify: '', commitFormat: DEFAULT_COMMIT_FORMAT })
  })

  test('serving prints the lock\'s checkout and the app URLs', async () => {
    const s = stub({}, null, undefined, 'http://mac.tail.ts.net')
    expect(await cli(['serving'], s.deps)).toBe(0)
    expect(s.out).toEqual(['worktree=/x branch=claude/7-z issue=7 app=http://localhost:3000 remote=http://mac.tail.ts.net:3000'])
  })

  test('serving with remoteUrl prints it with the app port', async () => {
    const s = stub({}, null, undefined, 'https://box.example.ts.net')
    expect(await cli(['serving'], s.deps)).toBe(0)
    expect(s.out).toEqual(['worktree=/x branch=claude/7-z issue=7 app=http://localhost:3000 remote=https://box.example.ts.net:3000'])
  })

  test('serving without remoteUrl or Tailscale leaves out remote', async () => {
    const s = stub()
    expect(await cli(['serving'], s.deps)).toBe(0)
    expect(s.out).toEqual(['worktree=/x branch=claude/7-z issue=7 app=http://localhost:3000'])
  })

  test('serving prints nothing when no lock is held', async () => {
    const s = stub({}, null, parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, stations: { servers: { ...servers, lockDir: '/nonexistent' } } }))
    expect(await cli(['serving'], s.deps)).toBe(0)
    expect(s.out).toEqual([])
  })

  test('serving exits 1 without a servers station', async () => {
    const s = stub({}, null, parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } }))
    expect(await cli(['serving'], s.deps)).toBe(1)
    expect(s.out).toEqual([])
  })
})

describe('init', () => {
  const USER = '/h/.devboard/repos/o/r/devboard.json'

  test('writes the per-user file with every key at its default, and prints its path with a hint', async () => {
    const s = stub()
    expect(await cli(['init', '--project', 'Board'], s.deps)).toBe(0)
    expect(s.out).toEqual([`Wrote ${USER}`, 'Change it with devboard config set; check it with devboard doctor'])
    expect(JSON.parse(s.disk[USER])).toEqual(defaultConfig('Board'))
    expect(JSON.parse(s.disk[USER])).toMatchObject({ issues: { kind: 'github', project: 'Board' }, code: { kind: 'github' } })
    expect(s.disk[USER].endsWith('}\n')).toBe(true)
  })

  test('--committed writes the file in the repo', async () => {
    const s = stub()
    expect(await cli(['init', '--committed', '--project', 'Board'], s.deps)).toBe(0)
    expect(Object.keys(s.disk)).toEqual(['/r/devboard.json'])
  })

  test('refuses an existing file, and a per-user file while a committed one exists', async () => {
    const s = stub()
    s.disk[USER] = '{}'
    expect(await cli(['init', '--project', 'Board'], s.deps)).toBe(1)
    expect(s.disk[USER]).toBe('{}')
    const t = stub()
    t.disk['/r/devboard.json'] = '{}'
    expect(await cli(['init', '--project', 'Board'], t.deps)).toBe(1)
    expect(t.err[0]).toContain('is committed and wins')
    expect(USER in t.disk).toBe(false)
  })
})

describe('config set', () => {
  const USER = '/h/.devboard/repos/o/r/devboard.json'
  function withFile(raw: unknown = { issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } }) {
    const s = stub()
    s.disk[USER] = JSON.stringify(raw)
    return s
  }

  test('numbers, strings, and arrays, in the file the config comes from', async () => {
    const s = withFile()
    expect(await cli(['config', 'set', 'workflow.verify', 'bun test'], s.deps)).toBe(0)
    expect(await cli(['config', 'set', 'runnerArgs.claude', '["--model","m"]'], s.deps)).toBe(0)
    expect(await cli(['config', 'set', 'stations.servers', 'null'], s.deps)).toBe(0)
    expect(s.disk[USER]).toBe(JSON.stringify({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, workflow: { verify: 'bun test' }, runnerArgs: { claude: ['--model', 'm'] }, stations: { servers: null } }, null, 2) + '\n')
  })

  test('issues.project is set in place', async () => {
    const s = withFile()
    expect(await cli(['config', 'set', 'issues.project', 'Board'], s.deps)).toBe(0)
    expect(JSON.parse(s.disk[USER]).issues).toEqual({ kind: 'github', project: 'Board' })
  })

  test('creates a station that was null', async () => {
    const s = withFile({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, stations: { servers: null } })
    expect(await cli(['config', 'set', 'stations.servers', '{"lockDir":"/l","down":"d"}'], s.deps)).toBe(0)
    expect(await cli(['config', 'set', 'stations.servers.up', 'bin/up'], s.deps)).toBe(0)
    expect(JSON.parse(s.disk[USER]).stations.servers).toEqual({ lockDir: '/l', down: 'd', up: 'bin/up' })
  })

  test('an unknown key or an invalid value exits 1 and leaves the file unchanged', async () => {
    const s = withFile()
    expect(await cli(['config', 'set', 'prot', '1'], s.deps)).toBe(1)
    expect(s.err[0]).toContain('unknown key prot')
    expect(await cli(['config', 'set', 'sessionPrefix', 'a-b'], s.deps)).toBe(1)
    expect(s.err[1]).toBe(`${USER}: sessionPrefix must be letters, digits, and _`)
    expect(s.disk[USER]).toBe('{"issues":{"kind":"github","project":"p"},"code":{"kind":"github"}}')
  })

  test('port points at the settings file and leaves the config alone', async () => {
    const s = withFile()
    expect(await cli(['config', 'set', 'port', '4302'], s.deps)).toBe(1)
    expect(s.err).toEqual(['port is no longer read from devboard.json: to keep port 4302, set "port": 4302 in ~/.devboard/settings.json (docs/configuration.md#settings)'])
    expect(s.disk[USER]).toBe('{"issues":{"kind":"github","project":"p"},"code":{"kind":"github"}}')
  })

  test('with no config, points at init', async () => {
    const s = stub()
    expect(await cli(['config', 'set', 'sessionPrefix', 'x'], s.deps)).toBe(1)
    expect(s.err[0]).toContain('run devboard init')
  })
})

function readOnlyTracker(): IssueTracker {
  return {
    kind: 'test',
    actions: new Set(),
    listIssues: async () => [],
    view: async () => { throw new Error('not in this test') },
    whoami: async () => 'bot',
    state: async () => 'Open',
  }
}

describe('devboard issue, me, and auth', () => {
  test('view prints the issue as tracker-neutral JSON', async () => {
    const raw = { number: 40, title: 'T', body: 'B', url: 'u', state: 'OPEN', labels: [{ name: 'bug' }], assignees: [{ login: 'dev' }], comments: [{ author: { login: 'bot' }, body: 'hi', createdAt: 'c' }] }
    const s = stub({ 'issue view': JSON.stringify(raw) })
    expect(await cli(['issue', 'view', '40'], s.deps)).toBe(0)
    expect(JSON.parse(s.out[0])).toEqual({ id: '40', title: 'T', body: 'B', url: 'u', state: 'open', labels: ['bug'], assignees: ['dev'], comments: [{ author: 'bot', body: 'hi', createdAt: 'c' }], refined: false })
  })

  test('view carries refined: true once track refined recorded it here', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'devboard-refined-'))
    try {
      const raw = { number: 40, title: 'T', body: 'B', url: 'u', state: 'OPEN', labels: [], assignees: [], comments: [] }
      const s = stub({ 'issue view': JSON.stringify(raw) })
      s.deps.refinedDir = () => dir
      expect(await cli(['track', 'refined', '40'], s.deps)).toBe(0)
      s.out.length = 0
      expect(await cli(['issue', 'view', '40'], s.deps)).toBe(0)
      expect(JSON.parse(s.out[0]).refined).toBe(true)
      s.out.length = 0
      expect(await cli(['issue', 'view', '41'], s.deps)).toBe(0)
      expect(JSON.parse(s.out[0]).refined).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('create reads the body from stdin and prints id= url=', async () => {
    const s = stub({ 'issue create': 'https://github.com/o/r/issues/41\n' }, 'the body')
    expect(await cli(['issue', 'create', '--title', 'New', '--label', 'bug', '--body-file', '-'], s.deps)).toBe(0)
    expect(s.calls).toEqual([['issue', 'create', '--title', 'New', '--body', 'the body', '--label', 'bug']])
    expect(s.out).toEqual(['id=41 url=https://github.com/o/r/issues/41'])
  })

  test('edit, comment, assign me, and close', async () => {
    const s = stub()
    s.disk['/tmp/b.md'] = 'text'
    expect(await cli(['issue', 'edit', '7', '--body-file', '/tmp/b.md'], s.deps)).toBe(0)
    expect(await cli(['issue', 'comment', '7', '--body-file', '/tmp/b.md'], s.deps)).toBe(0)
    expect(await cli(['issue', 'assign', '7', 'me'], s.deps)).toBe(0)
    expect(await cli(['issue', 'close', '7', '--reason', 'not-planned'], s.deps)).toBe(0)
    expect(s.calls).toEqual([
      ['issue', 'edit', '7', '--body', 'text'],
      ['issue', 'comment', '7', '--body', 'text'],
      ['issue', 'edit', '7', '--add-assignee', 'dev'],
      ['issue', 'close', '7', '--reason', 'not planned'],
    ])
    expect(s.out).toEqual(['#7 body updated', '#7 commented', '#7 assigned dev', '#7 closed (not-planned)'])
  })

  test('labels prints one per line', async () => {
    const s = stub({ 'label list': JSON.stringify([{ name: 'bug' }, { name: 'scout' }]) })
    expect(await cli(['issue', 'labels'], s.deps)).toBe(0)
    expect(s.out).toEqual(['bug', 'scout'])
  })

  test('states prints the board fields as JSON', async () => {
    const s = stub({
      'repo view': 'o\n',
      'project list': JSON.stringify({ projects: [{ title: 'test-project', number: 3, id: 'P' }] }),
      'project field-list': JSON.stringify({ fields: [{ id: 'F', name: 'Status', options: [{ id: 'A', name: 'Todo' }] }] }),
    })
    expect(await cli(['issue', 'states'], s.deps)).toBe(0)
    expect(JSON.parse(s.out.join('\n'))).toEqual({ Status: ['Todo'] })
  })

  test("states exits 3 when the tracker can't list them", async () => {
    const s = stub({}, 'b')
    s.deps.tracker = readOnlyTracker
    expect(await cli(['issue', 'states'], s.deps)).toBe(3)
    expect(s.err).toEqual(["the test tracker can't list its states"])
  })

  test("an action the tracker can't do exits 3 and says so", async () => {
    const s = stub({}, 'b')
    s.deps.tracker = readOnlyTracker
    for (const args of [['issue', 'create', '--title', 't', '--body-file', '-'], ['issue', 'close', '7', '--reason', 'completed'], ['issue', 'labels'], ['issue', 'assign', '7', 'x']]) {
      expect(await cli(args, s.deps)).toBe(3)
    }
    expect(s.err).toEqual(["the test tracker can't create", "the test tracker can't close", "the test tracker can't labels", "the test tracker can't assign"])
  })

  test('bad usage exits 2', async () => {
    for (const args of [['issue'], ['issue', 'view'], ['issue', 'view', '1', '2'], ['issue', 'create', '--body-file', '-'], ['issue', 'close', '7'], ['issue', 'close', '7', '--reason', 'wontfix'], ['issue', 'edit', '7'], ['issue', 'edit', '7', '--body-file', '-'], ['issue', 'labels', 'x'], ['issue', 'states', 'x'], ['issue', 'view', '7', '--nope'], ['me', 'x'], ['auth', 'x']]) {
      const s = stub()
      expect(await cli(args, s.deps)).toBe(2)
      expect(s.calls).toEqual([])
    }
  })

  test('me prints the dev login', async () => {
    const s = stub()
    expect(await cli(['me'], s.deps)).toBe(0)
    expect(s.out).toEqual(['dev'])
  })

  test('auth prints both accounts, or exits 1 when one is unauthenticated', async () => {
    const s = stub({ 'api user': 'bot\n' })
    expect(await cli(['auth'], s.deps)).toBe(0)
    expect(s.out[0]).toBe('issues=github as bot code=github as bot')
    const bad = stub()
    bad.deps.tracker = () => ({ ...readOnlyTracker(), whoami: async () => { throw new HostError('unauthenticated', 'HTTP 401') } })
    expect(await cli(['auth'], bad.deps)).toBe(1)
    expect(bad.err[0]).toContain('not authenticated')
  })
})

const repo = JSON.stringify({ owner: { login: 'o' }, name: 'r' })
const pulls = JSON.stringify([
  { number: 3, url: 'u3', state: 'MERGED', isDraft: false, headRefName: 'claude/7-old', createdAt: '2026-01-01' },
  { number: 9, url: 'u9', state: 'OPEN', isDraft: true, headRefName: 'claude/7-new', createdAt: '2026-02-01' },
  { number: 5, url: 'u5', state: 'OPEN', isDraft: false, headRefName: 'claude/77-x', createdAt: '2026-03-01' },
])

describe('devboard pr', () => {
  test('find prints the newest work PR by branch, or nothing', async () => {
    const s = stub({ 'pr list': pulls })
    expect(await cli(['pr', 'find', '7'], s.deps)).toBe(0)
    expect(JSON.parse(s.out[0])).toEqual({ number: '9', url: 'u9', state: 'open', draft: true, branch: 'claude/7-new' })
    expect(await cli(['pr', 'find', '8', '--open'], s.deps)).toBe(0)
    expect(s.out).toHaveLength(1)
    expect(s.calls.at(-1)).toContain('open')
  })

  test('find on the defaults, with no config file, uses the default prefix', async () => {
    const s = stub({ 'pr list': pulls })
    s.deps.configured = () => false
    s.deps.config = () => ({ ...s.deps.setupConfig(), issues: { kind: 'github' } })
    expect(await cli(['pr', 'find', '7'], s.deps)).toBe(0)
    expect(JSON.parse(s.out[0]).branch).toBe('claude/7-new')
  })

  test('create, ready, edit, comment, and reply', async () => {
    const s = stub({ 'pr create': 'https://github.com/o/r/pull/12\n', 'repo view': repo }, 'B')
    expect(await cli(['pr', 'create', '--draft', '--head', 'claude/7-x', '--title', 'T (#7)', '--body-file', '-'], s.deps)).toBe(0)
    expect(await cli(['pr', 'ready', '12'], s.deps)).toBe(0)
    expect(await cli(['pr', 'ready', '12', '--undo'], s.deps)).toBe(0)
    expect(await cli(['pr', 'edit', '12', '--body-file', '-'], s.deps)).toBe(0)
    expect(await cli(['pr', 'comment', '12', '--body-file', '-'], s.deps)).toBe(0)
    expect(await cli(['pr', 'reply', '12', '55', '--body-file', '-'], s.deps)).toBe(0)
    expect(s.calls.filter((c) => c[0] !== 'repo')).toEqual([
      ['pr', 'create', '--draft', '--base', 'main', '--head', 'claude/7-x', '--title', 'T (#7)', '--body', 'B'],
      ['pr', 'ready', '12'],
      ['pr', 'ready', '12', '--undo'],
      ['pr', 'edit', '12', '--body', 'B'],
      ['pr', 'comment', '12', '--body', 'B'],
      ['api', 'repos/o/r/pulls/12/comments/55/replies', '-f', 'body=B'],
    ])
    expect(s.out).toEqual(['id=12 url=https://github.com/o/r/pull/12', '12 ready for review', '12 back to draft', '12 body updated', '12 commented', '12 replied to 55'])
  })

  test('review posts a comment review with the inline comments from the file', async () => {
    const s = stub({ 'repo view': repo }, 'Verdict: needs changes')
    s.disk['/c.json'] = JSON.stringify([{ path: 'a.ts', line: 4, body: 'x' }, { path: 'b.ts', line: 9, startLine: 7, side: 'RIGHT', body: 'y' }])
    expect(await cli(['pr', 'review', '12', '--body-file', '-', '--comments-file', '/c.json'], s.deps)).toBe(0)
    expect(s.calls.at(-1)?.slice(0, 4)).toEqual(['api', 'repos/o/r/pulls/12/reviews', '-X', 'POST'])
    expect(s.out).toEqual(['12 reviewed (2 inline comments)'])
    const t = stub({ 'repo view': repo }, 'Verdict: ready to merge')
    expect(await cli(['pr', 'review', '12', '--body-file', '-'], t.deps)).toBe(0)
    expect(t.out).toEqual(['12 reviewed (0 inline comments)'])
  })

  test('a bad comments file exits 1 naming the comment, and posts nothing', async () => {
    for (const [text, message] of [
      ['{}', '--comments-file must be a JSON array of { path, line, body } comments'],
      ['nope', '--comments-file must be a JSON array of { path, line, body } comments'],
      [JSON.stringify([{ path: 'a', line: 1, body: 'x' }, { path: 'a', line: 0, body: 'x' }]), '--comments-file: comment 1 needs a line (a positive integer)'],
      [JSON.stringify([{ path: 'a', line: 1, body: ' ' }]), '--comments-file: comment 0 needs a body'],
      [JSON.stringify([{ path: 'a', line: 3, startLine: 3, body: 'x' }]), '--comments-file: comment 0 startLine must be a positive integer below line'],
      [JSON.stringify([{ path: 'a', line: 3, body: 'x', side: 'UP' }]), '--comments-file: comment 0 side must be LEFT or RIGHT'],
      [JSON.stringify([{ path: 'a', line: 3, body: 'x', event: 'APPROVE' }]), '--comments-file: comment 0 has an unknown key event'],
    ]) {
      const s = stub({ 'repo view': repo }, 'B')
      s.disk['/c.json'] = text
      expect(await cli(['pr', 'review', '12', '--body-file', '-', '--comments-file', '/c.json'], s.deps)).toBe(1)
      expect(s.err).toEqual([message])
      expect(s.calls).toEqual([])
    }
  })

  test('feedback prints comments, reviews, and inline comments', async () => {
    const view = { comments: [{ author: { login: 'a' }, body: 'c', createdAt: 't1' }], reviews: [{ author: { login: 'b' }, state: 'CHANGES_REQUESTED', body: 'r', submittedAt: 't2' }] }
    const inline = [{ id: 55, user: { login: 'b' }, path: 'x.ts', line: 3, body: 'fix', created_at: 't3' }, { id: 56, user: { login: 'a' }, path: 'x.ts', line: 3, body: 'ok', created_at: 't4', in_reply_to_id: 55 }]
    const s = stub({ 'pr view': JSON.stringify(view), 'repo view': repo, 'api --paginate': inline.map((c) => JSON.stringify(c)).join('\n') })
    expect(await cli(['pr', 'feedback', '12'], s.deps)).toBe(0)
    expect(JSON.parse(s.out[0])).toEqual({
      comments: [{ author: 'a', body: 'c', createdAt: 't1' }],
      reviews: [{ author: 'b', state: 'CHANGES_REQUESTED', body: 'r', submittedAt: 't2' }],
      inline: [
        { id: '55', author: 'b', path: 'x.ts', line: 3, body: 'fix', createdAt: 't3' },
        { id: '56', author: 'a', path: 'x.ts', line: 3, body: 'ok', createdAt: 't4', inReplyTo: '55' },
      ],
    })
  })

  test("an action the code host can't do exits 3 and says so", async () => {
    const s = stub({}, 'b')
    const readOnly: CodeHost = { ...new GitHubCodeHost(new GitHubClient(async () => '')), kind: 'test', actions: new Set() } as unknown as CodeHost
    s.deps.code = () => readOnly
    for (const args of [['pr', 'create', '--head', 'h', '--title', 't', '--body-file', '-'], ['pr', 'ready', '1'], ['pr', 'comment', '1', '--body-file', '-'], ['pr', 'reply', '1', '2', '--body-file', '-'], ['pr', 'review', '1', '--body-file', '-']]) {
      expect(await cli(args, s.deps)).toBe(3)
    }
    expect(s.err).toEqual(["the test code host can't create", "the test code host can't ready", "the test code host can't comment", "the test code host can't reply", "the test code host can't review"])
  })

  test('bad usage exits 2', async () => {
    for (const args of [['pr'], ['pr', 'find'], ['pr', 'find', '0'], ['pr', 'create', '--title', 't', '--body-file', '-'], ['pr', 'ready'], ['pr', 'reply', '1', '--body-file', '-'], ['pr', 'feedback'], ['pr', 'ready', '1', '--draft', '--nope'], ['pr', 'review', '--body-file', '-'], ['pr', 'review', '1', '--comments-file'], ['pr', 'review', '1', '--comments-file', '/bad.json']]) {
      const s = stub()
      expect(await cli(args, s.deps)).toBe(2)
      expect(s.calls).toEqual([])
    }
  })
})

describe('cloneScript', () => {
  const files = (manifest: string | null, script = true) => {
    const all: Record<string, string> = {}
    if (manifest !== null) all['/r/devboard/package.json'] = manifest
    if (script) all['/r/scripts/install-local.sh'] = ''
    return [(p: string) => p in all, (p: string) => all[p]] as const
  }

  test('finds the script in a devboard clone', () => {
    expect(cloneScript('/r', ...files('{"name":"@ragtag-dev/devboard"}'))).toBe('/r/scripts/install-local.sh')
  })

  test('is null for another repo', () => {
    expect(cloneScript('/r', ...files('{"name":"other"}'))).toBeNull()
    expect(cloneScript('/r', ...files(null))).toBeNull()
    expect(cloneScript('/r', ...files('{"name":"@ragtag-dev/devboard"}', false))).toBeNull()
    expect(cloneScript('/r', ...files('not json'))).toBeNull()
  })
})
