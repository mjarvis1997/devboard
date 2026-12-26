import { expect, test } from 'bun:test'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { joinedFile, readJoined, writeJoined } from './joined'

test('joinedFile: per port, under DEVBOARD_HOME', () => {
  expect(joinedFile(20000, { DEVBOARD_HOME: '/d' }, '/h')).toBe('/d/joined/20000.json')
  expect(joinedFile(20001, {}, '/h')).toBe('/h/.devboard/joined/20001.json')
})

test('write then read round-trips, leaving no temp file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'devboard-joined-'))
  const file = join(dir, 'joined', '20000.json')
  writeJoined(file, { repos: [{ key: 'o/a', root: '/c/a' }, { key: 'o/b', root: '/c/b' }], last: 'o/b' })
  expect(readJoined(file)).toEqual({ repos: [{ key: 'o/a', root: '/c/a' }, { key: 'o/b', root: '/c/b' }], last: 'o/b' })
  expect(readdirSync(join(dir, 'joined'))).toEqual(['20000.json'])
})

test('a missing or bad file reads as empty; bad rows and a last not in the list are dropped', () => {
  const dir = mkdtempSync(join(tmpdir(), 'devboard-joined-'))
  expect(readJoined(join(dir, 'none.json'))).toEqual({ repos: [], last: null })
  const file = join(dir, 'x.json')
  writeFileSync(file, '{ nope')
  expect(readJoined(file)).toEqual({ repos: [], last: null })
  writeFileSync(file, JSON.stringify({ repos: [{ key: 'o/a', root: '/c/a' }, { key: 3 }, null], last: 'o/z' }))
  expect(readJoined(file)).toEqual({ repos: [{ key: 'o/a', root: '/c/a' }], last: null })
})
