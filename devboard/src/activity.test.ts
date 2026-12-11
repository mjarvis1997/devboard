import { describe, expect, test } from 'bun:test'
import { activityLevel, activityWeeks, prKind, type MergedPr } from './activity'

function pr(headRefName: string, mergedAt: Date): MergedPr {
  return { number: 1, title: 'A PR', url: 'https://github.com/o/r/pull/1', headRefName, mergedAt: mergedAt.toISOString() }
}

describe('prKind', () => {
  test('work, and everything else', () => {
    const at = new Date()
    expect(prKind(pr('claude/plan-88', at), 'claude/')).toBe('other')
    expect(prKind(pr('claude/88-in-app-feedback', at), 'claude/')).toBe('work')
    expect(prKind(pr('claude/devboard-persist-sessions', at), 'claude/')).toBe('other')
    expect(prKind(pr('create-devboard', at), 'claude/')).toBe('other')
  })
})

describe('activityWeeks', () => {
  // Fri 2026-10-02, local time.
  const now = new Date(2026, 9, 2, 12)

  test('Monday-first columns ending in the week of today, 30 days in range', () => {
    const weeks = activityWeeks([], now)
    const days = weeks.flat().filter((d) => d !== null)
    expect(days).toHaveLength(30)
    expect(days[0]?.date).toBe('2026-09-03')
    expect(days.at(-1)?.date).toBe('2026-10-02')
    // 2026-09-03 is a Thursday: Mon-Wed of the first column are padding.
    expect(weeks[0].slice(0, 3)).toEqual([null, null, null])
    // Sat and Sun after today are padding.
    expect(weeks.at(-1)?.slice(5)).toEqual([null, null])
    expect(weeks.every((w) => w.length === 7)).toBe(true)
  })

  test('buckets by local day and drops PRs outside the range', () => {
    const late = pr('claude/plan-1', new Date(2026, 9, 1, 23, 30))
    const early = pr('claude/1-x', new Date(2026, 9, 2, 0, 30))
    const old = pr('main-fix', new Date(2026, 8, 2, 12))
    const days = activityWeeks([late, early, old], now).flat()
    expect(days.find((d) => d?.date === '2026-10-01')?.prs).toEqual([late])
    expect(days.find((d) => d?.date === '2026-10-02')?.prs).toEqual([early])
    expect(days.reduce((n, d) => n + (d?.prs.length ?? 0), 0)).toBe(2)
  })

  test('today on a Sunday fills the last column', () => {
    const weeks = activityWeeks([], new Date(2026, 9, 4, 9))
    expect(weeks.at(-1)?.[6]?.date).toBe('2026-10-04')
  })
})

describe('activityLevel', () => {
  test('fixed steps', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(activityLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4])
  })
})
