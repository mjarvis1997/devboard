// GitHub as the issue tracker: issues, and moves on the GitHub Projects board issues.project names. See docs/devboard.md#trackers-and-code-hosts.
import type { CloseReason, DoctorContext, DoctorLine, HostAccount, IssueTracker, IssueView } from '../hosts'
import { HostError } from '../hosts'
import type { IssueId } from '../issueId'
import { KINDS, type ActionName, type IssuesConfig } from '../kinds'
import type { Issue } from '../stage'
import type { GitHubClient } from './gh'

interface BoardNode {
  viewerCanUpdate: boolean
  // Fields other than single-selects come back as {}.
  fields: { nodes: { name?: string; options?: { name: string }[] }[] }
}

interface BoardField {
  id: string
  name: string
  options?: { id: string; name: string }[]
}

const ok = (name: string, detail?: string): DoctorLine => ({ name, status: 'ok', detail })
const fail = (name: string, detail: string, fix: string): DoctorLine => ({ name, status: 'fail', detail, fix })

function json<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

export class GitHubIssueTracker implements IssueTracker {
  readonly kind = 'github'
  readonly actions: ReadonlySet<ActionName>

  constructor(
    private readonly c: IssuesConfig,
    private readonly client: GitHubClient,
  ) {
    // No board (the defaults tier): nothing to move.
    this.actions = new Set(KINDS.issues.github.actions.filter((a) => c.project || a !== 'move'))
  }

  private project(): string {
    if (!this.c.project) throw new HostError('unsupported', 'no project board set up; devboard init sets one')
    return this.c.project
  }

  async listIssues(): Promise<Issue[]> {
    return (await this.client.pipeline()).issues
  }

  // The issue's Status on the configured project; null when it is not on the project or has none.
  async state(id: IssueId): Promise<string | null> {
    if (!this.c.project) return null
    const { projectItems } = JSON.parse(await this.client.call(['issue', 'view', id, '--json', 'projectItems'])) as {
      projectItems: { title: string; status?: { name?: string } | null }[]
    }
    return projectItems.find((p) => p.title === this.c.project)?.status?.name ?? null
  }

  // The configured project and its fields; not-found when the project is not visible to the token.
  private async board(): Promise<{ owner: string; project: { title: string; number: number; id: string }; fields: BoardField[] }> {
    const run = (args: string[]) => this.client.call(args)
    const title = this.project()
    const owner = (await run(['repo', 'view', '--json', 'owner', '--jq', '.owner.login'])).trim()
    const { projects } = JSON.parse(await run(['project', 'list', '--owner', owner, '--format', 'json'])) as { projects: { title: string; number: number; id: string }[] }
    const project = projects.find((x) => x.title === title)
    if (!project) throw new HostError('not-found', `project "${title}" not found for ${owner} (the token needs the project scope and access to it)`)
    const { fields } = JSON.parse(await run(['project', 'field-list', String(project.number), '--owner', owner, '--format', 'json'])) as { fields: BoardField[] }
    return { owner, project, fields }
  }

  async states(): Promise<Record<string, string[]>> {
    const { fields } = await this.board()
    return Object.fromEntries(fields.filter((f) => f.options).map((f) => [f.name, f.options!.map((o) => o.name)]))
  }

  // Set a single-select field of the configured project, adding the issue to the project first if it is not on it yet.
  async move(id: IssueId, to: { field: string; option: string }): Promise<void> {
    const run = (args: string[]) => this.client.call(args)
    const title = this.project()
    const { owner, project: p, fields } = await this.board()
    const field = fields.find((f) => f.name === to.field)
    const option = field?.options?.find((o) => o.name === to.option)
    if (!field || !option) throw new HostError('not-found', `no "${to.option}" option on the ${title} project's ${to.field} field`)
    const url = (await run(['issue', 'view', id, '--json', 'url', '--jq', '.url'])).trim()
    // Returns the existing item when the issue is already on the project.
    const item = JSON.parse(await run(['project', 'item-add', String(p.number), '--owner', owner, '--url', url, '--format', 'json'])) as { id: string }
    await run(['project', 'item-edit', '--id', item.id, '--project-id', p.id, '--field-id', field.id, '--single-select-option-id', option.id])
  }

