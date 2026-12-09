// The registry of running devboards on this machine. See docs/devboard.md#other-boards.
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BoardRef } from './types'

interface Entry extends BoardRef {
  pid: number
}

// Beside, not inside, the per-repo state dirs, whose names are repo names.
export function boardsDir(env: Record<string, string | undefined> = process.env): string {
  return join((env.TMPDIR ?? '/tmp').replace(/\/$/, ''), 'devboard-boards')
}

const fileOf = (dir: string, port: number) => join(dir, `${port}.json`)

export function registerBoard(dir: string, entry: Entry) {
  mkdirSync(dir, { recursive: true })
  // Write then rename, so a reader never sees half a file.
  const tmp = join(dir, `.${entry.port}.${entry.pid}.tmp`)
  writeFileSync(tmp, JSON.stringify({ name: entry.name, port: entry.port, pid: entry.pid }))
  renameSync(tmp, fileOf(dir, entry.port))
}

function parse(text: string): Entry | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof raw !== 'object' || raw === null) return null
  const { name, port, pid } = raw as Record<string, unknown>
  if (typeof name !== 'string') return null
  if (typeof port !== 'number' || !Number.isInteger(port) || port <= 0 || port > 65535) return null
  if (typeof pid !== 'number' || !Number.isInteger(pid)) return null
  return { name, port, pid }
}

function readEntry(file: string): Entry | null {
  try {
    return parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

// Only when the file still holds this pid: a board restarted on the port owns it now.
export function unregisterBoard(dir: string, port: number, pid: number) {
  try {
    if (readEntry(fileOf(dir, port))?.pid === pid) rmSync(fileOf(dir, port), { force: true })
  } catch {
    // Best-effort: readers drop a dead pid's entry anyway.
  }
}

export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}

// The other running boards, by name then port. An entry whose pid is gone is deleted.
export function readBoards(dir: string, selfPort: number, alive: (pid: number) => boolean = pidAlive): BoardRef[] {
  let names: string[]
  try {
    names = readdirSync(dir)
  } catch {
    return []
  }
  const boards: BoardRef[] = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    const file = join(dir, name)
    const entry = readEntry(file)
    if (!entry) continue
    if (!alive(entry.pid)) {
      rmSync(file, { force: true })
      continue
    }
    if (entry.port !== selfPort) boards.push({ name: entry.name, port: entry.port })
  }
  return boards.sort((a, b) => a.name.localeCompare(b.name) || a.port - b.port)
}
