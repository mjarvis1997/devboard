// The activity heatmap: merged PRs bucketed into local days over the last 30. Shared with the
// page (web/), so no Bun/Node imports. See docs/devboard.md.
import { parsePlanBranch, parseWorkBranch } from './traces'

export const ACTIVITY_DAYS = 30

export interface MergedPr {
  number: number
  title: string
  url: string
  headRefName: string
  mergedAt: string
}

export type PrKind = 'plan' | 'work' | 'other'

export interface ActivityDay {
  // Local YYYY-MM-DD.
  date: string
  prs: MergedPr[]
}

export function prKind(pr: MergedPr): PrKind {
  if (parsePlanBranch(pr.headRefName) !== null) return 'plan'
  if (parseWorkBranch(pr.headRefName)) return 'work'
  return 'other'
}

export function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// One column per week (Monday first), the last holding today; null pads the days outside the range.
export function activityWeeks(prs: MergedPr[], now: Date, days = ACTIVITY_DAYS): (ActivityDay | null)[][] {
  const byDate = new Map<string, MergedPr[]>()
  for (const pr of prs) {
    const key = localDate(new Date(pr.mergedAt))
    byDate.set(key, [...(byDate.get(key) ?? []), pr])
  }
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))
  // Back up to that week's Monday.
  const day = new Date(first.getFullYear(), first.getMonth(), first.getDate() - ((first.getDay() + 6) % 7))
  const today = localDate(now)
  const weeks: (ActivityDay | null)[][] = []
  for (;;) {
    const week: (ActivityDay | null)[] = []
    for (let i = 0; i < 7; i++) {
      const date = localDate(day)
      week.push(day < first || date > today ? null : { date, prs: byDate.get(date) ?? [] })
      day.setDate(day.getDate() + 1)
    }
    weeks.push(week)
    if (localDate(day) > today) return weeks
  }
}

// Fixed steps rather than relative to the busiest day, so a quiet month reads as quiet.
export function activityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count === 0) return 0
  if (count === 1) return 1
  if (count <= 3) return 2
  if (count <= 5) return 3
  return 4
}
