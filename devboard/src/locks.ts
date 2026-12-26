// Reads the test-DB and dev-server lock files each configured station's lockDir holds (devboard.json).
// Fields and liveness rules: docs/server.md#stations.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Config } from './config'
import { isIssueId } from './issueId'
import { parseWorkBranch } from './traces'
import type { LockEntry, Stations } from './types'

export function parseLockFile(text: string, prefix: string): LockEntry | null {
  const fields = new Map<string, string>()
  for (const line of text.split('\n')) {
    const eq = line.indexOf('=')
    if (eq > 0) fields.set(line.slice(0, eq), line.slice(eq + 1))
  }
  const pid = Number(fields.get('pid'))
  if (!Number.isInteger(pid) || pid <= 0) return null
  // Fall back to a work branch under the configured prefix for runs that did not record issue= (no DEVBOARD_ISSUE, or
  // a ticket branch whose own lock scripts predate the field).
  const issue = fields.get('issue') || parseWorkBranch(fields.get('branch') ?? '', prefix)?.issue
  return {
    pid,
    issue: isIssueId(issue) ? issue : null,
    branch: fields.get('branch') || null,
    since: fields.get('since') || null,
    root: fields.get('root') || null,
  }
}

export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    // EPERM: the process exists but belongs to someone else.
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}

function readEntry(path: string, prefix: string): LockEntry | null {
  try {
    return parseLockFile(readFileSync(path, 'utf8'), prefix)
  } catch {
    return null
  }
}

function readTestDb(dir: string, alive: (pid: number) => boolean, prefix: string): NonNullable<Stations['testdb']> {
  const holder = readEntry(join(dir, 'testdb.lock', 'holder'), prefix)
  let waiterFiles: string[] = []
  try {
    waiterFiles = readdirSync(join(dir, 'testdb.waiters'))
  } catch {
    // No waiters directory yet.
  }
  const waiters = waiterFiles
    .map((f) => readEntry(join(dir, 'testdb.waiters', f), prefix))
    .filter((w): w is LockEntry => w !== null && alive(w.pid))
    .sort((a, b) => (a.since ?? '').localeCompare(b.since ?? ''))
  // A dead holder is a stale lock the next waiter reclaims.
  return { holder: holder && alive(holder.pid) ? holder : null, waiters }
}

// An unconfigured station is null. prefix is the repo's branchPrefix.
export function readStations(stations: Config['stations'], alive: (pid: number) => boolean, prefix: string): Stations {
  return {
    testdb: stations.testDb ? readTestDb(stations.testDb.lockDir, alive, prefix) : null,
    // servers.lock's pid is the short-lived command that brought the stack up, so it is not a liveness signal.
    servers: stations.servers ? { holder: readEntry(join(stations.servers.lockDir, 'servers.lock'), prefix) } : null,
  }
}
