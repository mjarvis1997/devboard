// `gh` for the GitHub tracker and code host, run with the profile's GH_TOKEN (devboard start). See docs/trackers.md.
import { runOk } from '../exec'
import { HostError } from '../hosts'
import type { Issue, Pull } from '../stage'
import type { RateLimit } from '../types'

const QUERY_FILE = new URL('./pipeline.graphql', import.meta.url).pathname

export type Gh = (args: string[]) => Promise<string>

export const gh: Gh = (args) => runOk(['gh', ...args])

interface RawIssue {
  number: number
  title: string
  url: string
  state: 'OPEN' | 'CLOSED'
  createdAt: string
  closedAt: string | null
  updatedAt: string
  comments: { totalCount: number }
  labels: { nodes: Issue['labels'] }
  assignees: { nodes: Issue['assignees'] }
}

function toIssue(raw: RawIssue): Issue {
  return {
    number: raw.number,
    title: raw.title,
    url: raw.url,
    state: raw.state,
    createdAt: raw.createdAt,
    closedAt: raw.closedAt,
    updatedAt: raw.updatedAt,
    commentCount: raw.comments.totalCount,
    labels: raw.labels.nodes,
    assignees: raw.assignees.nodes,
  }
}

export interface Pipeline {
  issues: Issue[]
  prs: Pull[]
  rateLimit: RateLimit
}

// One per process: the repo lookup, and the poll's one GraphQL request shared by the tracker and the code host.
export class GitHubClient {
  private repo: Promise<{ owner: string; name: string }> | null = null
  private inFlight: Promise<Pipeline> | null = null
  lastRateLimit: RateLimit | null = null

  constructor(readonly run: Gh = gh) {}

  // Every gh failure as a HostError, so callers never see gh's own wording.
  async call(args: string[]): Promise<string> {
    try {
      return await this.run(args)
    } catch (e) {
      throw await this.toHostError(e)
    }
  }

  repoName() {
    this.repo ??= this.call(['repo', 'view', '--json', 'owner,name']).then((out) => {
      const { owner, name } = JSON.parse(out)
      return { owner: owner.login as string, name: name as string }
    })
    // Retry the lookup next time rather than caching a failure.
    this.repo.catch(() => {
      this.repo = null
    })
    return this.repo
  }

  // Callers within one poll share the request in flight; the next poll makes a new one.
  pipeline(): Promise<Pipeline> {
    this.inFlight ??= this.fetchPipeline().finally(() => {
      this.inFlight = null
    })
    return this.inFlight
  }

  private async fetchPipeline(): Promise<Pipeline> {
    const { owner, name } = await this.repoName()
    const out = await this.call(['api', 'graphql', '-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `query=@${QUERY_FILE}`])
    const { data, errors } = JSON.parse(out)
    if (errors?.length) throw await this.toHostError(new Error(errors.map((e: { message: string }) => e.message).join('; ')))
    const r = data.repository
    const issues = [...(r.open.nodes as RawIssue[]), ...(r.closed.nodes as RawIssue[])].map(toIssue)
    this.lastRateLimit = data.rateLimit
    return { issues, prs: r.pullRequests.nodes as Pull[], rateLimit: data.rateLimit }
  }

  // rate-limited (with when it resets) when the budget is spent, unauthenticated on an auth failure, else failed.
  private async toHostError(e: unknown): Promise<HostError> {
    if (e instanceof HostError) return e
    const message = e instanceof Error ? e.message : String(e)
    // gh rejects the flag before any request, so the budget is not worth asking about.
    if (rejectsSlurp(message)) return new HostError('failed', message)
    if (/HTTP 401|gh auth login|authentication/i.test(message)) return new HostError('unauthenticated', message)
    try {
      // Answers even when the budget is spent, so it can say when to resume.
      const { remaining, resetAt } = JSON.parse(await this.run(['api', 'graphql', '-f', 'query={ rateLimit { remaining resetAt } }'])).data.rateLimit
      if (remaining === 0) return new HostError('rate-limited', message, Date.parse(resetAt))
    } catch {
      // Not knowing the budget, call it a plain failure.
    }
    return new HostError('failed', message)
  }
}

// gh before 2.48 has no --slurp.
export function rejectsSlurp(message: string): boolean {
  return /unknown flag: --slurp/.test(message)
}
