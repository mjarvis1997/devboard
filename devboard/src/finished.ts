// Whether a session's skill has done its job (shared by both devboard pages). Keep this file free of Bun/Node imports.
import type { BoardIssue, ScoutReport, Session, Stage } from './types'

// Stages that mean a plan or work skill has done its job; its idle session can be closed.
export const PLAN_DONE: Stage[] = ['plan_review', 'working', 'work_review', 'done']
export const WORK_DONE: Stage[] = ['work_review', 'done']

// The live session that launching `verb` on the issue would clash with: a plan and a work session both edit the plan
// file. An idle plan session has written its plan, so work can start beside it.
export function planClash(verb: string, issue: number, live: Session[]): Session | undefined {
  const on = live.filter((s) => s.issue === issue && s.state !== 'ended')
  if (verb === 'plan') return on.find((s) => s.verb === 'work')
  if (verb === 'work') return on.find((s) => s.verb === 'plan' && s.state !== 'idle')
  return undefined
}

// `issue` is the session's issue on the board; `reports` the open scout reports (Snapshot.scoutReports).
export function finished(s: Session, issue: BoardIssue | undefined, reports: ScoutReport[]): boolean {
  if (s.state !== 'idle') return false
  switch (s.verb) {
    case 'plan':
      return !!issue && PLAN_DONE.includes(issue.stage)
    case 'work':
      return !!issue && WORK_DONE.includes(issue.stage)
    // Closed (split or not planned), or the issue changed since the session started (body rewritten or questions asked).
    case 'refine':
      return !!issue && (issue.stage === 'done' || Date.parse(issue.updatedAt) > Date.parse(s.startedAt))
    // Promote closes its report, which then leaves the open list.
    case 'promote':
      return !reports.some((r) => r.number === s.issue)
    case 'scout':
      return reports.some((r) => Date.parse(r.createdAt) > Date.parse(s.startedAt))
    default:
      return false
  }
}
