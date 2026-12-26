// This machine's refined markers: one empty file per issue a refine left ready to plan. See docs/trackers.md#traces.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { originUrl, repoKey } from './config'
import { devboardHome } from './home'
import type { IssueId } from './issueId'

export function refinedDir(root: string, env: Record<string, string | undefined> = process.env, home: string = homedir(), origin: (root: string) => string | null = originUrl): string {
  return join(devboardHome(env, home), 'refined', repoKey(origin(root), root))
}

export function markRefined(dir: string, issue: IssueId): void {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `issue-${issue}`), '')
}

export function isRefined(dir: string, issue: IssueId): boolean {
  return existsSync(join(dir, `issue-${issue}`))
}
