// Maps a project board's Status options onto the names devboard reads (STATUS), for the setup
// skill's board step. See docs/devboard.md#project-board. Shared-safe: no Bun/Node imports.
import { STATUS, type Status } from './traces'

export type BoardOption = { id: string; name: string; color: string; description: string }
// ProjectV2SingleSelectFieldOptionInput: an option sent without its id is new, and items on the old one lose their Status.
export type OptionInput = { id?: string; name: string; color: string; description: string }
export type Row = { from: string | null; to: string; action: 'keep' | 'rename' | 'add' }
export type StatusPlan = { changes: boolean; rows: Row[]; options: OptionInput[] }

// Default-template and common names for devboard's Status values, lower-cased.
const SYNONYMS: Record<string, Status> = { ready: STATUS.todo, todo: STATUS.todo, doing: STATUS.inProgress }

const TIERS: ((option: string, wanted: Status) => boolean)[] = [
  (o, w) => o === w,
  (o, w) => o.toLowerCase() === w.toLowerCase(),
  (o, w) => SYNONYMS[o.toLowerCase()] === w,
]

// The full option list for updateProjectV2Field: every current option with its id, in board order,
// renamed where it matches a Status, then any Status with no match added.
export function planStatusOptions(current: BoardOption[]): StatusPlan {
  const target = new Map<number, Status>()
  const missing: Status[] = Object.values(STATUS)
  // Tier by tier across all names, so an exact match is never taken by another name's looser one.
  for (const matches of TIERS) {
    for (const wanted of [...missing]) {
      const i = current.findIndex((o, k) => !target.has(k) && matches(o.name, wanted))
      if (i === -1) continue
      target.set(i, wanted)
      missing.splice(missing.indexOf(wanted), 1)
    }
  }
  const rows: Row[] = []
  const options: OptionInput[] = []
  current.forEach((o, i) => {
    const to = target.get(i) ?? o.name
    rows.push({ from: o.name, to, action: to === o.name ? 'keep' : 'rename' })
    options.push({ id: o.id, name: to, color: o.color, description: o.description })
  })
  for (const name of missing) {
    rows.push({ from: null, to: name, action: 'add' })
    options.push({ name, color: 'GRAY', description: '' })
  }
  return { changes: rows.some((r) => r.action !== 'keep'), rows, options }
}

// The Status field's options as JSON (a bare array); null when it is not that shape.
export function parseBoardOptions(json: string): BoardOption[] | null {
  let v: unknown
  try {
    v = JSON.parse(json)
  } catch {
    return null
  }
  if (!Array.isArray(v)) return null
  const out: BoardOption[] = []
  for (const o of v) {
    if (typeof o !== 'object' || o === null) return null
    const { id, name, color, description } = o as Record<string, unknown>
    if (typeof id !== 'string' || !id || typeof name !== 'string' || typeof color !== 'string') return null
    if (description != null && typeof description !== 'string') return null
    out.push({ id, name, color, description: description ?? '' })
  }
  return out
}
