import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { config, ConfigError, forbidSingletons } from './config'
import { readJoined } from './joined'
import type { Repo } from './repo'
import { allowedAddress, createServer, freeTarget, isLoopback, planResponse, repoForPath, target, type RepoRow, type ServerDeps } from './server'

describe('allowedAddress', () => {
  test('loopback and tailnet only', () => {
    for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '100.64.0.1', '100.101.2.3', '100.127.255.255', 'fd7a:115c:a1e0::1']) {
      expect(allowedAddress(a)).toBe(true)
    }
    for (const a of ['192.168.1.5', '10.0.0.2', '100.63.0.1', '100.128.0.1', '::ffff:192.168.1.5', 'fe80::1', undefined]) {
      expect(allowedAddress(a)).toBe(false)
    }
  })
})

describe('isLoopback', () => {
  test('this machine only, not the tailnet', () => {
    for (const a of ['127.0.0.1', '::ffff:127.0.0.1', '::1']) expect(isLoopback(a)).toBe(true)
    for (const a of ['100.64.0.1', '::ffff:100.101.2.3', '192.168.1.5', undefined]) expect(isLoopback(a)).toBe(false)
  })
})

describe('target', () => {
  test('a known verb and an issue', () => {
    expect(target('refine', 144)).toEqual({ verb: 'refine', issue: '144' })
    expect(target('refine', '144')).toEqual({ verb: 'refine', issue: '144' })
    expect(target('plan', 'ENG-45')).toEqual({ verb: 'plan', issue: 'ENG-45' })
    expect(target('review', 56)).toEqual({ verb: 'review', issue: '56' })
    expect(target('plan', 0)).toBeNull()
    expect(target('plan', '../x')).toBeNull()
    expect(target('plan', undefined)).toBeNull()
    expect(target('scout', 5)).toBeNull()
    expect(target('promote', 51)).toBeNull()
    expect(target('deploy', 1)).toBeNull()
  })
})

describe('freeTarget', () => {
  test("a stop of a free session takes its number; anything else is not one", () => {
    expect(freeTarget('session', 3)).toBe('3')
    expect(freeTarget('session', '3')).toBe('3')
    expect(freeTarget('session', '03')).toBeNull()
    expect(freeTarget('session', 'ENG-3')).toBeNull()
    expect(freeTarget('session', undefined)).toBeNull()
    expect(freeTarget('plan', 3)).toBeNull()
    expect(target('session', 3)).toBeNull()
  })
})

