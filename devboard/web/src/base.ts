// The page's repo prefix on the board server, /<owner>/<repo>, and the route below it. Keep free of DOM access but the defaults. See docs/board.md.
import { ISSUE_ID_SOURCE } from '../../src/issueId'

// The first two segments of a path, or '' when it has fewer.
export function baseOf(pathname: string): string {
  const [owner, repo] = pathname.split('/').filter(Boolean)
  return owner && repo ? `/${owner}/${repo}` : ''
}

export type Route = { page: 'board' } | { page: 'pets' } | { page: 'plan'; issue: string }

// The page a path names, after its repo prefix.
export function routeOf(pathname: string): Route {
  const rest = pathname.slice(baseOf(pathname).length) || '/'
  if (/^\/pets\/?$/.test(rest)) return { page: 'pets' }
  const plan = new RegExp(`^/plan/(${ISSUE_ID_SOURCE})/?$`).exec(rest)
  return plan ? { page: 'plan', issue: plan[1] } : { page: 'board' }
}

export const repoBase = (): string => baseOf(window.location.pathname)

// A path below this repo's prefix, such as /api/state or /plan/7.
export const api = (path: string): string => `${repoBase()}${path}`
