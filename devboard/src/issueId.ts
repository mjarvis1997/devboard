// An issue's identifier: a GitHub number (`38`) or a tracker key (`ENG-45`), always a string. Shared with the page, so no
// Bun/Node imports. The shape keeps it safe in tmux session names, paths, and URLs, and parseable out of `<prefix><id>-<slug>`.

export type IssueId = string

// No leading zeros, so `038` cannot name a second plan file for #38. bin/devboard-launch.sh repeats this pattern.
export const ISSUE_ID_SOURCE = '[1-9]\\d*|[A-Za-z][A-Za-z0-9_]*-\\d+'

const ISSUE_ID = new RegExp(`^(?:${ISSUE_ID_SOURCE})$`)

export function isIssueId(s: unknown): s is IssueId {
  return typeof s === 'string' && ISSUE_ID.test(s)
}

function isNumeric(id: IssueId): boolean {
  return /^\d+$/.test(id)
}

// How the page names an issue: `#38` for a GitHub number, the bare key otherwise.
export function issueRef(id: IssueId): string {
  return isNumeric(id) ? `#${id}` : id
}

// A number seeding per-issue looks; a numeric id hashes to itself so GitHub issues keep their cats.
export function issueHash(id: IssueId): number {
  if (isNumeric(id)) return Number(id)
  // FNV-1a.
  let h = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}
