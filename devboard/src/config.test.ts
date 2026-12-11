import { describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { configKeys, ConfigError, DEFAULT_COMMIT_FORMAT, dashboardPort, defaultConfig, expand, loadConfig, parseConfig, readConfig, userConfigFile } from './config'

const env = { TMPDIR: '/var/tmp/' }

describe('parseConfig', () => {
  test('defaults: only project is required, no stations', () => {
    expect(parseConfig({ project: 'p' }, env)).toEqual({
      project: 'p',
      sessionPrefix: 'dev',
      branchPrefix: 'claude/',
      claudeArgs: [],
      port: 4300,
      stations: { testDb: null, servers: null },
      tracker: {},
      workflow: null,
    })
  })

  test('branchPrefix: a custom value is kept, as written', () => {
    expect(parseConfig({ project: 'p', branchPrefix: 'feature/' }, env).branchPrefix).toBe('feature/')
    expect(parseConfig({ project: 'p', branchPrefix: 'jarvis-' }, env).branchPrefix).toBe('jarvis-')
    expect(defaultConfig('p').branchPrefix).toBe('claude/')
    expect(configKeys()).toContain('branchPrefix')
  })

  test('null stations are the same as omitted', () => {
    expect(parseConfig({ project: 'p', stations: { testDb: null, servers: null } }, env).stations).toEqual({ testDb: null, servers: null })
  })

  test('a null workflow is the same as omitted', () => {
    expect(parseConfig({ project: 'p', workflow: null }, env).workflow).toBeNull()
  })

  test('a partial workflow fills the rest with defaults', () => {
    expect(parseConfig({ project: 'p', workflow: { verify: 'bun test' } }, env).workflow).toEqual({
      worktreeSetup: '',
      verify: 'bun test',
      commitAreas: '',
      commitFormat: DEFAULT_COMMIT_FORMAT,
      tryIt: '',
      docs: '',
      scale: '',
      serveNotes: '',
    })
  })

  test("defaultConfig parses to every key's default", () => {
    const c = parseConfig(defaultConfig('p'), env)
    expect(c).toEqual({ ...parseConfig({ project: 'p' }, env), workflow: parseConfig({ project: 'p', workflow: {} }, env).workflow })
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
      [{ project: 'p', branchPrefix: '' }, 'branchPrefix must be'],
      [{ project: 'p', branchPrefix: '/x' }, 'branchPrefix must be'],
      [{ project: 'p', branchPrefix: '-x' }, 'branchPrefix must be'],
      [{ project: 'p', branchPrefix: 'a b' }, 'branchPrefix must be'],
      [{ project: 'p', branchPrefix: 1 }, 'branchPrefix must be'],
      [{ project: 'p', claudeArgs: '--model m' }, 'claudeArgs must be'],
      [{ project: 'p', port: '4301' }, 'port must be a port number'],
      [{ project: 'p', port: 70000 }, 'port must be a port number'],
      [{ project: 'p', stations: { db: {} } }, 'unknown key stations.db'],
      [{ project: 'p', stations: { testDb: {} } }, 'stations.testDb.lockDir must be'],
      [{ project: 'p', stations: { servers: { lockDir: '/x' } } }, 'stations.servers.down must be'],
      [{ project: 'p', stations: { servers: { lockDir: '/x', down: 'd', appPort: '3000' } } }, 'stations.servers.appPort must be'],
      [{ project: 'p', workflow: 'x' }, 'workflow must be an object'],
      [{ project: 'p', workflow: { verfy: 'x' } }, 'unknown key workflow.verfy'],
      [{ project: 'p', workflow: { verify: 1 } }, 'workflow.verify must be a string'],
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
  const origin = () => 'git@github.com:o/r.git'

  function dirs() {
    const root = mkdtempSync(join(tmpdir(), 'devboard-config-'))
    const env = { DEVBOARD_HOME: mkdtempSync(join(tmpdir(), 'devboard-home-')) }
    const user = userConfigFile(root, env, '/h', origin)
    mkdirSync(join(user, '..'), { recursive: true })
    return { root, env, user }
  }

  test('the per-user file is keyed by the origin, like plans', () => {
    expect(userConfigFile('/x/checkout', { DEVBOARD_HOME: '/d' }, '/h', origin)).toBe('/d/repos/o/r/devboard.json')
    expect(userConfigFile('/x/checkout', {}, '/h', () => null)).toBe('/h/.devboard/repos/local/checkout/devboard.json')
  })

  test('neither file is an error naming both paths and devboard init', () => {
    const { root, env, user } = dirs()
    expect(() => loadConfig(root, env, '/h', origin)).toThrow(`no devboard.json in ${root} or ${user}; run devboard init`)
  })

  test('the per-user file when nothing is committed; invalid JSON names the file', () => {
    const { root, env, user } = dirs()
    writeFileSync(user, '{ "project": ')
    expect(() => loadConfig(root, env, '/h', origin)).toThrow(`${user}: not valid JSON`)
    writeFileSync(user, '{ "project": "u", "port": "x" }')
    expect(() => loadConfig(root, env, '/h', origin)).toThrow(`${user}: port must be`)
    writeFileSync(user, '{ "project": "u" }')
    const l = readConfig(root, env, '/h', origin)
    expect(l.config.project).toBe('u')
    expect(l.source).toEqual({ path: user, committed: false })
    expect(l.raw).toEqual({ project: 'u' })
  })

  test('the committed file wins over the per-user one', () => {
    const { root, env, user } = dirs()
    writeFileSync(user, '{ "project": "u" }')
    writeFileSync(join(root, 'devboard.json'), '{ "project": "c" }')
    const l = readConfig(root, env, '/h', origin)
    expect(l.config.project).toBe('c')
    expect(l.source).toEqual({ path: join(root, 'devboard.json'), committed: true })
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