  async view(id: IssueId): Promise<IssueView> {
    const raw = JSON.parse(await this.client.call(['issue', 'view', id, '--json', 'number,title,body,url,state,labels,assignees,comments'])) as {
      number: number
      title: string
      body: string
      url: string
      state: string
      labels: { name: string }[]
      assignees: { login: string }[]
      comments: { author: { login: string } | null; body: string; createdAt: string }[]
    }
    return {
      id: String(raw.number),
      title: raw.title,
      body: raw.body,
      url: raw.url,
      state: raw.state === 'OPEN' ? 'open' : 'closed',
      labels: raw.labels.map((l) => l.name),
      assignees: raw.assignees.map((a) => a.login),
      comments: raw.comments.map((c) => ({ author: c.author?.login ?? '', body: c.body, createdAt: c.createdAt })),
    }
  }

  async whoami(): Promise<string> {
    return (await this.client.call(['api', 'user', '-q', '.login'])).trim()
  }

  // gh prints the new issue's URL; its number is the last segment.
  async create({ title, body, label }: { title: string; body: string; label?: string }): Promise<{ id: IssueId; url: string }> {
    const url = (await this.client.call(['issue', 'create', '--title', title, '--body', body, ...(label ? ['--label', label] : [])])).trim().split('\n').at(-1)!
    return { id: url.split('/').at(-1)!, url }
  }

  async edit(id: IssueId, { body }: { body: string }): Promise<void> {
    await this.client.call(['issue', 'edit', id, '--body', body])
  }

  async close(id: IssueId, reason: CloseReason): Promise<void> {
    await this.client.call(['issue', 'close', id, '--reason', reason === 'not-planned' ? 'not planned' : 'completed'])
  }

  async labels(): Promise<string[]> {
    return (JSON.parse(await this.client.call(['label', 'list', '--json', 'name', '--limit', '500'])) as { name: string }[]).map((l) => l.name)
  }

  async comment(id: IssueId, body: string): Promise<void> {
    await this.client.call(['issue', 'comment', id, '--body', body])
  }

  async assign(id: IssueId, login: string): Promise<void> {
    await this.client.call(['issue', 'edit', id, '--add-assignee', login])
  }

  // The project board: found, writable, and holding every move target the config names.
  async doctor(ctx: DoctorContext, { login, repo: nwo }: HostAccount): Promise<DoctorLine[]> {
    const gh = (args: string[]) => ctx.run(['gh', ...args])
    const owner = nwo.split('/')[0]
    const project = this.c.project
    if (!project) return [{ name: 'project board', status: 'skip', detail: 'none set up (issues.project); devboard init sets one' }]
    const projects = json<{ projects: { title: string; number: number; id: string }[] }>((await gh(['project', 'list', '--owner', owner, '--format', 'json', '--limit', '100'])).stdout)
    const found = projects?.projects.find((p) => p.title === project)
    if (!found) return [fail('project board', `no project titled "${project}" visible to ${login}`, `create it under ${owner}, give ${login} Write, and set issues.project to its exact title`)]
    const query = 'query($id: ID!) { node(id: $id) { ... on ProjectV2 { viewerCanUpdate fields(first: 50) { nodes { ... on ProjectV2SingleSelectField { name options { name } } } } } } }'
    const node = json<{ data: { node: BoardNode } }>((await gh(['api', 'graphql', '-F', `id=${found.id}`, '-f', `query=${query}`])).stdout)?.data.node
    if (!node) return [fail('project board', 'could not read the board', 'check the token has the project scope')]
    const options = new Map(node.fields.nodes.filter((f) => f.name && f.options).map((f) => [f.name!, f.options!.map((o) => o.name)]))
    const missing = ctx.moves.filter((m) => !options.get(m.field)?.includes(m.option))
    return [
      node.viewerCanUpdate ? ok('project board', `"${project}" (#${found.number}), writable`) : fail('project board', 'not writable', `give ${login} Write on the board (Manage access)`),
      ...missing.map((m) =>
        options.has(m.field)
          ? fail('tracker move', `no "${m.option}" option on ${m.field} (${m.moment})`, `add "${m.option}" to the board's ${m.field} field, or change tracker.${m.moment}`)
          : fail('tracker move', `no ${m.field} field on the board (${m.moment})`, `add a single-select ${m.field} field to the board, or change tracker.${m.moment}`),
      ),
      ...(ctx.moves.length && !missing.length ? [ok('tracker moves', `${ctx.moves.length} targets found`)] : []),
    ]
  }
}
