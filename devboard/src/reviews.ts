// The automatic reviews the board has started, for autoReview "once" (docs/configuration.md#profiles); best-effort, like the sessions registry.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { issueRef, type IssueId } from './issueId'
import type { Check } from './launch'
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

// What onWorkReady reads and does, injected so tests run it without a board.
export interface WorkReadyDeps {
  // Throws on an unreadable profiles file.
  mode(): AutoReview
  // A GitHub poll that starts after the PR was marked ready.
  poll(): Promise<void>
  workPr(issue: IssueId): { number: number } | null
  check(issue: IssueId): Promise<Check>
  // Launches the review; resolves once the harness has started or failed.
  run(issue: IssueId): Promise<{ ok: true } | { ok: false; error: string }>
  read(): ReviewRecord[]
  write(record: ReviewRecord[]): void
  log(line: string): void
  now(): Date
}

const without = (record: ReviewRecord[], issue: IssueId, pr: number) => record.filter((r) => !(r.issue === issue && r.pr === pr))

// The board's answer to work-ready: the profile's autoReview (docs/server.md#moments). Returns the line for track, or null with autoReview off.
// It answers once it has decided; the launch goes on in the background, and one that fails takes its record back out.
export async function onWorkReady(issue: IssueId, deps: WorkReadyDeps): Promise<string | null> {
  const ref = issueRef(issue)
  let mode: AutoReview
  try {
    mode = deps.mode()
  } catch (e) {
    const line = `autoReview not read (${e instanceof Error ? e.message : String(e)}); no review started for ${ref}`
    deps.log(line)
    return line
  }
  if (mode === 'off') return null
  await deps.poll()
  const pr = deps.workPr(issue)
  if (pr && !shouldAutoReview(mode, deps.read(), issue, pr.number)) return `${ref} already reviewed once on PR #${pr.number} (autoReview once); no review started`
  const check = await deps.check(issue)
  if (!check.ok) return `${check.reason}; no review started`
  if (!pr) return `${ref} has no work PR; no review started`
  // Read again: another issue's work-ready may have written while this one waited on the check.
  deps.write([...without(deps.read(), issue, pr.number), { issue, pr: pr.number, at: deps.now().toISOString() }])
  void deps.run(issue).then((r) => {
    if (r.ok) return
    deps.log(`automatic review of ${ref} failed to start: ${r.error}`)
    // So once tries again on the next ready.
    deps.write(without(deps.read(), issue, pr.number))
  })
  return `${ref} review started (autoReview ${mode})`
}
