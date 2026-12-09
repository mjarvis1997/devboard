// The docs/ folder is an OKF bundle (devboard profile); see docs/index.md and the devboard plugin's docs/okf.md.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { checkBundle, readmeTree } from './okf'

const DOCS = join(import.meta.dir, '../docs')

test('docs/ is a conforming OKF bundle', () => {
  expect(checkBundle(DOCS)).toEqual([])
})

test("the README's docs tree, if it has one, is current (else run: bun test/okf.ts tree)", () => {
  expect(readmeTree(join(import.meta.dir, '../README.md'), DOCS)?.current ?? true).toBe(true)
})
