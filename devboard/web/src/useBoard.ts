import { useEffect, useState } from 'react'
import type { Snapshot } from '../../src/types'
import { api } from './base'

// The live snapshot: /api/state once, then every push from /api/events.
export function useBoard(): { board: Snapshot | null; connected: boolean } {
  const [board, setBoard] = useState<Snapshot | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    fetch(api('/api/state')).then(async (r) => r.ok && setBoard(await r.json())).catch(() => {})
    const events = new EventSource(api('/api/events'))
    events.addEventListener('state', (e) => setBoard(JSON.parse((e as MessageEvent).data)))
    events.onopen = () => setConnected(true)
    // EventSource reconnects by itself; just show that it is down meanwhile.
    events.onerror = () => setConnected(false)
    return () => events.close()
  }, [])

  return { board, connected }
}

export type ActionResult = { ok: true } | { ok: false; error: string; confirm: boolean }

// path is below the repo prefix, such as /api/launch.
export async function post(path: string, body: object): Promise<ActionResult> {
  try {
    const r = await fetch(api(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const json = await r.json().catch(() => ({}))
    return r.ok ? { ok: true } : { ok: false, error: json.error ?? `HTTP ${r.status}`, confirm: json.confirm === true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), confirm: false }
  }
}
