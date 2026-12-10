import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import {
  APPROACH_MARKER,
  hasApproachMarker,
  isStatus,
  parseWorkBranch,
  planPath,
  slugify,
  STATUS,
  workBranch,
} from './traces'

describe('branches', () => {
  test('work branches round-trip, with odd titles slugged', () => {
    expect(workBranch(252, 'Extract devboard')).toBe('claude/252-extract-devboard')
    expect(workBranch(7, '  Fix: "upload" path (iOS) — again!  ')).toBe('claude/7-fix-upload-path-ios-again')
    const long = workBranch(9, 'a very long title that keeps going well past the forty character limit')
    expect(parseWorkBranch(long)?.slug.length).toBeLessThanOrEqual(40)
    expect(long.endsWith('-')).toBe(false)
    for (const [n, title] of [[1, 'x'], [42, 'Extract devboard'], [1234, 'Ünïcode & symbols']] as const) {
      expect(parseWorkBranch(workBranch(n, title))).toEqual({ issue: n, slug: slugify(title) })
    }
    expect(() => workBranch(1, '!!!')).toThrow()
  })

  test('the plan page path', () => {
    expect(planPath(42)).toBe('/plan/42')
  })
})

describe('approach marker and status', () => {
  test('the marker is found wherever the plan puts it', () => {
    expect(hasApproachMarker(`- **${APPROACH_MARKER}**: see Decisions`)).toBe(true)
    expect(hasApproachMarker('Choose an approach')).toBe(false)
  })

  test('only the known Status values', () => {
    expect(Object.values(STATUS).every(isStatus)).toBe(true)
    expect(isStatus('Done')).toBe(false)
  })
})

test("stage.test.ts builds its fixtures with the formatters, so a format change fails both", () => {
  const src = readFileSync(new URL('./stage.test.ts', import.meta.url), 'utf8')
  expect(src).not.toMatch(/'claude\/|Choose an approach|'In Progress'|'To Do'|'In Review'/)
  for (const f of ['workBranch(', 'STATUS.']) expect(src).toContain(f)
})
