import { afterEach, expect, test } from 'bun:test'
import { targetLink } from './alerts'

const g = globalThis as { window?: unknown }
const saved = g.window
afterEach(() => {
  g.window = saved
})

test("targetLink: a plan opens under this repo's prefix, a PR or issue at its own URL", () => {
  g.window = { location: { pathname: '/o/r/pets' } }
  expect(targetLink({ kind: 'plan', url: '/plan/7' })).toEqual({ href: '/o/r/plan/7', target: '_blank' })
  expect(targetLink({ kind: 'pr', url: 'https://github.com/o/r/pull/8' })).toEqual({ href: 'https://github.com/o/r/pull/8', target: '_blank' })
  expect(targetLink({ kind: 'issue', url: 'https://github.com/o/r/issues/7' })).toEqual({ href: 'https://github.com/o/r/issues/7', target: '_blank' })
})
