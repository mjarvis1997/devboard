import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import {
  APPROACH_MARKER,
  hasApproachMarker,
  isStatus,
  parseWorkBranch,
  planPath,
  sessionWorktree,
  slugify,
  STATUS,
  workBranch,
  workWorktree,
  workWorktrees,
} from './traces'

describe('branches', () => {
  const P = 'claude/'
  test('work branches round-trip, with odd titles slugged', () => {
    expect(workBranch('252', 'Extract devboard', P)).toBe('claude/252-extract-devboard')
    expect(workBranch('7', '  Fix: "upload" path (iOS) — again!  ', P)).toBe('claude/7-fix-upload-path-ios-again')
    const long = workBranch('9', 'a very long title that keeps going well past the forty character limit', P)
    expect(parseWorkBranch(long, P)?.slug.length).toBeLessThanOrEqual(40)
    expect(long.endsWith('-')).toBe(false)
    for (const [n, title] of [['1', 'x'], ['42', 'Extract devboard'], ['1234', 'Ünïcode & symbols'], ['ENG-45', 'Fix login']] as const) {
      expect(parseWorkBranch(workBranch(n, title, P), P)).toEqual({ issue: n, slug: slugify(title) })
    }
    expect(() => workBranch('1', '!!!', P)).toThrow()
  })

  test('other prefixes are used as written, and matched literally', () => {
    for (const prefix of ['feature/', 'dev-', 'a.b/']) {
      expect(parseWorkBranch(workBranch('24', 'A ticket', prefix), prefix)).toEqual({ issue: '24', slug: 'a-ticket' })
    }
    expect(workBranch('24', 'A ticket', 'dev-')).toBe('dev-24-a-ticket')
    expect(parseWorkBranch('axb/24-x', 'a.b/')).toBeNull()
    expect(parseWorkBranch('claude/24-x', 'feature/')).toBeNull()
  })

  test('a tracker key parses out of the branch, and a numeric id still stops at its first dash', () => {
    expect(workBranch('ENG-45', 'Fix login', P)).toBe('claude/ENG-45-fix-login')
    expect(parseWorkBranch('claude/ENG-45-fix-login', P)).toEqual({ issue: 'ENG-45', slug: 'fix-login' })
    expect(parseWorkBranch('claude/12-34-foo', P)).toEqual({ issue: '12', slug: '34-foo' })
    expect(parseWorkBranch('claude/038-x', P)).toBeNull()
  })

  test('the plan page path', () => {
    expect(planPath('42')).toBe('/plan/42')
    expect(planPath('ENG-45')).toBe('/plan/ENG-45')
  })
})

describe('session worktrees', () => {
  test('live under .devboard/worktrees/, and the work one is read in the old folder too', () => {
    expect(sessionWorktree('plan-12')).toBe('.devboard/worktrees/plan-12')
    expect(sessionWorktree('review-12')).toBe('.devboard/worktrees/review-12')
    expect(sessionWorktree('no-plan-fix-typo')).toBe('.devboard/worktrees/no-plan-fix-typo')
    expect(workWorktree('ENG-45')).toBe('.devboard/worktrees/work-ENG-45')
    expect(workWorktrees('7')).toEqual(['.devboard/worktrees/work-7', '.claude/worktrees/work-7'])
  })

  test('other names are refused, so nothing lands outside the folder', () => {
    for (const bad of ['../x', 'work-1/../../x', 'work-..', 'scout-3', 'work-', 'plan-a b', '/tmp/work-1']) {
      expect(() => sessionWorktree(bad)).toThrow('not a session worktree name')
    }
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
  expect(src).toContain('workBranch(')
})
