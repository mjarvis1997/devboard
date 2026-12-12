// What is waiting on you, for the board's strip and the cat room's whiteboard. Keep this file free of Bun/Node imports.
import type { IssueId } from './issueId'
import { planPath } from './traces'
import type { BoardIssue, PrRef, Session, Snapshot } from './types'

interface Row {
  key: string
  issue: IssueId | null
  title: string | null
  // Your sessions are yours; a review belongs to the issue's first assignee.
  owner: string | null
  why: string
}

// A plan review links the plan page when this machine has the plan; a work review its PR.
export type WaitingRow = (Row & { kind: 'session'; session: Session }) | (Row & { kind: 'review'; pr: PrRef | null; plan: string | null })

// Your devboard ran the session, so it is yours; the issue's first assignee stands in when your login is unknown.
export function sessionOwner(board: Snapshot, issue: BoardIssue | undefined): string | null {
  return board.login ?? issue?.assignees[0]?.login ?? null
}

export function reviewOwner(issue: BoardIssue | undefined): string | null {
  return issue?.assignees[0]?.login ?? null
}

// Waiting sessions first, then plan and work reviews.
export function waitingRows(board: Snapshot): WaitingRow[] {
  const rows: WaitingRow[] = []
  for (const s of board.sessions) {
    if (s.state !== 'waiting') continue
    const issue = board.issues.find((i) => i.id === s.issue)
    const why = s.waitingOn === 'question' ? 'question' : 'permission prompt'
    rows.push({ kind: 'session', key: s.name, issue: s.issue, title: issue?.title ?? null, owner: sessionOwner(board, issue), why, session: s })
  }
  for (const i of board.issues) {
    if (!i.waitingOnHuman) continue
    const pr = i.stage === 'work_review' ? i.workPr : null
    const plan = i.stage === 'plan_review' && i.hasPlan ? planPath(i.id) : null
    let why = i.stage === 'plan_review' ? 'plan ready' : 'work review'
    if (i.needsApproachChoice) why += ': choose an approach'
    if (i.changesRequested) why += ': changes requested, re-work'
    if (i.mergeConflict) why += ': merge conflict'
    rows.push({ kind: 'review', key: `issue-${i.id}`, issue: i.id, title: i.title, owner: reviewOwner(i), why, pr, plan })
  }
  return rows
}

export interface OwnerGroup {
  owner: string | null
  rows: WaitingRow[]
}

// You first, then other devs alphabetically, unclaimed last; rows keep their order within a group.
export function groupByOwner(rows: WaitingRow[], login: string | null): OwnerGroup[] {
  const owners = [...new Set(rows.map((r) => r.owner))].sort((a, b) => {
    if (a === b) return 0
    if (a === null || b === login) return 1
    if (b === null || a === login) return -1
    return a.localeCompare(b)
  })
  return owners.map((owner) => ({ owner, rows: rows.filter((r) => r.owner === owner) }))
}

export function ownerAvatars(board: Snapshot): Map<string, string> {
  const avatars = new Map<string, string>()
  for (const i of board.issues) for (const a of i.assignees) avatars.set(a.login, a.avatarUrl)
  return avatars
}
