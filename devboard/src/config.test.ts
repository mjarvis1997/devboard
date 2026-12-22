import { describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { KINDS } from './kinds'
import { configKeys, ConfigError, DEFAULT_COMMIT_FORMAT, dashboardPort, defaultConfig, expand, loadConfig, parseConfig, readConfig, stateDir, userConfigFile } from './config'

const env = { TMPDIR: '/var/tmp/' }

describe('parseConfig', () => {
  test('defaults: only issues and code are required, no stations', () => {
    expect(parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } }, env)).toEqual({
      issues: { kind: 'github', project: 'p' },
      code: { kind: 'github' },
      sessionPrefix: 'dev',
      branchPrefix: 'claude/',
      runnerArgs: {},
      port: 4300,
      stations: { testDb: null, servers: null },
      tracker: {},
      workflow: {
        worktreeSetup: '',
        verify: '',
        commitAreas: '',
        commitFormat: DEFAULT_COMMIT_FORMAT,
        tryIt: '',
        docs: '',
        scale: '',
        serveNotes: '',
      },
    })
  })

  test('branchPrefix: a custom value is kept, as written', () => {
    expect(parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, branchPrefix: 'feature/' }, env).branchPrefix).toBe('feature/')
    expect(parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, branchPrefix: 'jarvis-' }, env).branchPrefix).toBe('jarvis-')
    expect(defaultConfig('p').branchPrefix).toBe('claude/')
    expect(configKeys()).toContain('branchPrefix')
  })

  test('null stations are the same as omitted', () => {
    expect(parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, stations: { testDb: null, servers: null } }, env).stations).toEqual({ testDb: null, servers: null })
  })

  test('a null workflow is the same as omitted: every key at its default', () => {
    const omitted = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } }, env).workflow
    expect(parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, workflow: null }, env).workflow).toEqual(omitted)
    expect(parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, workflow: {} }, env).workflow).toEqual(omitted)
  })

  test('a partial workflow fills the rest with defaults', () => {
    expect(parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, workflow: { verify: 'bun test' } }, env).workflow).toEqual({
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

  test('runnerArgs takes each runner type', () => {
    const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, runnerArgs: { claude: ['--effort', 'low'], antigravity: ['--model', 'm'] } }, env)
    expect(c.runnerArgs).toEqual({ claude: ['--effort', 'low'], antigravity: ['--model', 'm'] })
  })

  test("defaultConfig parses to every key's default", () => {
    const c = parseConfig(defaultConfig('p'), env)
    expect(c).toEqual(parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } }, env))
  })

  test("a full config, with lock dirs expanded and station defaults filled", () => {
    const c = parseConfig(
      {
        issues: { kind: 'github', project: 'my-app' },
        code: { kind: 'github' },
        sessionPrefix: 'af',
        runnerArgs: { claude: ['--model', 'm'] },
        stations: {
          testDb: { lockDir: '${TMPDIR}/my-app-dev-stack' },
          servers: { lockDir: '${TMPDIR}/my-app-dev-stack', up: 'up.sh', down: 'down.sh' },
        },
      },
      env,
    )
    expect(c.stations.testDb).toEqual({ lockDir: '/var/tmp/my-app-dev-stack' })
    expect(c.stations.servers).toEqual({ lockDir: '/var/tmp/my-app-dev-stack', up: 'up.sh', down: 'down.sh', appPort: 3000, serveWorktreePrefix: '.devboard/worktrees/serve-' })
    expect(Object.isFrozen(c)).toBe(true)
  })

  test('errors name the bad key', () => {
    const bad: [unknown, string][] = [
      [[], 'must be a JSON object'],
      [{}, 'issues is required'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, sesionPrefix: 'x' }, 'unknown key sesionPrefix'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, sessionPrefix: 'a-b' }, 'sessionPrefix must be'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, branchPrefix: '' }, 'branchPrefix must be'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, branchPrefix: '/x' }, 'branchPrefix must be'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, branchPrefix: '-x' }, 'branchPrefix must be'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, branchPrefix: 'a b' }, 'branchPrefix must be'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, branchPrefix: 1 }, 'branchPrefix must be'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, claudeArgs: ['--model', 'm'] }, 'claudeArgs is no longer read: replace it with "runnerArgs": { "claude": ["--model","m"] }'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, runnerArgs: ['--model'] }, 'runnerArgs must be an object'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, runnerArgs: { codex: [] } }, 'unknown key runnerArgs.codex'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, runnerArgs: { claude: '--model m' } }, 'runnerArgs.claude must be an array of strings'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, port: '4301' }, 'port must be a port number'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, port: 70000 }, 'port must be a port number'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, stations: { db: {} } }, 'unknown key stations.db'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, stations: { testDb: {} } }, 'stations.testDb.lockDir must be'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, stations: { servers: { lockDir: '/x' } } }, 'stations.servers.down must be'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, stations: { servers: { lockDir: '/x', down: 'd', appPort: '3000' } } }, 'stations.servers.appPort must be'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, workflow: 'x' }, 'workflow must be an object'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, workflow: { verfy: 'x' } }, 'unknown key workflow.verfy'],
      [{ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, workflow: { verify: 1 } }, 'workflow.verify must be a string'],
    ]
    for (const [raw, message] of bad) expect(() => parseConfig(raw, env)).toThrow(message)
  })
})

