import { afterEach, beforeEach, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { boardsDir, readBoards, registerBoard, unregisterBoard } from './boards'

let dir: string
const alive = () => true

beforeEach(() => {
  dir = join(mkdtempSync(join(tmpdir(), 'boards-')), 'devboard-boards')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

test('boardsDir sits under TMPDIR, falling back to /tmp', () => {
  expect(boardsDir({ TMPDIR: '/var/tmp/' })).toBe('/var/tmp/devboard-boards')
  expect(boardsDir({})).toBe('/tmp/devboard-boards')
})

test('a registered board is listed from another port', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1 })
  expect(readBoards(dir, 4301, alive)).toEqual([{ name: 'devboard', port: 4300 }])
})

test("a board's own port is left out", () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1 })
  expect(readBoards(dir, 4300, alive)).toEqual([])
})

test('a dead pid is dropped and its file deleted', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1 })
  registerBoard(dir, { name: 'other', port: 4301, pid: 2 })
  expect(readBoards(dir, 4302, (pid) => pid !== 1)).toEqual([{ name: 'other', port: 4301 }])
  expect(existsSync(join(dir, '4300.json'))).toBe(false)
  expect(existsSync(join(dir, '4301.json'))).toBe(true)
})

test('a garbage file is skipped and kept', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1 })
  writeFileSync(join(dir, '4301.json'), '{not json')
  writeFileSync(join(dir, '4302.json'), JSON.stringify({ name: 'x', port: 'no', pid: 3 }))
  writeFileSync(join(dir, '4303.json'), JSON.stringify({ name: 'x', port: 4303 }))
  expect(readBoards(dir, 1, alive)).toEqual([{ name: 'devboard', port: 4300 }])
  for (const port of [4301, 4302, 4303]) expect(existsSync(join(dir, `${port}.json`))).toBe(true)
})

test('a missing directory reads as no boards', () => {
  expect(readBoards(dir, 4300, alive)).toEqual([])
})

test('entries are sorted by name, then port', () => {
  registerBoard(dir, { name: 'zeta', port: 4300, pid: 1 })
  registerBoard(dir, { name: 'alpha', port: 4302, pid: 2 })
  registerBoard(dir, { name: 'alpha', port: 4301, pid: 3 })
  expect(readBoards(dir, 1, alive)).toEqual([
    { name: 'alpha', port: 4301 },
    { name: 'alpha', port: 4302 },
    { name: 'zeta', port: 4300 },
  ])
})

test('unregisterBoard removes the file only when the pid matches', () => {
  registerBoard(dir, { name: 'devboard', port: 4300, pid: 1 })
  unregisterBoard(dir, 4300, 2)
  expect(existsSync(join(dir, '4300.json'))).toBe(true)
  unregisterBoard(dir, 4300, 1)
  expect(existsSync(join(dir, '4300.json'))).toBe(false)
  unregisterBoard(dir, 4300, 1)
})
