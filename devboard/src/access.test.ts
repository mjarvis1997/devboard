import { describe, expect, test } from 'bun:test'
import { accessLines, checkAccess, githubRepo, type Api } from './access'

describe('githubRepo', () => {
  test('ssh and https GitHub remotes; anything else is null', () => {
    expect(githubRepo('git@github.com:o/r.git\n')).toBe('o/r')
    expect(githubRepo('ssh://git@github.com/o/r')).toBe('o/r')
    expect(githubRepo('https://github.com/o/my.repo.git')).toBe('o/my.repo')
    expect(githubRepo('https://x-access-token@github.com/o/r/')).toBe('o/r')
    expect(githubRepo('git@gitlab.com:o/r.git')).toBeNull()
    expect(githubRepo('/local/path')).toBeNull()
  })
})

// An Api answering from a table of "METHOD path" keys, recording the calls made.
function fake(table: Record<string, { status: number; body?: unknown }>) {
  const calls: string[] = []
  const api: Api = async (method, path) => {
    calls.push(`${method} ${path}`)
    const r = table[`${method} ${path}`] ?? { status: 404 }
    return { status: r.status, body: r.body ?? null }
  }
  return { api, calls }
}

const INVITES = 'GET /user/repository_invitations?per_page=100'
const USER = { 'GET /user': { status: 200, body: { login: 'bot' } } }

describe('checkAccess', () => {
  test('a repo the token can push to: one call, ok', async () => {
    const f = fake({ 'GET /repos/o/r': { status: 200, body: { permissions: { push: true } } } })
    expect(await checkAccess('o/r', f.api)).toEqual({ kind: 'ok' })
    expect(f.calls).toEqual(['GET /repos/o/r'])
  })

  test('a rejected token', async () => {
    expect(await checkAccess('o/r', fake({ 'GET /repos/o/r': { status: 401 } }).api)).toEqual({ kind: 'badToken' })
  })

  test('unreachable with a pending invitation for this repo: accepts that one only', async () => {
    const f = fake({
      [INVITES]: { status: 200, body: [{ id: 1, repository: { full_name: 'o/other' } }, { id: 2, repository: { full_name: 'O/R' } }] },
      'PATCH /user/repository_invitations/2': { status: 204 },
      ...USER,
    })
    expect(await checkAccess('o/r', f.api)).toEqual({ kind: 'accepted', login: 'bot' })
    expect(f.calls.filter((c) => c.startsWith('PATCH'))).toEqual(['PATCH /user/repository_invitations/2'])
  })

  test('unreachable with no invitation, or an invitations call the token may not make', async () => {
    expect(await checkAccess('o/r', fake({ [INVITES]: { status: 200, body: [] }, ...USER }).api)).toEqual({ kind: 'unreachable', login: 'bot' })
    expect(await checkAccess('o/r', fake({ [INVITES]: { status: 403, body: { message: 'no' } } }).api)).toEqual({ kind: 'unreachable', login: null })
  })

  test('readable without push (a public repo, a read-only token): ok unless an invitation is waiting', async () => {
    const repo = { 'GET /repos/o/r': { status: 200, body: { permissions: { push: false } } } }
    expect(await checkAccess('o/r', fake({ ...repo, [INVITES]: { status: 200, body: [] } }).api)).toEqual({ kind: 'ok' })
    const f = fake({ ...repo, [INVITES]: { status: 200, body: [{ id: 7, repository: { full_name: 'o/r' } }] }, 'PATCH /user/repository_invitations/7': { status: 204 }, ...USER })
    expect(await checkAccess('o/r', f.api)).toEqual({ kind: 'accepted', login: 'bot' })
  })
})

describe('accessLines', () => {
  test('nothing when ok; the invite link for a classic token, the token hint for a fine-grained one', () => {
    expect(accessLines('o/r', { kind: 'ok' }, false)).toEqual([])
    expect(accessLines('o/r', { kind: 'accepted', login: 'bot' }, false)).toEqual(['Accepted the invitation to o/r for bot.'])
    expect(accessLines('o/r', { kind: 'unreachable', login: 'bot' }, false)).toEqual([
      "bot can't reach o/r, so gh and git push will fail in this session.",
      '',
      '1. Invite bot as a collaborator: https://github.com/o/r/settings/access',
      '2. Run `_rc` again (rc accepts the invitation on startup)',
      '',
    ])
    expect(accessLines('o/r', { kind: 'unreachable', login: null }, true)).toEqual([
      "the profile's token can't reach o/r, so gh and git push will fail in this session.",
      'The token is fine-grained: add o/r to its repositories, or use another profile.',
    ])
  })
})
