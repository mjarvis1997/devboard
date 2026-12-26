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

// A checkout with this repo's devboard.json, and a devboard home whose settings.json holds `settings`, or none when null.
function repo(settings: object | null): { dir: string; home: string } {
  const dir = mkdtempSync(join(tmpdir(), 'devboard-hook-'))
  Bun.spawnSync(['git', 'init', '-q'], { cwd: dir })
  writeFileSync(join(dir, 'devboard.json'), JSON.stringify({ issues: { kind: 'github', project: 'p' }, code: { kind: 'github' }, stations: { servers: { lockDir: '/l', down: 'd', appPort: 1 } } }, null, 2))
  const home = mkdtempSync(join(tmpdir(), 'devboard-hook-home-'))
  if (settings) writeFileSync(join(home, 'settings.json'), JSON.stringify(settings, null, 2))
  return { dir, home }
}

async function hook(r: { dir: string; home: string }, env: Record<string, string> = {}) {
  const { DEVBOARD_PORT, ...rest } = process.env
  const proc = Bun.spawn([HOOK, 'Stop'], { cwd: r.dir, env: { ...rest, DEVBOARD_HOME: r.home, ...env }, stdin: new Blob(['{}']), stdout: 'pipe' })
  return { code: await proc.exited, stdout: await new Response(proc.stdout).text() }
}

describe('devboard-hook', () => {
  test('without DEVBOARD_PORT it posts to the port in the settings file, not appPort', async () => {
    const r = repo({ remoteUrl: 'https://box.example.ts.net', port: board.port })
    seen.length = 0
    expect(await hook(r)).toEqual({ code: 0, stdout: '' })
    expect(seen).toEqual(['/hooks/Stop'])
  })

  test('with no settings file, or no port in it, it posts to 20000: silent and exit 0', async () => {
    seen.length = 0
    expect(await hook(repo(null))).toEqual({ code: 0, stdout: '' })
    expect(await hook(repo({ remoteUrl: 'https://box' }))).toEqual({ code: 0, stdout: '' })
    expect(seen).toEqual([])
  })

  test('with no settings, DEVBOARD_PORT is used', async () => {
    seen.length = 0
    await hook(repo(null), { DEVBOARD_PORT: String(board.port) })
    expect(seen).toEqual(['/hooks/Stop'])
  })

  test('DEVBOARD_PORT wins over the settings; nothing listening is still silent and exit 0', async () => {
    const r = repo({ port: 1 })
    seen.length = 0
    expect(await hook(r, { DEVBOARD_PORT: String(board.port) })).toEqual({ code: 0, stdout: '' })
    expect(seen).toEqual(['/hooks/Stop'])
    expect(await hook(r)).toEqual({ code: 0, stdout: '' })
  })

  test('with DEVBOARD_REPO it posts at the repo\'s prefix; without, unprefixed', async () => {
    const r = repo({ port: board.port })
    seen.length = 0
    await hook(r, { DEVBOARD_REPO: 'o/r' })
    await hook(r)
    expect(seen).toEqual(['/o/r/hooks/Stop', '/hooks/Stop'])
  })

  test("sends the session's DEVBOARD_RUNNER as X-Devboard-Runner", async () => {
    const r = repo({ port: board.port })
    runners.length = 0
    await hook(r, { DEVBOARD_RUNNER: 'claude' })
    expect(runners).toEqual(['claude'])
  })
})
