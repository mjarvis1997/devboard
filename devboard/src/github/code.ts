// GitHub as the code host: work PRs and merged PRs for the heatmap. See docs/devboard.md#trackers-and-code-hosts.
import type { MergedPr } from '../activity'
import type { CodeHost } from '../hosts'
import type { Pull } from '../stage'
import type { RateLimit } from '../types'
import type { GitHubClient } from './gh'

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
}
