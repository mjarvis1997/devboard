// The repos a board server serves, remembered per port across restarts. See docs/server.md#several-repos.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { devboardHome } from './home'

export interface Joined {
  repos: { key: string; root: string }[]
  // The repo whose page was opened last, for /.
  last: string | null
}

export const EMPTY: Joined = { repos: [], last: null }

export function joinedFile(port: number, env: Record<string, string | undefined> = process.env, home: string = homedir()): string {
  return join(devboardHome(env, home), 'joined', `${port}.json`)
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v !== ''

// A missing or bad file is an empty list.
export function readJoined(file: string): Joined {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return EMPTY
  }
  if (typeof raw !== 'object' || raw === null || !Array.isArray((raw as Joined).repos)) return EMPTY
  const repos = (raw as Joined).repos.filter((r) => typeof r === 'object' && r !== null && isStr(r.key) && isStr(r.root)).map(({ key, root }) => ({ key, root }))
  const last = (raw as Joined).last
  return { repos, last: isStr(last) && repos.some((r) => r.key === last) ? last : null }
}

export function writeJoined(file: string, joined: Joined) {
  mkdirSync(dirname(file), { recursive: true })
  // Write then rename, so a reader never sees half a file.
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(joined))
  renameSync(tmp, file)
}
