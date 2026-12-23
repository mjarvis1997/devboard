// GitHub as the code host: work PRs and merged PRs for the heatmap. See docs/trackers.md.
import type { MergedPr } from '../activity'
import type { CodeHost, DoctorContext, DoctorLine, Feedback, HostAccount, WorkPull } from '../hosts'
import type { IssueId } from '../issueId'
import { KINDS, type CodeActionName } from '../kinds'
import type { Pull } from '../stage'
import type { RateLimit } from '../types'
import { accessLines, checkAccess, githubApi, githubRepo } from './access'
import { HostError } from '../hosts'
import { rejectsSlurp, type GitHubClient } from './gh'

const ok = (name: string, detail?: string): DoctorLine => ({ name, status: 'ok', detail })
const fail = (name: string, detail: string, fix: string): DoctorLine => ({ name, status: 'fail', detail, fix })
const skip = (name: string, detail: string): DoctorLine => ({ name, status: 'skip', detail })
const info = (name: string, detail: string, hint: string): DoctorLine => ({ name, status: 'info', detail, hint })

function json<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

const ACTIVITY_QUERY_FILE = new URL('./activity.graphql', import.meta.url).pathname

export class GitHubCodeHost implements CodeHost {
  readonly kind = 'github'
  readonly actions: ReadonlySet<CodeActionName> = new Set(KINDS.code.github.actions)

  constructor(private readonly client: GitHubClient) {}

  // A one-off list, apart from the poll's shared request, since the skills run outside the server.
  async findWorkPull(prefix: string, id: IssueId, { open }: { open: boolean }): Promise<WorkPull | null> {
    const out = await this.client.call(['pr', 'list', '--state', open ? 'open' : 'all', '--limit', '200', '--json', 'number,url,state,isDraft,headRefName,createdAt'])
    const prs = (JSON.parse(out) as { number: number; url: string; state: string; isDraft: boolean; headRefName: string; createdAt: string }[])
      .filter((p) => p.headRefName.startsWith(`${prefix}${id}-`))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    const p = prs[0]
    if (!p) return null
    return { number: String(p.number), url: p.url, state: p.state.toLowerCase() as WorkPull['state'], draft: p.isDraft, branch: p.headRefName }
  }

  async feedback(pr: string): Promise<Feedback> {
    const { comments, reviews } = JSON.parse(await this.client.call(['pr', 'view', pr, '--json', 'comments,reviews'])) as {
      comments: { author: { login: string } | null; body: string; createdAt: string }[]
      reviews: { author: { login: string } | null; state: string; body: string; submittedAt: string }[]
    }
    const { owner, name } = await this.client.repoName()
    const inline = JSON.parse(await this.slurp(['api', '--paginate', '--slurp', `repos/${owner}/${name}/pulls/${pr}/comments`], 'devboard pr feedback')) as {
      id: number
      user: { login: string } | null
      path: string
      line: number | null
      body: string
      created_at: string
      in_reply_to_id?: number
    }[][]
    return {
      comments: comments.map((c) => ({ author: c.author?.login ?? '', body: c.body, createdAt: c.createdAt })),
      reviews: reviews.map((r) => ({ author: r.author?.login ?? '', state: r.state, body: r.body, submittedAt: r.submittedAt })),
      inline: inline.flat().map((c) => ({
        id: String(c.id),
        author: c.user?.login ?? '',
        path: c.path,
        line: c.line,
        body: c.body,
        createdAt: c.created_at,
        ...(c.in_reply_to_id ? { inReplyTo: String(c.in_reply_to_id) } : {}),
      })),
    }
  }

  async whoami(): Promise<string> {
    return (await this.client.call(['api', 'user', '-q', '.login'])).trim()
  }

  // gh prints the new PR's URL; its number is the last segment.
  async createPull({ head, base, title, body, draft }: { head: string; base: string; title: string; body: string; draft: boolean }): Promise<{ id: string; url: string }> {
    const out = await this.client.call(['pr', 'create', ...(draft ? ['--draft'] : []), '--base', base, '--head', head, '--title', title, '--body', body])
    const url = out.trim().split('\n').at(-1)!
    return { id: url.split('/').at(-1)!, url }
  }

  async setDraft(pr: string, draft: boolean): Promise<void> {
    await this.client.call(['pr', 'ready', pr, ...(draft ? ['--undo'] : [])])
  }

  async editPull(pr: string, { body }: { body: string }): Promise<void> {
    await this.client.call(['pr', 'edit', pr, '--body', body])
  }

  async commentPull(pr: string, body: string): Promise<void> {
    await this.client.call(['pr', 'comment', pr, '--body', body])
  }

  async replyInline(pr: string, commentId: string, body: string): Promise<void> {
    const { owner, name } = await this.client.repoName()
    await this.client.call(['api', `repos/${owner}/${name}/pulls/${pr}/comments/${commentId}/replies`, '-f', `body=${body}`])
  }

  async listWorkPulls(prefix: string): Promise<Pull[]> {
    return (await this.client.pipeline()).prs.filter((pr) => pr.headRefName.startsWith(prefix))
  }

