// GitHub as the issue tracker: issues, and moves on the GitHub Projects board issues.project names. See docs/devboard.md#trackers-and-code-hosts.
import type { IssueTracker } from '../hosts'
import { HostError } from '../hosts'
import type { IssueId } from '../issueId'
import { KINDS, type ActionName, type IssuesConfig } from '../kinds'
import type { Issue } from '../stage'
import type { GitHubClient } from './gh'

export class GitHubIssueTracker implements IssueTracker {
  readonly kind = 'github'
  readonly actions: ReadonlySet<ActionName> = new Set(KINDS.issues.github.actions)

  constructor(
    private readonly c: IssuesConfig,
    private readonly client: GitHubClient,
  ) {}

  async listIssues(): Promise<Issue[]> {
    return (await this.client.pipeline()).issues
  }

  // The issue's Status on the configured project; null when it is not on the project or has none.
  async state(id: IssueId): Promise<string | null> {
    const { projectItems } = JSON.parse(await this.client.call(['issue', 'view', id, '--json', 'projectItems'])) as {
      projectItems: { title: string; status?: { name?: string } | null }[]
    }
    return projectItems.find((p) => p.title === this.c.project)?.status?.name ?? null
  }

  // Set a single-select field of the configured project, adding the issue to the project first if it is not on it yet.
  async move(id: IssueId, to: { field: string; option: string }): Promise<void> {
    const run = (args: string[]) => this.client.call(args)
    const project = this.c.project
    const owner = (await run(['repo', 'view', '--json', 'owner', '--jq', '.owner.login'])).trim()
    const { projects } = JSON.parse(await run(['project', 'list', '--owner', owner, '--format', 'json'])) as { projects: { title: string; number: number; id: string }[] }
    const p = projects.find((x) => x.title === project)
    if (!p) throw new HostError('not-found', `project "${project}" not found for ${owner} (the token needs the project scope and access to it)`)
    const { fields } = JSON.parse(await run(['project', 'field-list', String(p.number), '--owner', owner, '--format', 'json'])) as {
      fields: { id: string; name: string; options?: { id: string; name: string }[] }[]
    }
    const field = fields.find((f) => f.name === to.field)
    const option = field?.options?.find((o) => o.name === to.option)
    if (!field || !option) throw new HostError('not-found', `no "${to.option}" option on the ${project} project's ${to.field} field`)
    const url = (await run(['issue', 'view', id, '--json', 'url', '--jq', '.url'])).trim()
    // Returns the existing item when the issue is already on the project.
    const item = JSON.parse(await run(['project', 'item-add', String(p.number), '--owner', owner, '--url', url, '--format', 'json'])) as { id: string }
    await run(['project', 'item-edit', '--id', item.id, '--project-id', p.id, '--field-id', field.id, '--single-select-option-id', option.id])
  }

  async comment(id: IssueId, body: string): Promise<void> {
    await this.client.call(['issue', 'comment', id, '--body', body])
  }

  async assign(id: IssueId, login: string): Promise<void> {
    await this.client.call(['issue', 'edit', id, '--add-assignee', login])
  }
}