describe('parseConfig, tracker', () => {
  test('the tracker key is parsed into moment → actions', () => {
    const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, tracker: { filed: [{ move: { field: 'Status', option: 'Backlog' } }] } }, env)
    expect(c.tracker).toEqual({ filed: [{ move: { field: 'Status', option: 'Backlog' } }] })
    expect(() => parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, tracker: { done: [] } }, env)).toThrow('tracker has unknown moment done')
  })
})

describe('parseConfig, issues and code', () => {
  const code = { kind: 'github' }
  const issues = { kind: 'github', project: 'p' }
  test('both are required, with an error naming the fix', () => {
    expect(() => parseConfig({ code }, env)).toThrow('devboard.json: issues is required: add "issues": { "kind": "github", "project": "<board title>" } (docs/devboard.md#configuration)')
    expect(() => parseConfig({ issues }, env)).toThrow('devboard.json: code is required: add "code": { "kind": "github" } (docs/devboard.md#configuration)')
  })

  test('an unknown kind lists the known ones; a kind\'s keys are checked', () => {
    expect(() => parseConfig({ issues: { kind: 'linear' }, code }, env)).toThrow('devboard.json: issues.kind must be one of github')
    expect(() => parseConfig({ issues, code: { kind: 'gitlab' } }, env)).toThrow('devboard.json: code.kind must be one of github')
    expect(() => parseConfig({ issues: { kind: 'github' }, code }, env)).toThrow('devboard.json: issues.project must be a non-empty string')
    expect(() => parseConfig({ issues: { ...issues, team: 't' }, code }, env)).toThrow('devboard.json: unknown key issues.team')
    expect(() => parseConfig({ issues, code: { kind: 'github', host: 'h' } }, env)).toThrow('devboard.json: unknown key code.host')
  })

  test('a top-level project is an error that says where it moved', () => {
    expect(() => parseConfig({ project: 'Board' }, env)).toThrow(
      'devboard.json: project is no longer read: replace it with "issues": { "kind": "github", "project": "Board" } and add "code": { "kind": "github" } (docs/devboard.md#configuration)',
    )
  })

  test("a moment's action the tracker kind can't run is an error", () => {
    KINDS.issues.test = { actions: ['comment'], keys: [] }
    try {
      const tracker = { 'plan-started': [{ comment: 'x' }, { move: { option: 'In Progress' } }] }
      expect(() => parseConfig({ issues: { kind: 'test' }, code, tracker }, env)).toThrow('devboard.json: tracker.plan-started[1]: move is not supported by the test tracker')
      expect(parseConfig({ issues: { kind: 'test' }, code, tracker: { filed: [{ comment: 'x' }] } }, env).issues).toEqual({ kind: 'test' } as never)
    } finally {
      delete KINDS.issues.test
    }
  })
})

