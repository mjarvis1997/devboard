// Fetches issues and the PRs on the configured branch prefix with one GraphQL request through `gh`, which runs with
// the profile's GH_TOKEN (devboard start). See docs/devboard.md.
import { config } from './config'
import { runOk } from './exec'
import type { IssueId } from './issueId'
import type { Status } from './traces'
import type { MergedPr } from './activity'
import type { GhIssue, GhPull } from './stage'
import type { RateLimit } from './types'

const QUERY_FILE = new URL('./pipeline.graphql', import.meta.url).pathname
const ACTIVITY_QUERY_FILE = new URL('./activity.graphql', import.meta.url).pathname

export function gh(args: string[]): Promise<string> {
  return runOk(['gh', ...args])
}

let repo: Promise<{ owner: string; name: string }> | null = null

function repoName() {
  repo ??= gh(['repo', 'view', '--json', 'owner,name']).then((out) => {
    const { owner, name } = JSON.parse(out)
    return { owner: owner.login as string, name: name as string }
  })
  // Retry the lookup on the next poll rather than caching a failure.
  repo.catch(() => { repo = null })
  return repo
}

interface RawIssue {
  number: number
  title: string
  url: string
  state: 'OPEN' | 'CLOSED'
  createdAt: string
  closedAt: string | null
  updatedAt: string
  comments: { totalCount: number }
  labels: { nodes: GhIssue['labels'] }
  assignees: { nodes: GhIssue['assignees'] }
}

function toIssue(raw: RawIssue): GhIssue {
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

export async function fetchPipeline(): Promise<{ issues: GhIssue[]; prs: GhPull[]; rateLimit: RateLimit }> {
  const { owner, name } = await repoName()
  const out = await gh(['api', 'graphql', '-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `query=@${QUERY_FILE}`])
  const { data, errors } = JSON.parse(out)
  if (errors?.length) throw new Error(errors.map((e: { message: string }) => e.message).join('; '))
  const r = data.repository
  const issues = [...(r.open.nodes as RawIssue[]), ...(r.closed.nodes as RawIssue[])].map(toIssue)
  const prefix = config().branchPrefix
  const prs = (r.pullRequests.nodes as GhPull[]).filter((pr) => pr.headRefName.startsWith(prefix))
  return { issues, prs, rateLimit: data.rateLimit }
}

// The token's GraphQL budget. Answers even when the budget is spent, so it can say when to resume.
export async function fetchRateLimit(): Promise<{ remaining: number; resetAt: string }> {
  const out = await gh(['api', 'graphql', '-f', 'query={ rateLimit { remaining resetAt } }'])
  return JSON.parse(out).data.rateLimit
}

// Every PR merged on or after `since` (a UTC YYYY-MM-DD), across as many pages as it takes.
export async function fetchMerged(since: string): Promise<MergedPr[]> {
  const { owner, name } = await repoName()
  const q = `repo:${owner}/${name} is:pr is:merged merged:>=${since}`
  const out = await gh(['api', 'graphql', '--paginate', '--slurp', '-f', `q=${q}`, '-F', `query=@${ACTIVITY_QUERY_FILE}`])
  const pages: { data: { search: { nodes: MergedPr[] } } }[] = JSON.parse(out)
  return pages.flatMap((p) => p.data.search.nodes)
}

export type Gh = (args: string[]) => Promise<string>

// The issue's Status on the configured project; null when it is not on the project or has none.
export async function getStatus(issue: IssueId, run: Gh = gh): Promise<string | null> {
  const { projectItems } = JSON.parse(await run(['issue', 'view', issue, '--json', 'projectItems'])) as {
    projectItems: { title: string; status?: { name?: string } | null }[]
  }
  return projectItems.find((p) => p.title === config().issues.project)?.status?.name ?? null
}

// Set the issue's Status, adding it to the project first if it is not on it yet.
export function setStatus(issue: IssueId, status: Status, run: Gh = gh): Promise<void> {
  return setField(issue, 'Status', status, run)
}

// Set a single-select field of the configured project, adding the issue to the project first if it is not on it yet.
export async function setField(issue: IssueId, fieldName: string, optionName: string, run: Gh = gh): Promise<void> {
  const project = config().issues.project
  const owner = (await run(['repo', 'view', '--json', 'owner', '--jq', '.owner.login'])).trim()
  const { projects } = JSON.parse(await run(['project', 'list', '--owner', owner, '--format', 'json'])) as { projects: { title: string; number: number; id: string }[] }
  const p = projects.find((x) => x.title === project)
  if (!p) throw new Error(`project "${project}" not found for ${owner} (the token needs the project scope and access to it)`)
  const { fields } = JSON.parse(await run(['project', 'field-list', String(p.number), '--owner', owner, '--format', 'json'])) as {
    fields: { id: string; name: string; options?: { id: string; name: string }[] }[]
  }
  const field = fields.find((f) => f.name === fieldName)
  const option = field?.options?.find((o) => o.name === optionName)
  if (!field || !option) throw new Error(`no "${optionName}" option on the ${project} project's ${fieldName} field`)
  const url = (await run(['issue', 'view', issue, '--json', 'url', '--jq', '.url'])).trim()
  // Returns the existing item when the issue is already on the project.
  const item = JSON.parse(await run(['project', 'item-add', String(p.number), '--owner', owner, '--url', url, '--format', 'json'])) as { id: string }
  await run(['project', 'item-edit', '--id', item.id, '--project-id', p.id, '--field-id', field.id, '--single-select-option-id', option.id])
}

export async function commentIssue(issue: IssueId, body: string, run: Gh = gh): Promise<void> {
  await run(['issue', 'comment', issue, '--body', body])
}

export async function assignIssue(issue: IssueId, login: string, run: Gh = gh): Promise<void> {
  await run(['issue', 'edit', issue, '--add-assignee', login])
}
