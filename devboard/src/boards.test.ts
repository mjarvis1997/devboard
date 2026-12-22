import { afterEach, beforeEach, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { boardOnPort, boardsDir, bootTime, readBoards, registerBoard, unregisterBoard } from './boards'

let dir: string
const alive = () => true
const boot = bootTime()

beforeEach(() => {
  dir = join(mkdtempSync(join(tmpdir(), 'boards-')), 'devboard-boards')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

test('boardsDir sits in the devboard folder, not TMPDIR', () => {
  expect(boardsDir({ DEVBOARD_HOME: '/x', TMPDIR: '/var/tmp' })).toBe('/x/boards')
  expect(boardsDir({ TMPDIR: '/var/tmp' }, '/home/u')).toBe('/home/u/.devboard/boards')
})

test('a registered board is listed from another port', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1, boot })
  expect(readBoards(dir, 4301, alive, boot)).toEqual([{ name: 'devboard', port: 4300 }])
})

test("a board's own port is left out", () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1, boot })
  expect(readBoards(dir, 4300, alive)).toEqual([])
})

test('a dead pid is dropped and its file deleted', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1, boot })
  registerBoard(dir, { name: 'other', port: 4301, pid: 2, boot })
  expect(readBoards(dir, 4302, (pid) => pid !== 1)).toEqual([{ name: 'other', port: 4301 }])
  expect(existsSync(join(dir, '4300.json'))).toBe(false)
  expect(existsSync(join(dir, '4301.json'))).toBe(true)
})

test('a garbage file is skipped and kept', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1, boot })
  writeFileSync(join(dir, '4301.json'), '{not json')
  writeFileSync(join(dir, '4302.json'), JSON.stringify({ name: 'x', port: 'no', pid: 3, boot }))
  writeFileSync(join(dir, '4303.json'), JSON.stringify({ name: 'x', port: 4303 }))
  expect(readBoards(dir, 1, alive)).toEqual([{ name: 'devboard', port: 4300 }])
  for (const port of [4301, 4302, 4303]) expect(existsSync(join(dir, `${port}.json`))).toBe(true)
})

test('an entry from another boot is dropped and its file deleted, even with its pid alive', () => {
  registerBoard(dir, { name: 'old', port: 4300, pid: 1, boot: boot - 3_600_000 })
  registerBoard(dir, { name: 'devboard', port: 4301, pid: 2, boot })
  expect(readBoards(dir, 1, alive, boot)).toEqual([{ name: 'devboard', port: 4301 }])
  expect(existsSync(join(dir, '4300.json'))).toBe(false)
})

test('an entry without a boot is dropped and its file deleted', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1, boot })
  writeFileSync(join(dir, '4301.json'), JSON.stringify({ name: 'old', port: 4301, pid: 2 }))
  expect(readBoards(dir, 1, alive, boot)).toEqual([{ name: 'devboard', port: 4300 }])
  expect(existsSync(join(dir, '4301.json'))).toBe(false)
})

test('a boot within a minute of this one still counts as this boot', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1, boot: boot - 30_000 })
  expect(readBoards(dir, 1, alive, boot)).toEqual([{ name: 'devboard', port: 4300 }])
})

test('a missing directory reads as no boards', () => {
  expect(readBoards(dir, 4300, alive)).toEqual([])
})

test('entries are sorted by name, then port', () => {
  registerBoard(dir, { name: 'zeta', port: 4300, pid: 1, boot })
  registerBoard(dir, { name: 'alpha', port: 4302, pid: 2, boot })
  registerBoard(dir, { name: 'alpha', port: 4301, pid: 3, boot })
  expect(readBoards(dir, 1, alive)).toEqual([
    { name: 'alpha', port: 4301 },
    { name: 'alpha', port: 4302 },
    { name: 'zeta', port: 4300 },
  ])
})

test('unregisterBoard removes the file only when the pid matches', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1, boot })
  unregisterBoard(dir, 4300, 2)
  expect(existsSync(join(dir, '4300.json'))).toBe(true)
  unregisterBoard(dir, 4300, 1)
  expect(existsSync(join(dir, '4300.json'))).toBe(false)
  unregisterBoard(dir, 4300, 1)
})

test('boardOnPort: the live entry with its root, an older entry without one, and null otherwise', () => {
  registerBoard(dir, { name: 'devboard', port: 20000, pid: 1, boot, root: '/code/devboard' })
  writeFileSync(join(dir, '20002.json'), JSON.stringify({ name: 'old', port: 20002, pid: 3, boot }))
  registerBoard(dir, { name: 'gone', port: 20004, pid: 4, boot })
  expect(boardOnPort(dir, 20000, alive, boot)).toEqual({ name: 'devboard', port: 20000, pid: 1, boot, root: '/code/devboard' })
  expect(boardOnPort(dir, 20002, alive, boot)).toEqual({ name: 'old', port: 20002, pid: 3, boot })
  expect(boardOnPort(dir, 20004, (pid) => pid !== 4, boot)).toBeNull()
  expect(boardOnPort(dir, 20006, alive, boot)).toBeNull()
  expect(readBoards(dir, 1, alive, boot).map((b) => b.name)).toEqual(['devboard', 'gone', 'old'])
})
