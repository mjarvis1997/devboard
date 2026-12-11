import { describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ConfigError, dashboardPort, expand, loadConfig, parseConfig } from './config'

const env = { TMPDIR: '/var/tmp/' }

describe('parseConfig', () => {
  test('defaults: only project is required, no stations', () => {
    expect(parseConfig({ project: 'p' }, env)).toEqual({
      project: 'p',
      sessionPrefix: 'dev',
      claudeArgs: [],
      port: 4300,
      stations: { testDb: null, servers: null },
      tracker: {},
    })
  })

  test("a full config, with lock dirs expanded and station defaults filled", () => {
    const c = parseConfig(
      {
        project: 'my-app',
        sessionPrefix: 'af',
        claudeArgs: ['--model', 'm'],
        stations: {
          testDb: { lockDir: '${TMPDIR}/my-app-dev-stack' },
          servers: { lockDir: '${TMPDIR}/my-app-dev-stack', up: 'up.sh', down: 'down.sh' },
        },
      },
      env,
    )
    expect(c.stations.testDb).toEqual({ lockDir: '/var/tmp/my-app-dev-stack' })
    expect(c.stations.servers).toEqual({ lockDir: '/var/tmp/my-app-dev-stack', up: 'up.sh', down: 'down.sh', appPort: 3000, serveWorktreePrefix: '.claude/worktrees/serve-' })
    expect(Object.isFrozen(c)).toBe(true)
  })

  test('errors name the bad key', () => {
    const bad: [unknown, string][] = [
      [[], 'must be a JSON object'],
      [{}, 'project must be'],
      [{ project: 'p', sesionPrefix: 'x' }, 'unknown key sesionPrefix'],
      [{ project: 'p', sessionPrefix: 'a-b' }, 'sessionPrefix must be'],
      [{ project: 'p', claudeArgs: '--model m' }, 'claudeArgs must be'],
      [{ project: 'p', port: '4301' }, 'port must be a port number'],
      [{ project: 'p', port: 70000 }, 'port must be a port number'],
      [{ project: 'p', stations: { db: {} } }, 'unknown key stations.db'],
      [{ project: 'p', stations: { testDb: {} } }, 'stations.testDb.lockDir must be'],
      [{ project: 'p', stations: { servers: { lockDir: '/x' } } }, 'stations.servers.down must be'],
      [{ project: 'p', stations: { servers: { lockDir: '/x', down: 'd', appPort: '3000' } } }, 'stations.servers.appPort must be'],
    ]
    for (const [raw, message] of bad) expect(() => parseConfig(raw, env)).toThrow(message)
  })
})

describe('parseConfig, tracker', () => {
  test('the tracker key is parsed into moment → actions', () => {
    const c = parseConfig({ project: 'p', tracker: { filed: [{ move: { field: 'Status', option: 'Backlog' } }] } }, env)
    expect(c.tracker).toEqual({ filed: [{ move: { field: 'Status', option: 'Backlog' } }] })
    expect(() => parseConfig({ project: 'p', tracker: { done: [] } }, env)).toThrow('tracker has unknown moment done')
  })
})

describe('parseConfig, keys that moved to the profile', () => {
  test('envFile, secrets, and bot are errors that name the keys and the fix', () => {
    expect(() => parseConfig({ project: 'p', envFile: '.env.claude', secrets: 'op', bot: 'b' }, env)).toThrow(
      'devboard.json: envFile, secrets, bot are no longer read: remove them, and move the env file to a profile (docs/devboard.md#profiles)',
    )
    expect(() => parseConfig({ project: 'p', bot: 'b' }, env)).toThrow('devboard.json: bot is no longer read: remove it')
  })
})

describe('expand', () => {
  test('TMPDIR falls back to /tmp; other unset variables are errors', () => {
    expect(expand('${TMPDIR}/x', {}, 'k')).toBe('/tmp/x')
    expect(expand('${HOME}/x', { HOME: '/h' }, 'k')).toBe('/h/x')
    expect(() => expand('${NOPE}/x', {}, 'k')).toThrow(ConfigError)
  })
})

describe('loadConfig', () => {
  test('reads devboard.json from the root; missing or invalid is an error', () => {
    const dir = mkdtempSync(join(tmpdir(), 'devboard-config-'))
    expect(() => loadConfig(dir)).toThrow('no devboard.json')
    writeFileSync(join(dir, 'devboard.json'), '{ "project": ')
    expect(() => loadConfig(dir)).toThrow('not valid JSON')
    writeFileSync(join(dir, 'devboard.json'), '{ "project": "p" }')
    expect(loadConfig(dir).project).toBe('p')
  })
})

describe('dashboardPort', () => {
  test('DEVBOARD_PORT wins over the config port', () => {
    const c = parseConfig({ project: 'p', port: 4301 }, env)
    expect(dashboardPort(c, {})).toBe(4301)
    expect(dashboardPort(c, { DEVBOARD_PORT: '4310' })).toBe(4310)
    expect(dashboardPort(parseConfig({ project: 'p' }, env), {})).toBe(4300)
  })
})