describe('parseConfig, profile keys', () => {
  test('envFile is an unknown key in devboard.json', () => {
    expect(() => parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, envFile: '.env.claude' }, env)).toThrow('unknown key envFile')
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

  test('neither file with a GitHub origin is the defaults: GitHub issues and code, no board', () => {
    const { root, env } = dirs()
    const l = readConfig(root, env, '/h', origin)
    expect(l.source).toBeNull()
    expect(l.raw).toEqual({})
    expect(l.config.issues).toEqual({ kind: 'github' })
    expect(l.config.code).toEqual({ kind: 'github' })
    expect(l.config.branchPrefix).toBe('claude/')
    expect(l.config.workflow.commitFormat).toBe(DEFAULT_COMMIT_FORMAT)
    expect(l.config.tracker).toEqual({})
  })

  test('neither file and no GitHub origin is an error naming both paths and devboard init', () => {
    for (const o of [() => null, () => 'https://gitlab.com/o/r.git']) {
      const { root, env } = dirs()
      const user = userConfigFile(root, env, '/h', o)
      expect(() => loadConfig(root, env, '/h', o)).toThrow(`no devboard.json in ${root} or ${user}, and origin isn't a GitHub repo; run devboard init`)
    }
  })

  test('an invalid committed file is still its own error, never the defaults', () => {
    const { root, env } = dirs()
    writeFileSync(join(root, 'devboard.json'), '{ "issues": { "kind": "github" }, "code": { "kind": "github" } }')
    expect(() => loadConfig(root, env, '/h', origin)).toThrow('issues.project must be a non-empty string')
  })

  test('the per-user file when nothing is committed; invalid JSON names the file', () => {
    const { root, env, user } = dirs()
    writeFileSync(user, '{ "project": ')
    expect(() => loadConfig(root, env, '/h', origin)).toThrow(`${user}: not valid JSON`)
    writeFileSync(user, '{ "issues": { "kind": "github", "project": "u" }, "code": { "kind": "github" }, "port": "x" }')
    expect(() => loadConfig(root, env, '/h', origin)).toThrow(`${user}: port must be`)
    writeFileSync(user, '{ "issues": { "kind": "github", "project": "u" }, "code": { "kind": "github" } }')
    const l = readConfig(root, env, '/h', origin)
    expect(l.config.issues.project).toBe('u')
    expect(l.source).toEqual({ path: user, committed: false })
    expect(l.raw).toEqual({ issues: { kind: 'github', project: 'u' }, code: { kind: 'github' } })
  })

  test('the committed file wins over the per-user one', () => {
    const { root, env, user } = dirs()
    writeFileSync(user, '{ "issues": { "kind": "github", "project": "u" }, "code": { "kind": "github" } }')
    writeFileSync(join(root, 'devboard.json'), '{ "issues": { "kind": "github", "project": "c" }, "code": { "kind": "github" } }')
    const l = readConfig(root, env, '/h', origin)
    expect(l.config.issues.project).toBe('c')
    expect(l.source).toEqual({ path: join(root, 'devboard.json'), committed: true })
  })
})

describe('stateDir', () => {
  const origin = () => 'git@github.com:o/r.git'

  test('is keyed by the origin under the devboard folder', () => {
    expect(stateDir('/x/checkout', {}, '/h', origin)).toBe('/h/.devboard/sessions/o/r')
    expect(stateDir('/x/checkout', { DEVBOARD_HOME: '/d' }, '/h', origin)).toBe('/d/sessions/o/r')
  })

  test('falls back to the checkout name without a GitHub origin', () => {
    expect(stateDir('/x/checkout', {}, '/h', () => null)).toBe('/h/.devboard/sessions/local/checkout')
  })

  test('a preview keeps its own folder', () => {
    expect(stateDir('/x/checkout', { DEVBOARD_PREVIEW: '1' }, '/h', origin)).toBe('/h/.devboard/sessions/o/r/preview')
  })

  test('ignores TMPDIR', () => {
    expect(stateDir('/x/checkout', { TMPDIR: '/var/tmp' }, '/h', origin)).toBe('/h/.devboard/sessions/o/r')
  })
})

describe('dashboardPort', () => {
  test('DEVBOARD_PORT wins over the config port', () => {
    const c = parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, port: 4301 }, env)
    expect(dashboardPort(c, {})).toBe(4301)
    expect(dashboardPort(c, { DEVBOARD_PORT: '4310' })).toBe(4310)
    expect(dashboardPort(parseConfig({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' } }, env), {})).toBe(4300)
  })
})
