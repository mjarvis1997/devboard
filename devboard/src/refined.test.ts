import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { plansDir } from './plans'
import { isRefined, markRefined, refinedDir } from './refined'

describe('refinedDir', () => {
  const origin = () => 'git@github.com:o/r.git'
  test('keyed like the plan folder, under refined/', () => {
    expect(refinedDir('/x/c', { DEVBOARD_HOME: '/data' }, '/home/me', origin)).toBe('/data/refined/o/r')
    expect(refinedDir('/x/c', {}, '/home/me', () => null)).toBe('/home/me/.devboard/refined/local/c')
    expect(refinedDir('/x/c', {}, '/home/me', origin).replace('/refined/', '/plans/')).toBe(plansDir('/x/c', {}, '/home/me', origin))
  })
})

describe('markRefined and isRefined', () => {
  let tmp = ''
  afterEach(() => {
    if (tmp) rmSync(tmp, { recursive: true, force: true })
  })
  test('unmarked is false; marking creates the folder and makes it true', () => {
    tmp = mkdtempSync(join(tmpdir(), 'devboard-refined-'))
    const dir = join(tmp, 'refined', 'o', 'r')
    expect(isRefined(dir, '7')).toBe(false)
    markRefined(dir, '7')
    expect(isRefined(dir, '7')).toBe(true)
    expect(isRefined(dir, '8')).toBe(false)
    markRefined(dir, '7')
    expect(isRefined(dir, '7')).toBe(true)
  })
})
