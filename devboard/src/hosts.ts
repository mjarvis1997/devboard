// The seams devboard reaches issues and code through, and the configured implementations. See docs/trackers.md.
import type { MergedPr } from './activity'
import { config, repoRoot, type Config } from './config'
import { GitHubClient, ghIn } from './github/gh'
import { GitHubCodeHost } from './github/code'
import { GitHubIssueTracker } from './github/issues'
import type { IssueId } from './issueId'
import type { ActionName, CodeActionName } from './kinds'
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

// One doctor line; doctor.ts groups them into Required and Optional.
export type DoctorLine = { name: string; status: 'ok' | 'fail' | 'skip' | 'info'; detail?: string; fix?: string; hint?: string }

export interface DoctorContext {
  env: Record<string, string | undefined>
  // Runs a command in the root; never throws.
  run: (cmd: string[]) => Promise<{ code: number; stdout: string }>
  branchPrefix: string
  // The profile's committer identity checked against the account the token is.
  committer: (login: string) => DoctorLine[]
  // How to run doctor authenticated, for the skip line.
  notAuthenticated: string
  // Every move target the config's tracker names, for the tracker's check that each exists.
  moves: { moment: string; field: string; option: string }[]
}

// The account and repo the code host's checks found, for the tracker's own checks; absent when they could not run.
export interface HostAccount {
  login: string
  // owner/name
  repo: string
}

export interface Comment {
  author: string
  body: string
  createdAt: string
}

// One issue as devboard issue view prints it: tracker-neutral keys, assignees as logins.
export interface IssueView {
  id: IssueId
  title: string
  body: string
  url: string
  state: 'open' | 'closed'
  labels: string[]
  assignees: string[]
  comments: Comment[]
}

export type CloseReason = 'completed' | 'not-planned'

export interface IssueTracker {
  kind: string
  actions: ReadonlySet<ActionName>
  // Open issues plus recently closed ones.
  listIssues(): Promise<Issue[]>
  view(id: IssueId): Promise<IssueView>
  // The account the token is, for devboard auth.
  whoami(): Promise<string>
  // Each present exactly when its action is in actions.
  move?(id: IssueId, to: { field: string; option: string }): Promise<void>
  comment?(id: IssueId, body: string): Promise<void>
  assign?(id: IssueId, login: string): Promise<void>
  create?(issue: { title: string; body: string; label?: string }): Promise<{ id: IssueId; url: string }>
  edit?(id: IssueId, change: { body: string }): Promise<void>
  close?(id: IssueId, reason: CloseReason): Promise<void>
  labels?(): Promise<string[]>
  // The issue's state on the board (GitHub: its Status), for devboard status; null when it has none.
  state?(id: IssueId): Promise<string | null>
  // The board's single-select fields and their options, for setup's tracker mapping; a read, not an action.
  states?(): Promise<Record<string, string[]>>
  // Its own required doctor lines (GitHub: the project board), run only when the code host's checks found the account.
  doctor?(ctx: DoctorContext, account: HostAccount): Promise<DoctorLine[]>
}

// A work PR as devboard pr find prints it; number is host-opaque, passed back as <pr>.
export interface WorkPull {
  number: string
  url: string
  state: 'open' | 'closed' | 'merged'
  draft: boolean
  branch: string
}

// A PR's review feedback: conversation comments, reviews, and inline comments, as devboard pr feedback prints it.
export interface Feedback {
  comments: Comment[]
  reviews: { author: string; state: string; body: string; submittedAt: string }[]
  inline: { id: string; author: string; path: string; line: number | null; body: string; createdAt: string; inReplyTo?: string }[]
}

// One inline comment of a review, on a line in the PR's diff; startLine makes it span startLine..line.
export interface ReviewComment {
  path: string
  line: number
  side?: 'LEFT' | 'RIGHT'
  startLine?: number
  body: string
}

export interface CodeHost {
  kind: string
  actions: ReadonlySet<CodeActionName>
  // The newest PR whose branch starts with <prefix><id>-, open only with open; null when there is none.
  findWorkPull(prefix: string, id: IssueId, opts: { open: boolean }): Promise<WorkPull | null>
  feedback(pr: string): Promise<Feedback>
  // The account the token is, for devboard auth.
  whoami(): Promise<string>
  // Each present exactly when its action is in actions.
  createPull?(pull: { head: string; base: string; title: string; body: string; draft: boolean }): Promise<{ id: string; url: string }>
  setDraft?(pr: string, draft: boolean): Promise<void>
  editPull?(pr: string, change: { body: string }): Promise<void>
  commentPull?(pr: string, body: string): Promise<void>
  replyInline?(pr: string, commentId: string, body: string): Promise<void>
  // A comment review (never an approval or a change request): a summary and inline comments.
  reviewPull?(pr: string, review: { body: string; comments: ReviewComment[] }): Promise<void>
  // Open and recent PRs whose branch starts with prefix.
  listWorkPulls(prefix: string): Promise<Pull[]>
  // Every PR merged on or after since (a UTC YYYY-MM-DD).
  listMerged(since: string): Promise<MergedPr[]>
  // The API budget as of the last list call, for the board header.
  budget?(): RateLimit | null
  // Identity, committer, and repo access (required), and repo-settings suggestions (optional).
  doctor(ctx: DoctorContext): Promise<{ required: DoctorLine[]; optional: DoctorLine[]; account?: HostAccount }>
  // The dev's own login, apart from the profile's token, when the machine has one; null when not.
  devLogin?(): Promise<string | null>
  // rc's launch check: the lines to print when the token can't reach the repo at root; [] when it can or the check can't run.
  launchAccess(root: string, token: () => string | null): Promise<string[]>
}

let hosts: { issues: IssueTracker; code: CodeHost } | null = null

// Both are GitHub for now, and share one client so a poll stays one request.
export function hostsFor(c: Pick<Config, 'issues' | 'code'>, root: string): { issues: IssueTracker; code: CodeHost } {
  const client = new GitHubClient(ghIn(root))
  return { issues: new GitHubIssueTracker(c.issues, client), code: new GitHubCodeHost(client) }
}

// The CLI's, for the checkout it runs in.
export const issueTracker = (): IssueTracker => (hosts ??= hostsFor(config(), repoRoot())).issues
export const codeHost = (): CodeHost => (hosts ??= hostsFor(config(), repoRoot())).code

// Tests only: use these instead of the configured ones; null rebuilds from the config.
export function setHosts(h: { issues: IssueTracker; code: CodeHost } | null) {
  hosts = h
}
