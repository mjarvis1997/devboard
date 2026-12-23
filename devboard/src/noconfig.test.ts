// The skills' commands in a repo with no devboard.json, run as the real CLI. See docs/configuration.md#running-without-a-config.
import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CLI = join(import.meta.dir, 'cli.ts')

// A fresh repo with the given origin (none for null), and its own devboard home and TMPDIR.
function repo(origin: string | null) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'devboard-noconfig-')))
  const root = join(dir, 'repo')
  spawnSync('git', ['init', '-q', root])
  if (origin) spawnSync('git', ['-C', root, 'remote', 'add', 'origin', origin])
  const env = { ...process.env, DEVBOARD_HOME: join(dir, 'home'), TMPDIR: join(dir, 'tmp'), DEVBOARD_PORT: '', DEVBOARD_PROFILE: '' }
  const run = (...args: string[]) => {
    const r = spawnSync('bun', [CLI, ...args], { cwd: root, env, encoding: 'utf8' })
    return { code: r.status, out: r.stdout.trim(), err: r.stderr.trim() }
  }
  return { root, home: env.DEVBOARD_HOME, run }
}

describe('no devboard.json, GitHub origin', () => {
  const { home, run } = repo('https://github.com/o/r.git')

  test('plan dir and plan path', () => {
    expect(run('plan', 'dir')).toEqual({ code: 0, out: join(home, 'plans/o/r'), err: '' })
    expect(run('plan', 'path', '1')).toEqual({ code: 0, out: join(home, 'plans/o/r/issue-1.md'), err: '' })
  })

  test('config workflow and branch prefix are the defaults, with nothing extra printed', () => {
    const w = run('config', 'workflow')
    expect(w.code).toBe(0)
    expect(w.err).toBe('')
    expect(JSON.parse(w.out).worktreeSetup).toBe('')
    expect(run('branch', 'prefix')).toEqual({ code: 0, out: 'claude/', err: '' })
  })

  test('track prints one line and exits 0', () => {
    expect(run('track', 'plan-started', '1')).toEqual({ code: 0, out: 'no board set up for this repo; nothing tracked (devboard init sets one up)', err: '' })
  })

  test('start needs a config', () => {
    const r = run('start')
    expect(r.code).toBe(1)
    expect(r.err).toContain('run devboard init')
  })

  test('start --foreground needs a config', () => {
    const r = run('start', '--foreground')
    expect(r.code).toBe(1)
    expect(r.err).toContain('run devboard init')
  })
})

describe('no devboard.json, origin not on GitHub', () => {
  const { home, root, run } = repo('https://gitlab.com/o/r.git')

  test('plan path still works', () => {
    expect(run('plan', 'path', '1')).toEqual({ code: 0, out: join(home, 'plans/local/repo/issue-1.md'), err: '' })
  })

  test('issue view fails naming the cause and devboard init', () => {
    const r = run('issue', 'view', '1')
    expect(r.code).toBe(1)
    expect(r.err).toContain(`no devboard.json in ${root}`)
    expect(r.err).toContain("origin isn't a GitHub repo; run devboard init")
  })
})
