import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const HOOK = new URL('../bin/devboard-hook.sh', import.meta.url).pathname

// A stub board that records the hook paths it was sent, and the runner header.
const seen: string[] = []
const runners: (string | null)[] = []
const board = Bun.serve({ port: 0, fetch: (req) => (seen.push(new URL(req.url).pathname), runners.push(req.headers.get('x-devboard-runner')), new Response('ok')) })
afterAll(() => board.stop())

function repo(json: object): string {
  const dir = mkdtempSync(join(tmpdir(), 'devboard-hook-'))
  Bun.spawnSync(['git', 'init', '-q'], { cwd: dir })
  writeFileSync(join(dir, 'devboard.json'), JSON.stringify(json, null, 2))
  return dir
}

async function hook(cwd: string, env: Record<string, string> = {}) {
  const proc = Bun.spawn([HOOK, 'Stop'], { cwd, env: { ...process.env, ...env }, stdin: new Blob(['{}']), stdout: 'pipe' })
  return { code: await proc.exited, stdout: await new Response(proc.stdout).text() }
}

describe('devboard-hook', () => {
  test("without DEVBOARD_PORT it posts to the repo's devboard.json port, not appPort", async () => {
    const dir = repo({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, port: board.port, stations: { servers: { lockDir: '/l', down: 'd', appPort: 1 } } })
    seen.length = 0
    expect(await hook(dir)).toEqual({ code: 0, stdout: '' })
    expect(seen).toEqual(['/hooks/Stop'])
  })

  test('DEVBOARD_PORT wins; nothing listening is still silent and exit 0', async () => {
    const dir = repo({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, port: 1 })
    seen.length = 0
    expect(await hook(dir, { DEVBOARD_PORT: String(board.port) })).toEqual({ code: 0, stdout: '' })
    expect(seen).toEqual(['/hooks/Stop'])
    expect(await hook(dir)).toEqual({ code: 0, stdout: '' })
  })

  test("sends the session's DEVBOARD_RUNNER as X-Devboard-Runner", async () => {
    const dir = repo({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, port: board.port })
    runners.length = 0
    await hook(dir, { DEVBOARD_RUNNER: 'claude' })
    expect(runners).toEqual(['claude'])
  })
})
