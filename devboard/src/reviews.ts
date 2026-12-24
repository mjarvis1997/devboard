// The automatic reviews the board has started, for autoReview "once" (docs/profiles.md); best-effort, like the sessions registry.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { IssueId } from './issueId'
import type { AutoReview } from './profiles'

export interface ReviewRecord {
  issue: IssueId
  pr: number
  at: string
}

// once: a work PR's first ready only, so a Re-work of the same PR is not reviewed again; always: every ready.
export function shouldAutoReview(mode: AutoReview, record: ReviewRecord[], issue: IssueId, pr: number): boolean {
  if (mode === 'off') return false
  if (mode === 'always') return true
  return !record.some((r) => r.issue === issue && r.pr === pr)
}

export function readReviews(file: string): ReviewRecord[] {
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    return Array.isArray(raw) ? raw.filter((r) => typeof r?.issue === 'string' && typeof r?.pr === 'number') : []
  } catch {
    return []
  }
}

export function writeReviews(file: string, record: ReviewRecord[]) {
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(record))
  } catch {
    // A lost record only means once may review a PR a second time.
  }
}
