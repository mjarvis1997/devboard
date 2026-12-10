import { describe, expect, test } from 'bun:test'
import { cli, configValue, linkLine, serverCommand, USAGE, type Deps } from './cli'
import { parseConfig, type Config } from './config'
import pkg from '../package.json'

const FIXTURES = new URL('../test/fixtures/locks', import.meta.url).pathname
const servers = { lockDir: FIXTURES, up: 'bin/up --app', down: 'bin/down', appPort: 3000 }

describe('serverCommand', () => {
  const server = expect.stringMatching(/src\/server\.ts$/)
  test('op secrets run the server under op run, and caffeinate when present', () => {
    const p = { name: 'work', envFile: '/h/work.env', secrets: 'op' as const, claudeArgs: [] }
    expect(serverCommand(p, () => true)).toEqual(['caffeinate', '-is', 'op', 'run', '--env-file=/h/work.env', '--no-masking', '--', 'bun', 'run', server])
  })
  test('no secrets manager: Bun loads the env file, if any', () => {
    expect(serverCommand({ name: 'me', envFile: '/h/.env', secrets: 'none', claudeArgs: [] }, () => false)).toEqual(['bun', '--env-file=/h/.env', 'run', server])
    expect(serverCommand({ name: 'me', envFile: null, secrets: 'none', claudeArgs: [] }, () => false)).toEqual(['bun', 'run', server])
  })
})

describe('configValue', () => {
  test('dotted keys; unknown is undefined', () => {
    const c = parseConfig({ project: 'p', claudeArgs: ['--model', 'm'], stations: { servers: { lockDir: '/l', up: 'u', down: 'd' } } })
    expect(configValue(c, 'claudeArgs')).toEqual(['--model', 'm'])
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
  c: Config = parseConfig({ project: 'p', stations: { servers } }),
  host: string | null = null,
) {
  const calls: string[][] = []
  const out: string[] = []
  const err: string[] = []
  const deps: Deps = {
    gh: async (args) => {
      calls.push(args)
      return replies[args.slice(0, 2).join(' ')] ?? ''
    },
    config: () => c,
    tailnet: async () => host,
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    stdin: async () => stdin,
    doctor: () => { throw new Error('not in this test') },
    stop: async () => { throw new Error('not in this test') },
    pluginDir: () => '/pkg/plugin',
    plansDir: () => '/data/devboard/plans/o/r',
  }
  return { deps, calls, out, err }
}

describe('linkLine', () => {
  test('the board URLs with the issue in the hash; tailnet only with a host', () => {
    expect(linkLine(7, 4300, 'mac.tail.ts.net')).toBe('local=http://localhost:4300/#7 tailnet=http://mac.tail.ts.net:4300/#7')
    expect(linkLine(7, 4301, null)).toBe('local=http://localhost:4301/#7')
  })
})

describe('cli helpers', () => {
  test('argument errors exit 2 with the usage', async () => {
    for (const args of [[], ['nope'], ['status'], ['status', 'x'], ['step', '1', '2', '3'], ['step', '1', '4', '3', 't'], ['branch', 'work', '5'], ['branch', 'plan', '0'], ['approach-marker', 'x'], ['plan'], ['plan', 'dir', 'x'], ['plan', 'path'], ['plan', 'path', '0'], ['config'], ['config', '--raw'], ['config', 'a', 'b'], ['serving', 'x'], ['stop', 'x'], ['link'], ['link', '0'], ['link', '1', '2'], ['--version', 'x'], ['plugin-dir', 'x']]) {
      const s = stub()
      expect(await cli(args, s.deps)).toBe(2)
      expect(s.err).toEqual([USAGE])
      expect(s.calls).toEqual([])
    }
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

  test('step comments the formatted text, with a piped body', async () => {
    const s = stub({}, 'Changed x.\n')
    expect(await cli(['step', '256', '2', '5', 'Read', 'every', 'value'], s.deps)).toBe(0)
    expect(s.calls).toEqual([['pr', 'comment', '256', '--body', 'Step 2/5 done: Read every value\n\nChanged x.']])
  })

  test('branch and approach-marker print', async () => {
    const s = stub()
    await cli(['branch', 'plan', '252'], s.deps)
    await cli(['branch', 'work', '252', 'Extract', 'devboard'], s.deps)
    await cli(['approach-marker'], s.deps)
    expect(s.out).toEqual(['claude/plan-252', 'claude/252-extract-devboard', 'Choose an approach when work starts'])
  })

  test('plan dir and plan path print the plan folder and an issue file in it', async () => {
    const s = stub()
    expect(await cli(['plan', 'dir'], s.deps)).toBe(0)
    expect(await cli(['plan', 'path', '5'], s.deps)).toBe(0)
    expect(s.out).toEqual(['/data/devboard/plans/o/r', '/data/devboard/plans/o/r/issue-5.md'])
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
    expect([...s.out, ...s.err]).toEqual([])
  })

  test('board-options prints the plan for the piped options, without gh', async () => {
    const s = stub({}, '[{"id":"b","name":"Ready","color":"BLUE","description":""}]')
    expect(await cli(['board-options'], s.deps)).toBe(0)
    const plan = JSON.parse(s.out.join('\n'))
    expect(plan.changes).toBe(true)
    expect(plan.options.map((o: { id?: string; name: string }) => [o.id ?? null, o.name])).toEqual([['b', 'To Do'], [null, 'Backlog'], [null, 'In Progress'], [null, 'In Review']])
    expect(s.calls).toEqual([])
  })

  test('board-options with no stdin, bad JSON, or arguments exits 2 with the usage', async () => {
    for (const [stdin, args] of [[null, []], ['nope', []], ['[]', ['x']]] as const) {
      const s = stub({}, stdin)
      expect(await cli(['board-options', ...args], s.deps)).toBe(2)
      expect(s.err).toEqual([USAGE])
    }
  })

  test('serving prints the lock\'s checkout and the app URLs', async () => {
    const s = stub({}, null, undefined, 'mac.tail.ts.net')
    expect(await cli(['serving'], s.deps)).toBe(0)
    expect(s.out).toEqual(['worktree=/x branch=claude/7-z issue=7 app=http://localhost:3000 tailnet=http://mac.tail.ts.net:3000'])
  })

  test('serving without Tailscale leaves out tailnet', async () => {
    const s = stub()
    expect(await cli(['serving'], s.deps)).toBe(0)
    expect(s.out).toEqual(['worktree=/x branch=claude/7-z issue=7 app=http://localhost:3000'])
  })

  test('serving prints nothing when no lock is held', async () => {
    const s = stub({}, null, parseConfig({ project: 'p', stations: { servers: { ...servers, lockDir: '/nonexistent' } } }))
    expect(await cli(['serving'], s.deps)).toBe(0)
    expect(s.out).toEqual([])
  })

  test('serving exits 1 without a servers station', async () => {
    const s = stub({}, null, parseConfig({ project: 'p' }))
    expect(await cli(['serving'], s.deps)).toBe(1)
    expect(s.out).toEqual([])
  })
})