  async listMerged(since: string): Promise<MergedPr[]> {
    const { owner, name } = await this.client.repoName()
    const q = `repo:${owner}/${name} is:pr is:merged merged:>=${since}`
    const out = await this.slurp(['api', 'graphql', '--paginate', '--slurp', '-f', `q=${q}`, '-F', `query=@${ACTIVITY_QUERY_FILE}`], 'heatmap')
    const pages: { data: { search: { nodes: MergedPr[] } } }[] = JSON.parse(out)
    return pages.flatMap((p) => p.data.search.nodes)
  }

  // A gh too old for --slurp says which version is needed, not its usage text.
  private async slurp(args: string[], what: string): Promise<string> {
    try {
      return await this.client.call(args)
    } catch (e) {
      if (e instanceof HostError && rejectsSlurp(e.message)) throw new HostError('failed', `${what} requires gh 2.48 or later`)
      throw e
    }
  }

  budget(): RateLimit | null {
    return this.client.lastRateLimit
  }

  // Everything here needs gh as the profile's account; skipped as a group when gh isn't authenticated.
  async doctor(ctx: DoctorContext): Promise<{ required: DoctorLine[]; optional: DoctorLine[]; account?: HostAccount }> {
    const gh = (args: string[]) => ctx.run(['gh', ...args])
    const optional: DoctorLine[] = []
    const who = await gh(['api', 'user', '-q', '.login'])
    if (who.code !== 0) {
      if (ctx.env.GH_TOKEN) return { required: [fail('gh identity', 'GitHub rejected GH_TOKEN', 'the token is expired or revoked: make a new one and save it where the env file points')], optional }
      return { required: [skip('GitHub checks', `gh is not authenticated here; ${ctx.notAuthenticated}`)], optional }
    }
    const login = who.stdout.trim()
    const required: DoctorLine[] = [ok('gh identity', login), ...ctx.committer(login)]

    const repo = json<{ owner: { login: string }; name: string; viewerPermission: string; deleteBranchOnMerge?: boolean }>((await gh(['repo', 'view', '--json', 'owner,name,viewerPermission,deleteBranchOnMerge'])).stdout)
    if (!repo) return { required: [...required, fail('repo access', 'gh repo view failed', `invite ${login} as a collaborator with Write, and accept the invite as ${login}`)], optional }
    const nwo = `${repo.owner.login}/${repo.name}`
    required.push(['WRITE', 'MAINTAIN', 'ADMIN'].includes(repo.viewerPermission)
      ? ok('repo access', `${repo.viewerPermission} on ${nwo}`)
      : fail('repo access', `${repo.viewerPermission} on ${nwo}`, `give ${login} Write on the repo`))

    const rules = json<{ type: string; parameters?: { required_approving_review_count?: number } }[]>((await gh(['api', `repos/${nwo}/rules/branches/main`])).stdout) ?? []
    const review = rules.find((r) => r.type === 'pull_request')
    optional.push((review?.parameters?.required_approving_review_count ?? 0) >= 1
      ? ok('main ruleset', 'PR with an approving review required')
      : info('main ruleset', 'main does not require an approving review', 'a repo admin applies templates/ruleset-main.json (repo-setup.md#5-github-repo-settings)'))
    // A branch name outside the prefix: the bot-branches ruleset blocks creating or updating it.
    const probe = json<{ type: string }[]>((await gh(['api', `repos/${nwo}/rules/branches/devboard-doctor-probe`])).stdout) ?? []
    optional.push(probe.some((r) => r.type === 'creation' || r.type === 'update')
      ? ok('bot-branches ruleset', `only ${ctx.branchPrefix}* branches writable`)
      : info('bot-branches ruleset', `branches outside ${ctx.branchPrefix}* are writable`, 'a repo admin applies templates/ruleset-bot-branches.json with the branch prefix (repo-setup.md#5-github-repo-settings)'))
    optional.push(repo.deleteBranchOnMerge
      ? ok('delete branch on merge')
      : info('delete branch on merge', repo.deleteBranchOnMerge === false ? 'off' : 'could not read the setting', 'a repo admin turns on Automatically delete head branches (repo-setup.md#5-github-repo-settings)'))
    return { required, optional, account: { login, repo: nwo } }
  }

  // A personal gh keyring login, with the profile's GH_TOKEN left out.
  async devLogin(): Promise<string | null> {
    const env = { ...process.env }
    delete env.GH_TOKEN
    const proc = Bun.spawn(['gh', 'api', 'user', '-q', '.login'], { env, stdout: 'pipe', stderr: 'ignore' })
    const login = (await new Response(proc.stdout).text()).trim()
    return (await proc.exited) === 0 && login ? login : null
  }

  // Never throws: a check that cannot run (no GitHub remote, no token, offline) returns no lines.
  async launchAccess(root: string, token: () => string | null): Promise<string[]> {
    try {
      const remote = Bun.spawnSync(['git', 'remote', 'get-url', 'origin'], { cwd: root, stderr: 'ignore' })
      const repo = remote.exitCode === 0 ? githubRepo(remote.stdout.toString()) : null
      // Only now, so a checkout without a GitHub remote never reads the token.
      const t = repo && token()
      if (!repo || !t) return []
      return accessLines(repo, await checkAccess(repo, githubApi(t)), t.startsWith('github_pat_'))
    } catch {
      return []
    }
  }
}
