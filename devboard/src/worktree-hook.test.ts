import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SCRIPT = new URL('../../plugin/hooks/allow-own-worktrees.sh', import.meta.url).pathname

function git(cwd: string, ...args: string[]) {
  const r = Bun.spawnSync(['git', '-C', cwd, ...args], { stderr: 'pipe' })
  if (r.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`)
}

// Two real repos: the session's, with devboard's worktrees and some lookalikes, and another one.
const TMP = realpathSync(mkdtempSync(join(tmpdir(), 'devboard-wt-hook-')))
const REPO = join(TMP, 'repo')
const OTHER = join(TMP, 'other')
for (const r of [REPO, OTHER]) {
  mkdirSync(r)
  git(r, 'init', '-q')
  git(r, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'init')
}
const WT = join(REPO, '.devboard/worktrees')
git(REPO, 'worktree', 'add', '-q', '--detach', join(WT, 'plan-1'))
git(REPO, 'worktree', 'add', '-q', '--detach', join(WT, 'review-7'))
git(REPO, 'worktree', 'add', '-q', '--detach', join(WT, 'scratch'))
git(REPO, 'worktree', 'add', '-q', '--detach', join(REPO, '.claude/worktrees/plan-2'))
git(REPO, 'worktree', 'add', '-q', '--detach', join(TMP, 'plan-3'))
git(OTHER, 'worktree', 'add', '-q', '--detach', join(OTHER, '.devboard/worktrees/plan-4'))
mkdirSync(join(WT, 'plan-5'))
symlinkSync(join(WT, 'plan-1'), join(WT, 'plan-6'))
afterAll(() => rmSync(TMP, { recursive: true, force: true }))

const ALLOW = { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } }

function payload(path: string, over: object = {}): string {
  return JSON.stringify({
    session_id: 's',
    transcript_path: '/t.jsonl',
    cwd: REPO,
    permission_mode: 'default',
    hook_event_name: 'PermissionRequest',
    tool_name: 'EnterWorktree',
    tool_input: { path },
    ...over,
  })
}

async function run(stdin: string) {
  const proc = Bun.spawn(['sh', SCRIPT], { stdin: new Blob([stdin]), stdout: 'pipe' })
  return { code: await proc.exited, stdout: (await new Response(proc.stdout).text()).trim() }
}

describe('allow-own-worktrees', () => {
  test('allows a session worktree under .devboard/worktrees', async () => {
    expect(JSON.parse((await run(payload(join(WT, 'plan-1')))).stdout)).toEqual(ALLOW)
  })

  test('allows a review worktree', async () => {
    expect(JSON.parse((await run(payload(join(WT, 'review-7')))).stdout)).toEqual(ALLOW)
  })

  test('allows it from a session already inside another of its worktrees', async () => {
    expect(JSON.parse((await run(payload(join(WT, 'plan-1'), { cwd: join(WT, 'scratch') }))).stdout)).toEqual(ALLOW)
  })

  test('allows pretty-printed input', async () => {
    const pretty = JSON.stringify(JSON.parse(payload(join(WT, 'plan-1'))), null, 2)
    expect(JSON.parse((await run(pretty)).stdout)).toEqual(ALLOW)
  })

  const silent: Record<string, string> = {
    'a name devboard does not make': payload(join(WT, 'scratch')),
    'a worktree under .claude/worktrees': payload(join(REPO, '.claude/worktrees/plan-2')),
    'a worktree outside the checkout': payload(join(TMP, 'plan-3')),
    "another repo's worktree": payload(join(OTHER, '.devboard/worktrees/plan-4')),
    'a folder git does not list': payload(join(WT, 'plan-5')),
    'a symlink to a worktree': payload(join(WT, 'plan-6')),
    'a path that climbs in with ..': payload(`${WT}/plan-5/../plan-1`),
    'a path that does not exist': payload(join(WT, 'plan-9')),
    'a relative path': payload('.devboard/worktrees/plan-1'),
    'a path with a backslash': payload(`${WT}/plan-1\\x`),
    'EnterWorktree with a name': payload('', { tool_input: { name: 'plan-1' } }),
    'a tool other than EnterWorktree': payload(join(WT, 'plan-1'), { tool_name: 'Bash' }),
    'a PreToolUse event': payload(join(WT, 'plan-1'), { hook_event_name: 'PreToolUse' }),
    'non-JSON input': 'not json',
    'empty input': '',
  }

  for (const [name, stdin] of Object.entries(silent)) {
    test(`silent for ${name}`, async () => {
      expect(await run(stdin)).toEqual({ code: 0, stdout: '' })
    })
  }
})
