// rc's launch check for a profile session: whether the profile's token reaches the repo, accepting a
// pending collaborator invitation for it. See docs/configuration.md#repo-access.

// owner/repo from a github.com remote URL (ssh or https), else null.
export function githubRepo(remoteUrl: string): string | null {
  const m = /^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/(?:[^@/]+@)?github\.com\/)([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/.exec(remoteUrl.trim())
  return m ? `${m[1]}/${m[2]}` : null
}

export type Api = (method: string, path: string) => Promise<{ status: number; body: unknown }>

export type Access =
  | { kind: 'ok' }
  | { kind: 'accepted'; login: string | null }
  | { kind: 'unreachable'; login: string | null }
  | { kind: 'badToken' }

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {})

export function githubApi(token: string): Api {
  return async (method, path) => {
    const r = await fetch(`https://api.github.com${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'devboard' },
      signal: AbortSignal.timeout(5000),
    })
    return { status: r.status, body: await r.json().catch(() => null) }
  }
}

export async function checkAccess(repo: string, api: Api): Promise<Access> {
  const r = await api('GET', `/repos/${repo}`)
  if (r.status === 401) return { kind: 'badToken' }
  const reachable = r.status === 200
  // A public repo is readable before its invitation is accepted, so push decides whether to look for one.
  if (reachable && obj(obj(r.body).permissions).push === true) return { kind: 'ok' }
  const invitations = await api('GET', '/user/repository_invitations?per_page=100')
  const pending = (Array.isArray(invitations.body) ? invitations.body : []).find(
    (i) => String(obj(obj(i).repository).full_name).toLowerCase() === repo.toLowerCase(),
  )
  if (!pending) return reachable ? { kind: 'ok' } : { kind: 'unreachable', login: await login(api) }
  const accepted = await api('PATCH', `/user/repository_invitations/${obj(pending).id}`)
  if (accepted.status === 204) return { kind: 'accepted', login: await login(api) }
  return reachable ? { kind: 'ok' } : { kind: 'unreachable', login: await login(api) }
}

async function login(api: Api): Promise<string | null> {
  const r = await api('GET', '/user')
  const name = obj(r.body).login
  return r.status === 200 && typeof name === 'string' ? name : null
}

// What rc prints before the session starts; nothing when the token reaches the repo.
export function accessLines(repo: string, a: Access, fineGrained: boolean): string[] {
  const who = a.kind === 'accepted' || a.kind === 'unreachable' ? (a.login ?? "the profile's token") : ''
  switch (a.kind) {
    case 'ok':
      return []
    case 'badToken':
      return ["GitHub rejected the profile's GH_TOKEN (expired or revoked?), so gh and git push will fail in this session."]
    case 'accepted':
      return [`Accepted the invitation to ${repo} for ${who}.`]
    case 'unreachable':
      return [
        `${who} can't reach ${repo}, so gh and git push will fail in this session.`,
        ...(fineGrained
          ? [`The token is fine-grained: add ${repo} to its repositories, or use another profile.`]
          : [
              '',
              `1. Invite ${a.login ?? 'the account'} as a collaborator: https://github.com/${repo}/settings/access`,
              '2. Run `_rc` again (rc accepts the invitation on startup)',
              '',
            ]),
      ]
  }
}
