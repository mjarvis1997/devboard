// Whether a session's skill has done its job (shared by both devboard pages). Keep this file free of Bun/Node imports.
import type { BoardIssue, ScoutReport, Session, Stage } from './types'

// Stages that mean a plan or work skill has done its job; its idle session can be closed.
export const PLAN_DONE: Stage[] = ['plan_review', 'working', 'work_review', 'done']
export const WORK_DONE: Stage[] = ['work_review', 'done']

// `issue` is the session's issue on the board; `reports` the open scout reports (Snapshot.scoutReports).
export function finished(s: Session, issue: BoardIssue | undefined, reports: ScoutReport[]): boolean {
  if (s.state !== 'idle') return false
  switch (s.verb) {
    case 'plan':
      return !!issue && PLAN_DONE.includes(issue.stage)
    case 'work':
      return !!issue && WORK_DONE.includes(issue.stage)
    // Refined to To Do, split or closed, or already further along.
    case 'refine':
      return !!issue && issue.stage !== 'backlog'
    // Promote closes its report, which then leaves the open list.
    case 'promote':
      return !reports.some((r) => r.number === s.issue)
    case 'scout':
      return reports.some((r) => Date.parse(r.createdAt) > Date.parse(s.startedAt))
    default:
      return false
  }
}