describe('planResponse', () => {
  test("an issue's plan, 404 without one, 400 for a bad number", () => {
    const dir = mkdtempSync(join(tmpdir(), 'plans-'))
    try {
      writeFileSync(join(dir, 'issue-7.md'), '# P\n\n## Steps\n\n- [✅] [1. One](#step-1)\n- [ ] [2. Two](#step-2)\n')
      const ok = planResponse(dir, '7')
      expect(ok.status).toBe(200)
      expect(ok.body).toMatchObject({ steps: [{ title: 'One', done: true }, { title: 'Two', done: false }] })
      expect(planResponse(dir, '8')).toEqual({ status: 404, body: { error: 'no plan for #8 on this machine' } })
      expect(planResponse(dir, 'ENG-45')).toEqual({ status: 404, body: { error: 'no plan for ENG-45 on this machine' } })
      for (const p of ['0', 'x', '1.5']) expect(planResponse(dir, p).status).toBe(400)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('repoForPath', () => {
  const repos = [{ key: 'o/a', root: '/c/a' }, { key: 'o/ab', root: '/c/ab' }, { key: 'o/n', root: '/c/a/nested' }]
  test('the root, a worktree under it, the deepest of nested roots, and nothing for a sibling', () => {
    expect(repoForPath(repos, '/c/a')).toBe('o/a')
    expect(repoForPath(repos, '/c/a/.devboard/worktrees/work-3')).toBe('o/a')
    expect(repoForPath(repos, '/c/ab/src')).toBe('o/ab')
    expect(repoForPath(repos, '/c/a/nested/x')).toBe('o/n')
    expect(repoForPath(repos, '/c/b')).toBeNull()
  })
})

describe('the board server', () => {
  // Read before forbidSingletons.
  const BASE = config()
  beforeAll(() => forbidSingletons())
  afterAll(() => forbidSingletons(false))

  function machine(file: string | null = null, dir = mkdtempSync(join(tmpdir(), 'devboard-server-'))) {
    // Each checkout: its key, prefix, and whether its config loads.
    const checkouts = new Map<string, { key: string; prefix: string; broken?: string }>()
    const add = (name: string, key: string, prefix: string, broken?: string) => {
      const root = join(dir, name)
      mkdirSync(root, { recursive: true })
      checkouts.set(root, { key, prefix, broken })
      return root
    }
    const open = (root: string): Repo => {
      const c = checkouts.get(root)!
      if (c.broken) throw new ConfigError(c.broken)
      const hosts = { issues: { kind: 'github', actions: new Set(), listIssues: async () => [] }, code: { kind: 'github', actions: new Set(), listWorkPulls: async () => [], listMerged: async () => [] } } as unknown as Repo['hosts']
      return { key: c.key, name: basename(root), root, config: { ...BASE, sessionPrefix: c.prefix }, stateDir: join(dir, 'state', c.key), plansDir: join(dir, 'plans', c.key), refinedDir: join(dir, 'refined', c.key), hosts }
    }
    const deps: ServerDeps = {
      port: 20000,
      preview: false,
      login: 'me',
      profile: () => 'work',
      joinedFile: file,
      open,
      gitRoot: (path) => [...checkouts.keys()].find((r) => path === r || path.startsWith(`${r}/`)) ?? null,
      exists: existsSync,
      remote: (c) => c.req.header('x-addr') ?? '127.0.0.1',
      startBoards: false,
    }
    return { dir, add, deps, server: createServer(deps) }
  }

  const post = (app: { request: (p: string, i: RequestInit) => Response | Promise<Response> }, path: string, body: unknown, headers: Record<string, string> = {}) =>
    app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })

  test('each prefix reaches its own board; an unknown one is a 404 naming the joined keys', async () => {
    const { add, server } = machine()
    const a = add('a', 'o/a', 'pa')
    const b = add('b', 'o/b', 'pb')
    expect(await (await post(server.app, '/_devboard/join', { root: a })).json()).toEqual({ ok: true, key: 'o/a', already: false })
    expect(await (await post(server.app, '/_devboard/join', { root: b })).json()).toEqual({ ok: true, key: 'o/b', already: false })
    mkdirSync(join(a, 'sub'))
    expect(await (await post(server.app, '/_devboard/join', { root: join(a, 'sub') })).json()).toEqual({ ok: true, key: 'o/a', already: true })
    expect((await (await server.app.request('/o/a/api/state')).json()).sessionPrefix).toBe('pa')
    expect((await (await server.app.request('/o/b/api/state')).json()).sessionPrefix).toBe('pb')
    const miss = await server.app.request('/o/z/api/state')
    expect(miss.status).toBe(404)
    expect(await miss.json()).toEqual({ error: 'no repo o/z on this board', joined: ['o/a', 'o/b'] })
  })

  test('a prefixed hook reaches its repo; an unprefixed one goes by cwd, from the root or a worktree', async () => {
    const { add, server } = machine()
    const a = add('a', 'o/a', 'pa')
    const b = add('b', 'o/b', 'pb')
    server.join(a)
    server.join(b)
    const hook = (path: string, issue: string, cwd?: string) => post(server.app, path, cwd ? { cwd } : {}, { 'x-devboard-issue': issue, 'x-devboard-verb': 'work' })
    await hook('/o/a/hooks/SessionStart', '1')
    await hook('/hooks/SessionStart', '2', b)
    await hook('/hooks/SessionStart', '3', join(a, '.devboard/worktrees/work-3'))
    expect(await (await hook('/hooks/SessionStart', '4', '/elsewhere')).text()).toBe('ok')
    const names = (key: string) => server.entries.get(key)!.board!.getSnapshot().sessions.map((s) => s.name)
    expect(names('o/a')).toEqual(['pa-work-1', 'pa-work-3'])
    expect(names('o/b')).toEqual(['pb-work-2'])
  })

  test('join refusals: no folder, not a checkout, a config error, a key from another checkout, a shared sessionPrefix', async () => {
    const { dir, add, server } = machine()
    const a = add('a', 'o/a', 'pa')
    server.join(a)
    const plain = join(dir, 'plain')
    mkdirSync(plain)
    const cases: [string, string][] = [
      [join(dir, 'nope'), 'no such folder'],
      [plain, 'not a git checkout'],
      [add('broken', 'o/x', 'px', 'devboard.json: sessionPrefix must be letters'), 'sessionPrefix must be letters'],
      [add('clone', 'o/a', 'pq'), 'o/a is already on the board from'],
      [add('c', 'o/c', 'pa'), 'sessionPrefix "pa" is already used by o/a'],
    ]
    for (const [root, error] of cases) {
      const r = await post(server.app, '/_devboard/join', { root })
      expect(r.status).toBe(409)
      expect((await r.json()).error).toContain(error)
    }
    expect(server.rows().map((r) => r.key)).toEqual(['o/a'])
  })

  test('a clone of a remembered repo: refused while the first is up, and takes over once it is gone', async () => {
    const home = mkdtempSync(join(tmpdir(), 'devboard-joined-'))
    const file = join(home, '20000.json')
    const first = machine(file)
    const a1 = first.add('a1', 'o/a', 'pa')
    first.server.join(a1)

    const again = machine(file, first.dir)
    again.add('a1', 'o/a', 'pa')
    const a2 = again.add('a2', 'o/a', 'pa')
    again.server.restore()
    expect(again.server.join(a2)).toMatchObject({ ok: false, status: 409 })
    expect(again.server.rows()).toMatchObject([{ key: 'o/a', root: a1, state: 'up' }])

    rmSync(a1, { recursive: true })
    const moved = machine(file, first.dir)
    moved.add('a2', 'o/a', 'pa')
    moved.server.restore()
    expect(moved.server.join(a2)).toEqual({ ok: true, key: 'o/a', already: false })
    expect(readJoined(file).repos).toEqual([{ key: 'o/a', root: a2 }])
  })

  test('join is refused from the tailnet; remove works from it', async () => {
    const { add, server } = machine()
    const a = add('a', 'o/a', 'pa')
    const r = await post(server.app, '/_devboard/join', { root: a }, { 'x-addr': '100.64.0.9' })
    expect(r.status).toBe(403)
    server.join(a)
    expect((await post(server.app, '/_devboard/remove', { key: 'o/a' }, { 'x-addr': '100.64.0.9' })).status).toBe(200)
    expect(server.rows()).toEqual([])
    expect((await post(server.app, '/_devboard/remove', { key: 'o/a' })).status).toBe(404)
  })

  test('joins and removes rewrite the file; a restart rejoins, showing a missing checkout as gone and a broken one as failed', async () => {
    const home = mkdtempSync(join(tmpdir(), 'devboard-joined-'))
    const file = join(home, 'joined', '20000.json')
    const first = machine(file)
    const a = first.add('a', 'o/a', 'pa')
    const b = first.add('b', 'o/b', 'pb')
    const c = first.add('c', 'o/c', 'pc')
    for (const root of [a, b, c]) first.server.join(root)
    await post(first.server.app, '/_devboard/remove', { key: 'o/c' })
    expect(readJoined(file).repos).toEqual([{ key: 'o/a', root: a }, { key: 'o/b', root: b }])
    await first.server.app.request('/o/b/plan/3')
    expect(readJoined(file).last).toBe('o/b')

    rmSync(b, { recursive: true })
    const again = machine(file, first.dir)
    again.add('a', 'o/a', 'pa', 'devboard.json: not valid JSON')
    again.server.restore()
    expect(again.server.rows().map(({ key, state, error }) => ({ key, state, error }))).toEqual([
      { key: 'o/a', state: 'failed', error: 'devboard.json: not valid JSON' },
      { key: 'o/b', state: 'gone', error: undefined },
    ])
    // Neither has a page: / names them instead of looping, and the last-viewed repo stays as it was.
    for (const key of ['o/a', 'o/b']) expect((await again.server.app.request(`/${key}/`)).headers.get('location')).toBe('/')
    const text = await (await again.server.app.request('/')).text()
    expect(text).toContain('devboard.json: not valid JSON')
    expect(text).toContain(`o/b (${b}): gone`)
  })

  test('/ goes to the last-viewed repo, else the first one up; with none, a line saying how to join', async () => {
    const { add, server } = machine()
    expect(await (await server.app.request('/')).text()).toContain('devboard start')
    server.join(add('b', 'o/b', 'pb'))
    server.join(add('a', 'o/a', 'pa'))
    expect((await server.app.request('/')).headers.get('location')).toBe('/o/a/')
    await server.app.request('/o/b/')
    expect((await server.app.request('/')).headers.get('location')).toBe('/o/b/')
    expect((await server.app.request('/o/z/')).headers.get('location')).toBe('/')
  })

  test('an open /api/events stream counts as a viewer of its board only, until it closes', async () => {
    const { add, server } = machine()
    server.join(add('a', 'o/a', 'pa'))
    server.join(add('b', 'o/b', 'pb'))
    const viewers = (key: string) => server.entries.get(key)!.board!.getViewers()
    const page = (await server.app.request('/o/a/api/events')).body!.getReader()
    expect(new TextDecoder().decode((await page.read()).value)).toContain('event: state')
    await Bun.sleep(0)
    expect([viewers('o/a'), viewers('o/b')]).toEqual([1, 0])
    await page.cancel()
    await Bun.sleep(0)
    expect(viewers('o/a')).toBe(0)
  })

  test('/_devboard/repos: each repo with its attention, and /_devboard/info the profile', async () => {
    const { add, server } = machine()
    server.join(add('a', 'o/a', 'pa'))
    server.join(add('b', 'o/b', 'pb'))
    await post(server.app, '/o/b/hooks/PermissionRequest', {}, { 'x-devboard-issue': '7', 'x-devboard-verb': 'work' })
    const rows = await (await server.app.request('/_devboard/repos')).json()
    expect(rows.map((r: RepoRow) => [r.key, r.name, r.state, r.attention])).toEqual([
      ['o/a', 'a', 'up', 0],
      ['o/b', 'b', 'up', 1],
    ])
    expect(await (await server.app.request('/_devboard/info')).json()).toMatchObject({ profile: 'work', port: 20000, preview: false })
  })
})
