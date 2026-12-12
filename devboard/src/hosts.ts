// The seams devboard reaches issues and code through, and the configured implementations. See docs/devboard.md#trackers-and-code-hosts.
import type { MergedPr } from './activity'
import { config } from './config'
import { GitHubClient } from './github/gh'
import { GitHubCodeHost } from './github/code'
import { GitHubIssueTracker } from './github/issues'
import type { IssueId } from './issueId'
import type { ActionName } from './kinds'
import type { Issue, Pull } from './stage'
import type { RateLimit } from './types'

export type HostErrorReason = 'unauthenticated' | 'not-found' | 'unsupported' | 'rate-limited' | 'failed'

export class HostError extends Error {
  constructor(
    readonly reason: HostErrorReason,
    message: string,
    // For rate-limited: when the budget resets (ms since the epoch).
    readonly retryAt?: number,
  ) {
    super(message)
  }
}

export interface IssueTracker {
  kind: string
  actions: ReadonlySet<ActionName>
  // Open issues plus recently closed ones.
  listIssues(): Promise<Issue[]>
  // Each present exactly when its action is in actions.
  move?(id: IssueId, to: { field: string; option: string }): Promise<void>
  comment?(id: IssueId, body: string): Promise<void>
  assign?(id: IssueId, login: string): Promise<void>
  // The issue's state on the board (GitHub: its Status), for devboard status; null when it has none.
  state?(id: IssueId): Promise<string | null>
}

export interface CodeHost {
  kind: string
  // Open and recent PRs whose branch starts with prefix.
  listWorkPulls(prefix: string): Promise<Pull[]>
  // Every PR merged on or after since (a UTC YYYY-MM-DD).
  listMerged(since: string): Promise<MergedPr[]>
  // The API budget as of the last list call, for the board header.
  budget?(): RateLimit | null
}

let hosts: { issues: IssueTracker; code: CodeHost } | null = null

function build() {
  // Both are GitHub for now, and share one client so a poll stays one request.
  const client = new GitHubClient()
  return { issues: new GitHubIssueTracker(config().issues, client), code: new GitHubCodeHost(client) }
}

export const issueTracker = (): IssueTracker => (hosts ??= build()).issues
export const codeHost = (): CodeHost => (hosts ??= build()).code

// Tests only: use these instead of the configured ones; null rebuilds from the config.
export function setHosts(h: { issues: IssueTracker; code: CodeHost } | null) {
  hosts = h
}
