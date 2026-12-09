import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import {
  APPROACH_MARKER,
  hasApproachMarker,
  isStatus,
  parsePlanBranch,
  parseStepComment,
  parseWorkBranch,
  planBranch,
  slugify,
  STATUS,
  stepComment,
  workBranch,
} from './traces'

describe('branches', () => {
  test('plan branches round-trip', () => {
    for (const n of [1, 42, 1234]) expect(parsePlanBranch(planBranch(n))).toBe(n)
    expect(parsePlanBranch('claude/42-plan')).toBeNull()
    expect(parsePlanBranch('claude/plan-42-x')).toBeNull()
  })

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

  test('plan and work branches never parse as each other', () => {
    expect(parseWorkBranch(planBranch(42))).toBeNull()
    expect(parsePlanBranch(workBranch(42, 'plan'))).toBeNull()
  })
})

describe('step comments', () => {
  test('round-trip, with multi-digit counts and a body', () => {
    expect(parseStepComment(stepComment(1, 3, 'First'))).toEqual({ done: 1, total: 3, title: 'First' })
    const text = stepComment(12, 15, 'Twelfth step', 'Changed things.\n\nVerified.')
    expect(text).toBe('Step 12/15 done: Twelfth step\n\nChanged things.\n\nVerified.')
    expect(parseStepComment(text)).toEqual({ done: 12, total: 15, title: 'Twelfth step' })
  })

  test('older comments without a title still count; others do not', () => {
    expect(parseStepComment('Step 2/3 done')).toEqual({ done: 2, total: 3, title: null })
    expect(parseStepComment('looks good; Step 2/3 done')).toBeNull()
  })
})

describe('approach marker and status', () => {
  test('the marker is found wherever the body puts it', () => {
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
  expect(src).not.toMatch(/'claude\/|Step \d+\/\d+ done|Choose an approach|'In Progress'|'To Do'|'In Review'/)
  for (const f of ['planBranch(', 'workBranch(', 'stepComment(', 'APPROACH_MARKER', 'STATUS.']) expect(src).toContain(f)
})
