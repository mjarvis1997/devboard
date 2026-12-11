import { describe, expect, test } from 'bun:test'

const PLUGIN = new URL('../../plugin/', import.meta.url).pathname
const hooks = await Bun.file(`${PLUGIN}hooks/hooks.json`).json()
const COMMAND: string = hooks.hooks.SessionStart.flatMap((e: { hooks: { command: string }[] }) => e.hooks)
  .map((h: { command: string }) => h.command)
  .find((c: string) => c.includes('session-rules.md'))

async function run(root: string) {
  const proc = Bun.spawn(['sh', '-c', COMMAND], { env: { ...process.env, CLAUDE_PLUGIN_ROOT: root }, stdout: 'pipe', stderr: 'pipe' })
  return { code: await proc.exited, stdout: await new Response(proc.stdout).text(), stderr: await new Response(proc.stderr).text() }
}

describe('session rules hook', () => {
  test('prints both rules from the plugin folder', async () => {
    const out = await run(PLUGIN)
    expect(out.code).toBe(0)
    expect(out.stdout).toContain('## Links in replies')
    expect(out.stdout).toContain('`PR #<number>`')
    expect(out.stdout).toContain('## Commits and PRs')
    expect(out.stdout).toContain('Co-Authored-By')
  })

  test('is silent and exits 0 with a bad root', async () => {
    expect(await run('/nonexistent/plugin')).toEqual({ code: 0, stdout: '', stderr: '' })
  })
})
