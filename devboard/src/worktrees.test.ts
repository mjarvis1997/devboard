import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { addWorktree, removeWorktree, type Git } from './worktrees'

// A real repo cloned from a bare origin, so fetch and origin/HEAD behave as in a checkout.
let dir = ''
let checkout = ''

function sh(args: string[], cwd: string): string {
  const r = Bun.spawnSync(args, { cwd, stdout: 'pipe', stderr: 'pipe' })
  if (r.exitCode !== 0) throw new Error(`${args.join(' ')}: ${r.stderr.toString()}`)
  return r.stdout.toString().trim()
}

const gitIn = (cwd: string): Git => async (args) => {
  const r = Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' })
  return { code: r.exitCode, stdout: r.stdout.toString(), stderr: r.stderr.toString() }
}

beforeAll(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'devboard-worktrees-')))
  const seed = join(dir, 'seed')
  sh(['git', 'init', '-q', '-b', 'main', seed], dir)
  writeFileSync(join(seed, 'a.txt'), 'a')
  sh(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.'], seed)
  sh(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'a'], seed)
  sh(['git', 'clone', '-q', '--bare', seed, join(dir, 'origin.git')], dir)
  sh(['git', 'clone', '-q', join(dir, 'origin.git'), join(dir, 'checkout')], dir)
  checkout = join(dir, 'checkout')
})

afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('devboard worktree', () => {
  test('add makes a detached worktree at origin/main, and reuses it the second time', async () => {
    const git = gitIn(checkout)
    const path = await addWorktree(git, 'plan-999')
    expect(path).toBe(join(checkout, '.devboard/worktrees/plan-999'))
    expect(sh(['git', 'rev-parse', 'HEAD'], path)).toBe(sh(['git', 'rev-parse', 'origin/main'], checkout))
    expect(sh(['git', 'branch', '--show-current'], path)).toBe('')
    writeFileSync(join(path, 'wip.txt'), 'kept')
    expect(await addWorktree(git, 'plan-999')).toBe(path)
    expect(existsSync(join(path, 'wip.txt'))).toBe(true)
  })

  test('from inside a worktree, paths are still under the main checkout', async () => {
    const inside = join(checkout, '.devboard/worktrees/plan-999')
    expect(await addWorktree(gitIn(inside), 'serve-1')).toBe(join(checkout, '.devboard/worktrees/serve-1'))
    expect(await removeWorktree(gitIn(inside), 'serve-1')).toBe(join(checkout, '.devboard/worktrees/serve-1'))
    expect(existsSync(join(checkout, '.devboard/worktrees/serve-1'))).toBe(false)
  })

  test('a review worktree is added detached at the ref it is given', async () => {
    const git = gitIn(checkout)
    const path = await addWorktree(git, 'review-1', 'origin/main')
    expect(path).toBe(join(checkout, '.devboard/worktrees/review-1'))
    expect(sh(['git', 'rev-parse', 'HEAD'], path)).toBe(sh(['git', 'rev-parse', 'origin/main'], checkout))
    expect(await removeWorktree(git, 'review-1')).toBe(path)
  })

  test('remove takes a dirty worktree away, and is a no-op when it is gone', async () => {
    const git = gitIn(checkout)
    const path = await removeWorktree(git, 'plan-999')
    expect(existsSync(path)).toBe(false)
    expect(sh(['git', 'worktree', 'list'], checkout)).not.toContain('plan-999')
    expect(await removeWorktree(git, 'plan-999')).toBe(path)
  })

  test('a name outside the session names is refused before git runs', async () => {
    const git: Git = async () => {
      throw new Error('git ran')
    }
    await expect(addWorktree(git, '../x')).rejects.toThrow('not a session worktree name')
    await expect(removeWorktree(git, 'work-1/../../x')).rejects.toThrow('not a session worktree name')
  })
})
