// GitHub as the code host: work PRs and merged PRs for the heatmap. See docs/devboard.md#trackers-and-code-hosts.
import type { MergedPr } from '../activity'
import type { CodeHost, DoctorContext, DoctorLine, HostAccount } from '../hosts'
import type { Pull } from '../stage'
import type { RateLimit } from '../types'
import { accessLines, checkAccess, githubApi, githubRepo } from './access'
import type { GitHubClient } from './gh'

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

  constructor(private readonly client: GitHubClient) {}

  async listWorkPulls(prefix: string): Promise<Pull[]> {
    return (await this.client.pipeline()).prs.filter((pr) => pr.headRefName.startsWith(prefix))
  }

  async listMerged(since: string): Promise<MergedPr[]> {
    const { owner, name } = await this.client.repoName()
    const q = `repo:${owner}/${name} is:pr is:merged merged:>=${since}`
    const out = await this.client.call(['api', 'graphql', '--paginate', '--slurp', '-f', `q=${q}`, '-F', `query=@${ACTIVITY_QUERY_FILE}`])
    const pages: { data: { search: { nodes: MergedPr[] } } }[] = JSON.parse(out)
    return pages.flatMap((p) => p.data.search.nodes)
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
      : info('delete branch on merge', repo.deleteBranchOnMerge === false ? 'off' : 'could not read the setting', `gh api --method PATCH repos/${nwo} -F delete_branch_on_merge=true (a repo admin)`))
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
