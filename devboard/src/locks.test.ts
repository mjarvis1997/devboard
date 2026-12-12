import { describe, expect, test } from 'bun:test'
import { parseLockFile, readStations } from './locks'

const FIXTURES = new URL('../test/fixtures/locks', import.meta.url).pathname
const alive = (pid: number) => pid !== 999
const both = { testDb: { lockDir: FIXTURES }, servers: { lockDir: FIXTURES, up: null, down: 'true', appPort: 3000, serveWorktreePrefix: '' } }

describe('parseLockFile', () => {
  test('reads fields; empty issue is null', () => {
    expect(parseLockFile('pid=1\nissue=\nbranch=main\nsince=now\ncmd=a=b\n', 'claude/')).toEqual({ pid: 1, issue: null, branch: 'main', since: 'now', root: null })
  })
  test('issue falls back to a <prefix><n>-* branch', () => {
    expect(parseLockFile('pid=1\nbranch=claude/104-pending-email-invites\n', 'claude/')?.issue).toBe('104')
    expect(parseLockFile('pid=1\nissue=7\nbranch=claude/104-x\n', 'claude/')?.issue).toBe('7')
    expect(parseLockFile('pid=1\nbranch=claude/plan-104\n', 'claude/')?.issue).toBeNull()
  })
  test('the fallback follows the configured prefix', () => {
    expect(parseLockFile('pid=1\nbranch=feature/104-x\n', 'feature/')?.issue).toBe('104')
    expect(parseLockFile('pid=1\nbranch=claude/104-x\n', 'feature/')?.issue).toBeNull()
  })
  test('tracker keys, and an invalid issue= is null', () => {
    expect(parseLockFile('pid=1\nissue=ENG-45\n', 'claude/')?.issue).toBe('ENG-45')
    expect(parseLockFile('pid=1\nbranch=claude/ENG-45-x\n', 'claude/')?.issue).toBe('ENG-45')
    expect(parseLockFile('pid=1\nissue=../x\n', 'claude/')?.issue).toBeNull()
  })
  test('no pid is no entry', () => {
    expect(parseLockFile('branch=main\n', 'claude/')).toBeNull()
  })
})

describe('readStations', () => {
  test('holder, live waiters oldest first, servers holder', () => {
    const s = readStations(both, alive, 'claude/')
    expect(s.testdb?.holder).toEqual({ pid: 100, issue: '42', branch: 'claude/42-x', since: '2026-10-03 12:00:00', root: null })
    expect(s.testdb?.waiters.map((w) => [w.pid, w.issue])).toEqual([[200, null], [201, '88']])
    expect(s.servers?.holder).toMatchObject({ issue: '7', root: '/x' })
  })
  test('a dead holder is no holder', () => {
    expect(readStations(both, (pid) => pid !== 100, 'claude/').testdb?.holder).toBeNull()
  })
  test('a missing state dir is empty', () => {
    const missing = { testDb: { lockDir: '/nonexistent' }, servers: { ...both.servers, lockDir: '/nonexistent' } }
    expect(readStations(missing, alive, 'claude/')).toEqual({ testdb: { holder: null, waiters: [] }, servers: { holder: null } })
  })
  test('unconfigured stations are null', () => {
    expect(readStations({ testDb: null, servers: null }, alive, 'claude/')).toEqual({ testdb: null, servers: null })
  })
})
