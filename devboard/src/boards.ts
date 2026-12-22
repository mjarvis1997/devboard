// The registry of running devboards on this machine. See docs/devboard.md#other-boards.
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, uptime } from 'node:os'
import { join } from 'node:path'
import { devboardHome } from './home'
import type { BoardRef } from './types'

interface Entry extends BoardRef {
  pid: number
  boot: number
}

export function boardsDir(env: Record<string, string | undefined> = process.env, home: string = homedir()): string {
  return join(devboardHome(env, home), 'boards')
}

// When this machine last booted, in ms since the epoch.
export function bootTime(): number {
  return Date.now() - uptime() * 1000
}

const fileOf = (dir: string, port: number) => join(dir, `${port}.json`)

export function registerBoard(dir: string, entry: Entry) {
  mkdirSync(dir, { recursive: true })
  // Write then rename, so a reader never sees half a file.
  const tmp = join(dir, `.${entry.port}.${entry.pid}.tmp`)
  writeFileSync(tmp, JSON.stringify({ name: entry.name, port: entry.port, pid: entry.pid, boot: entry.boot }))
  renameSync(tmp, fileOf(dir, entry.port))
}

// `boot` is missing from an entry an older devboard wrote.
type Read = Omit<Entry, 'boot'> & { boot?: number }

function parse(text: string): Read | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof raw !== 'object' || raw === null) return null
  const { name, port, pid, boot } = raw as Record<string, unknown>
  if (typeof name !== 'string') return null
  if (typeof port !== 'number' || !Number.isInteger(port) || port <= 0 || port > 65535) return null
  if (typeof pid !== 'number' || !Number.isInteger(pid)) return null
  if (boot !== undefined && (typeof boot !== 'number' || !Number.isFinite(boot))) return null
  return { name, port, pid, boot }
}

function readEntry(file: string): Read | null {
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

// The other running boards, by name then port. An entry whose pid is gone or that is from another boot is deleted.
export function readBoards(dir: string, selfPort: number, alive: (pid: number) => boolean = pidAlive, boot: number = bootTime()): BoardRef[] {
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
    // A pid from before a reboot may belong to another process now.
    if (entry.boot === undefined || Math.abs(entry.boot - boot) > 60_000 || !alive(entry.pid)) {
      rmSync(file, { force: true })
      continue
    }
    if (entry.port !== selfPort) boards.push({ name: entry.name, port: entry.port })
  }
  return boards.sort((a, b) => a.name.localeCompare(b.name) || a.port - b.port)
}
