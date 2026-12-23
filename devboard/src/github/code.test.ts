import { describe, expect, test } from 'bun:test'
import { HostError } from '../hosts'
import { GitHubCodeHost } from './code'
import { GitHubClient } from './gh'
import { GitHubIssueTracker } from './issues'

const rateLimit = { cost: 5, limit: 5000, remaining: 4990, resetAt: '2026-12-11T12:00:00Z' }
const issue = { number: 7, title: 't', url: 'u', state: 'OPEN', createdAt: '', closedAt: null, updatedAt: '', comments: { totalCount: 2 }, labels: { nodes: [] }, assignees: { nodes: [] } }
const pr = (headRefName: string) => ({ number: 9, url: 'p', headRefName, isDraft: true, state: 'OPEN', mergedAt: null, closedAt: null, reviewDecision: null, mergeable: 'MERGEABLE' })
const pipeline = JSON.stringify({ data: { rateLimit, repository: { open: { nodes: [issue] }, closed: { nodes: [] }, pullRequests: { nodes: [pr('claude/7-x'), pr('other')] } } } })

function hosts(reply: (args: string[]) => string) {
  const calls: string[][] = []
  const client = new GitHubClient(async (args) => {
    calls.push(args)
    return reply(args)
  })
  return { issues: new GitHubIssueTracker({ kind: 'github', project: 'Board' }, client), code: new GitHubCodeHost(client), calls }
}

const ok = (args: string[]) => (args[0] === 'repo' ? JSON.stringify({ owner: { login: 'o' }, name: 'r' }) : pipeline)

describe('GitHubCodeHost', () => {
  test('issues and work PRs read in one poll share one GraphQL request', async () => {
    const h = hosts(ok)
    const [issues, prs] = await Promise.all([h.issues.listIssues(), h.code.listWorkPulls('claude/')])
    expect(h.calls.filter((c) => c[1] === 'graphql')).toHaveLength(1)
    expect(issues.map((i) => [i.number, i.commentCount])).toEqual([[7, 2]])
    expect(prs.map((p) => p.headRefName)).toEqual(['claude/7-x'])
    expect(h.code.budget()).toEqual(rateLimit)
    // The next poll asks again.
    await h.issues.listIssues()
    expect(h.calls.filter((c) => c[1] === 'graphql')).toHaveLength(2)
  })

  test('listMerged searches the repo since the date', async () => {
    const h = hosts((args) => (args[0] === 'repo' ? JSON.stringify({ owner: { login: 'o' }, name: 'r' }) : JSON.stringify([{ data: { search: { nodes: [{ number: 1 }] } } }])))
    expect(await h.code.listMerged('2026-12-01')).toEqual([{ number: 1 }] as never)
    expect(h.calls.at(-1)).toContain('q=repo:o/r is:pr is:merged merged:>=2026-12-01')
  })

  test('a failure with the budget spent is rate-limited, with when it resets', async () => {
    const h = hosts((args) => {
      if (args[0] === 'repo') return JSON.stringify({ owner: { login: 'o' }, name: 'r' })
      if (args.some((a) => a.includes('rateLimit { remaining'))) return JSON.stringify({ data: { rateLimit: { remaining: 0, resetAt: '2026-12-11T12:00:00Z' } } })
      throw new Error('API rate limit exceeded')
    })
    const e = await h.code.listWorkPulls('claude/').catch((e) => e)
    expect(e).toBeInstanceOf(HostError)
    expect([e.reason, e.retryAt, e.message]).toEqual(['rate-limited', Date.parse('2026-12-11T12:00:00Z'), 'API rate limit exceeded'])
  })

  test('an auth failure is unauthenticated; anything else failed', async () => {
    const fail = (message: string) => hosts(() => { throw new Error(message) }).code.listWorkPulls('claude/').catch((e) => e.reason)
    expect(await fail('gh repo view: To get started with GitHub CLI, please run:  gh auth login')).toBe('unauthenticated')
    expect(await fail('gh api graphql: boom')).toBe('failed')
  })

  test('a gh too old for --slurp says which version is needed, without asking for the budget', async () => {
    const h = hosts((args) => {
      if (args[0] === 'repo') return JSON.stringify({ owner: { login: 'o' }, name: 'r' })
      if (args[0] === 'pr') return JSON.stringify({ comments: [], reviews: [] })
      if (args.includes('--slurp')) throw new Error('gh api graphql: unknown flag: --slurp\n\nUsage:  gh api <endpoint> [flags]')
      throw new Error('unexpected call')
    })
    expect(await h.code.listMerged('2026-12-01').catch((e) => [e.reason, e.message])).toEqual(['failed', 'heatmap requires gh 2.48 or later'])
    expect(await h.code.feedback('9').catch((e) => [e.reason, e.message])).toEqual(['failed', 'devboard pr feedback requires gh 2.48 or later'])
    expect(h.calls.some((c) => c.some((a) => a.includes('rateLimit { remaining')))).toBe(false)
  })
})
