import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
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

  test('reviewPull posts a COMMENT review from a temp file, and removes it', async () => {
    let sent: unknown = null
    let file = ''
    const h = hosts((args) => {
      if (args[0] === 'repo') return JSON.stringify({ owner: { login: 'o' }, name: 'r' })
      file = args[args.indexOf('--input') + 1]
      sent = JSON.parse(readFileSync(file, 'utf8'))
      return '{}'
    })
    await h.code.reviewPull('12', { body: 'Verdict: ready to merge', comments: [{ path: 'a.ts', line: 4, body: 'x' }, { path: 'b.ts', line: 9, startLine: 7, side: 'LEFT', body: 'y' }] })
    expect(h.calls.at(-1)).toEqual(['api', 'repos/o/r/pulls/12/reviews', '-X', 'POST', '--input', file])
    expect(sent).toEqual({
      event: 'COMMENT',
      body: 'Verdict: ready to merge',
      comments: [{ path: 'a.ts', line: 4, body: 'x' }, { path: 'b.ts', line: 9, side: 'LEFT', start_line: 7, start_side: 'LEFT', body: 'y' }],
    })
    expect(existsSync(file)).toBe(false)
  })

  test('a 422 from reviewPull says comments must be on lines in the diff', async () => {
    const h = hosts((args) => {
      if (args[0] === 'repo') return JSON.stringify({ owner: { login: 'o' }, name: 'r' })
      if (args[1] === 'graphql') return JSON.stringify({ data: { rateLimit: { remaining: 10, resetAt: '' } } })
      throw new Error('gh: Unprocessable Entity (HTTP 422): pull_request_review_thread.line must be part of the diff')
    })
    const e = await h.code.reviewPull('12', { body: 'b', comments: [{ path: 'a.ts', line: 400, body: 'x' }] }).catch((e) => e)
    expect(e).toBeInstanceOf(HostError)
    expect(e.message).toStartWith("GitHub refused the review: each inline comment must be on a line in the PR's diff")
  })

  test('a 422 for a review with no inline comments keeps its own message', async () => {
    const h = hosts((args) => {
      if (args[0] === 'repo') return JSON.stringify({ owner: { login: 'o' }, name: 'r' })
      if (args[1] === 'graphql') return JSON.stringify({ data: { rateLimit: { remaining: 10, resetAt: '' } } })
      throw new Error('gh: Unprocessable Entity (HTTP 422): Pull request is locked')
    })
    const e = await h.code.reviewPull('12', { body: 'b', comments: [] }).catch((e) => e)
    expect(e).toBeInstanceOf(HostError)
    expect(e.message).not.toContain('inline comment')
  })

  test('listMerged searches the repo since the date', async () => {
    const h = hosts((args) => (args[0] === 'repo' ? JSON.stringify({ owner: { login: 'o' }, name: 'r' }) : '{"number":1}\n{"number":2}\n'))
    expect(await h.code.listMerged('2026-12-01')).toEqual([{ number: 1 }, { number: 2 }] as never)
    expect(h.calls.at(-1)).toContain('q=repo:o/r is:pr is:merged merged:>=2026-12-01')
    expect(h.calls.at(-1)).toContain('--jq')
    expect(h.calls.at(-1)).toContain('.data.search.nodes[]')
    expect(h.calls.at(-1)).not.toContain('--slurp')
  })

  test('listMerged with no merged PRs is empty', async () => {
    const h = hosts((args) => (args[0] === 'repo' ? JSON.stringify({ owner: { login: 'o' }, name: 'r' }) : ''))
    expect(await h.code.listMerged('2026-12-01')).toEqual([])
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
})
