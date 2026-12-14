// `devboard worktree add|remove`: the session worktrees under .devboard/worktrees/ in the main checkout. See docs/devboard.md#worktrees.
import { dirname, join } from 'node:path'
import { sessionWorktree } from './traces'

// Runs git in the current directory.
export type Git = (args: string[]) => Promise<{ code: number; stdout: string; stderr: string }>

async function gitOk(git: Git, args: string[]): Promise<string> {
  const r = await git(args)
  if (r.code !== 0) throw new Error(`git ${args.slice(0, 2).join(' ')}: ${r.stderr.trim() || `exit ${r.code}`}`)
  return r.stdout.trim()
}

// The main checkout, also when run from inside one of its worktrees.
async function mainRoot(git: Git): Promise<string> {
  return dirname(await gitOk(git, ['rev-parse', '--path-format=absolute', '--git-common-dir']))
}

async function isWorktree(git: Git, path: string): Promise<boolean> {
  const list = await gitOk(git, ['worktree', 'list', '--porcelain'])
  return list.split('\n').includes(`worktree ${path}`)
}

// origin's default branch, origin/main when origin/HEAD is unset.
async function defaultRef(git: Git): Promise<string> {
  const r = await git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'])
  return r.code === 0 && r.stdout.trim() ? r.stdout.trim() : 'origin/main'
}

// Adds the worktree detached at ref (origin's default branch after a fetch), or reuses it; returns its absolute path.
export async function addWorktree(git: Git, name: string, ref?: string): Promise<string> {
  const rel = sessionWorktree(name)
  const path = join(await mainRoot(git), rel)
  if (await isWorktree(git, path)) return path
  await gitOk(git, ['fetch', 'origin'])
  await gitOk(git, ['worktree', 'add', '--detach', path, ref ?? (await defaultRef(git))])
  return path
}

// Removes the worktree if there is one, then prunes; returns its absolute path.
export async function removeWorktree(git: Git, name: string): Promise<string> {
  const rel = sessionWorktree(name)
  const path = join(await mainRoot(git), rel)
  // Twice --force: removes a dirty or locked worktree too.
  if (await isWorktree(git, path)) await gitOk(git, ['worktree', 'remove', '--force', '--force', path])
  await gitOk(git, ['worktree', 'prune'])
  return path
}
