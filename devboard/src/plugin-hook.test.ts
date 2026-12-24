import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SCRIPT = new URL('../../plugin/hooks/allow-own-reads.sh', import.meta.url).pathname

// The hook resolves paths on disk, so the cases run against a small plugin tree, with files outside it to point at.
const TMP = realpathSync(mkdtempSync(join(tmpdir(), 'devboard-hook-')))
const ROOT = join(TMP, 'plugin')
for (const f of ['skills/p/ticket.md', 'docs/lifecycle.md', 'docs/okf.md', 'x']) {
  mkdirSync(join(ROOT, f, '..'), { recursive: true })
  writeFileSync(join(ROOT, f), '')
}
mkdirSync(join(TMP, 'outside'))
writeFileSync(join(TMP, 'outside/secret'), '')
writeFileSync(join(TMP, 'x'), '')
symlinkSync(join(TMP, 'outside/secret'), join(ROOT, 'docs/link.md'))
symlinkSync(join(TMP, 'outside'), join(ROOT, 'docs/out'))
afterAll(() => rmSync(TMP, { recursive: true, force: true }))

const ALLOW = {
  PermissionRequest: { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } },
  PreToolUse: {
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: 'devboard plugin file' },
  },
}

function payload(file_path: string, over: object = {}): string {
  return JSON.stringify({
    session_id: 's',
    cwd: '/repo',
    permission_mode: 'default',
    hook_event_name: 'PermissionRequest',
    tool_name: 'Read',
    tool_input: { file_path },
    ...over,
  })
}

// A null root runs the script with CLAUDE_PLUGIN_ROOT unset.
async function run(stdin: string, root: string | null = ROOT) {
  const env: Record<string, string | undefined> = { ...process.env, CLAUDE_PLUGIN_ROOT: root ?? undefined }
  if (root === null) delete env.CLAUDE_PLUGIN_ROOT
  const proc = Bun.spawn(['sh', SCRIPT], { env, stdin: new Blob([stdin]), stdout: 'pipe' })
  return { code: await proc.exited, stdout: (await new Response(proc.stdout).text()).trim() }
}

describe('allow-own-reads', () => {
  test('allows a file under the plugin root, in the shape of each event', async () => {
    for (const event of ['PermissionRequest', 'PreToolUse'] as const) {
      const out = await run(payload(`${ROOT}/skills/p/ticket.md`, { hook_event_name: event }))
      expect(out.code).toBe(0)
      expect(JSON.parse(out.stdout)).toEqual(ALLOW[event])
    }
  })

  test('allows a path with .. that resolves inside the root, as a skill relative link reads', async () => {
    expect(JSON.parse((await run(payload(`${ROOT}/skills/p/../../docs/lifecycle.md`))).stdout)).toEqual(ALLOW.PermissionRequest)
  })

  test('allows a root reached through a symlink or a .. of its own', async () => {
    symlinkSync(ROOT, join(TMP, 'root-link'))
    expect(JSON.parse((await run(payload(`${ROOT}/docs/okf.md`), join(TMP, 'root-link'))).stdout)).toEqual(ALLOW.PermissionRequest)
    expect(JSON.parse((await run(payload(`${ROOT}/docs/okf.md`), `${ROOT}/docs/..`)).stdout)).toEqual(ALLOW.PermissionRequest)
  })

  test('allows pretty-printed input and a root with a trailing slash', async () => {
    const pretty = JSON.stringify(JSON.parse(payload(`${ROOT}/docs/okf.md`)), null, 2)
    expect(JSON.parse((await run(pretty, `${ROOT}/`)).stdout)).toEqual(ALLOW.PermissionRequest)
  })

  const silent: Record<string, [string, (string | null)?]> = {
    'a path outside the root': [payload('/etc/passwd')],
    'a sibling folder': [payload(`${ROOT}-other/x`)],
    'the root itself': [payload(`${ROOT}/`)],
    'a path that climbs out': [payload(`${ROOT}/../x`)],
    'a path that climbs out from deeper in': [payload(`${ROOT}/skills/p/../../../outside/secret`)],
    'a symlinked file pointing outside': [payload(`${ROOT}/docs/link.md`)],
    'a symlinked folder pointing outside': [payload(`${ROOT}/docs/out/secret`)],
    'a file that does not exist': [payload(`${ROOT}/docs/missing.md`)],
    'a folder': [payload(`${ROOT}/docs`)],
    'a path ending in ..': [payload(`${ROOT}/skills/..`)],
    'a relative path': [payload('skills/p/ticket.md')],
    'a path with a backslash': [payload(`${ROOT}/a\\b`)],
    'a path with an escaped quote': [payload(`${ROOT}/a"b`)],
    'a tool other than Read': [payload(`${ROOT}/docs/okf.md`, { tool_name: 'Edit' })],
    'an unknown event': [payload(`${ROOT}/docs/okf.md`, { hook_event_name: 'PostToolUse' })],
    'an unset CLAUDE_PLUGIN_ROOT': [payload(`${ROOT}/x`), null],
    'an empty CLAUDE_PLUGIN_ROOT': [payload('/x'), ''],
    'a relative CLAUDE_PLUGIN_ROOT': [payload('plugin/x'), 'plugin'],
    'non-JSON input': ['not json'],
    'empty input': [''],
  }

  for (const [name, [stdin, root]] of Object.entries(silent)) {
    test(`silent for ${name}`, async () => {
      expect(await run(stdin, root)).toEqual({ code: 0, stdout: '' })
    })
  }
})
