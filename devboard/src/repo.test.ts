import { afterEach, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { ConfigError, defaultConfig, forbidSingletons, repoRoot, userConfigFile } from './config'
import { openRepo } from './repo'

const origin = () => 'git@github.com:o/r.git'

function checkout(withConfig = true) {
  const root = mkdtempSync(join(tmpdir(), 'devboard-repo-'))
  const home = mkdtempSync(join(tmpdir(), 'devboard-home-'))
  const env = { DEVBOARD_HOME: home }
  if (withConfig) {
    const user = userConfigFile(root, env, '/h', origin)
    mkdirSync(dirname(user), { recursive: true })
    writeFileSync(user, JSON.stringify({ ...defaultConfig('Board'), sessionPrefix: 'xy' }))
  }
  return { root, home, env }
}

describe('openRepo', () => {
  test('the key, name, config and per-user folders of a checkout', () => {
    const { root, home, env } = checkout()
    const r = openRepo(root, env, '/h', origin)
    expect(r).toMatchObject({ key: 'o/r', name: basename(root), root, stateDir: join(home, 'sessions/o/r'), plansDir: join(home, 'plans/o/r'), refinedDir: join(home, 'refined/o/r') })
    expect(r.config.sessionPrefix).toBe('xy')
    expect(r.hosts.issues.kind).toBe('github')
  })

  test('a checkout with no devboard config is a ConfigError, even with a GitHub origin', () => {
    const { root, env } = checkout(false)
    expect(() => openRepo(root, env, '/h', origin)).toThrow(ConfigError)
    expect(() => openRepo(root, env, '/h', origin)).toThrow('run devboard init')
  })
})

describe('forbidSingletons', () => {
  afterEach(() => forbidSingletons(false))

  test('the singletons throw once server code has its Repo', () => {
    expect(repoRoot()).toBe('/repo')
    forbidSingletons()
    expect(() => repoRoot()).toThrow('server code must use its Repo')
  })
})
