// The repo name in the header, a menu of the repos on this board server: switch, see what each wants, remove. See docs/board.md.
import { useCallback, useEffect, useRef, useState } from 'react'
import { repoBase } from './base'
import { othersAttention, rowStatus, type RepoRow } from './repos'

const NAME = 'text-lg font-semibold text-zinc-200'
const REFRESH_MS = 5000

function Badge({ n }: { n: number }) {
  if (n <= 0) return null
  return <span className="rounded-full bg-amber-500 px-1.5 text-xs font-bold leading-4 text-zinc-950">{n}</span>
}

export function Switcher({ repo }: { repo: string }) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<RepoRow[]>([])
  const ref = useRef<HTMLSpanElement>(null)
  const current = repoBase().slice(1)

  const load = useCallback(() => {
    fetch('/_devboard/repos')
      .then((r) => (r.ok ? r.json() : []))
      .then(setRows)
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, REFRESH_MS)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const remove = async (key: string) => {
    if (!confirm(`Remove ${key} from the board? Its sessions keep running.`)) return
    const r = await fetch('/_devboard/remove', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).catch(() => null)
    if (!r?.ok) {
      alert(`Could not remove ${key}: ${r ? ((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`) : 'the board did not answer'}`)
      return
    }
    if (key === current) window.location.href = '/'
    else load()
  }

  return (
    <span ref={ref} className="relative inline-block">
      <button
        title="Switch repo"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${NAME} inline-flex items-center gap-1 rounded px-1 hover:bg-zinc-800 hover:text-sky-300`}
      >
        {repo}
        <Badge n={othersAttention(rows, current)} />
        <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M2.5 4.5 L6 8 L9.5 4.5" />
        </svg>
      </button>
      {open && (
        <div className="absolute top-full left-0 z-20 pt-1">
          <ul role="menu" className="min-w-48 max-w-[calc(100vw-2rem)] rounded-lg bg-zinc-900 p-1 text-sm font-normal text-zinc-200 shadow-xl ring-1 ring-zinc-700">
            {rows.map((r) => {
              const status = rowStatus(r)
              const row = 'flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1'
              const label = (
                <>
                  <span className="w-3 shrink-0 text-sky-300">{r.key === current ? '✓' : ''}</span>
                  <span className="truncate">{r.name}</span>
                  <Badge n={r.attention} />
                  {status && <span className="text-xs text-zinc-500">{status.word}</span>}
                </>
              )
              return (
                <li key={r.key} role="none" className="flex items-center gap-1">
                  {status ? (
                    <span role="menuitem" aria-disabled title={status.title} className={`${row} text-zinc-500`}>
                      {label}
                    </span>
                  ) : (
                    <a role="menuitem" href={`/${r.key}/`} title={r.key} className={`${row} hover:bg-zinc-800 hover:text-sky-300`}>
                      {label}
                    </a>
                  )}
                  <button title={`Remove ${r.key} from the board`} aria-label={`Remove ${r.key}`} onClick={() => void remove(r.key)} className="rounded px-1.5 py-1 text-zinc-500 hover:bg-zinc-800 hover:text-red-400">
                    ×
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </span>
  )
}
