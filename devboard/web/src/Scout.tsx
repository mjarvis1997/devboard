// The Scout control: a header icon whose popover launches /devboard:scout code, or shows the live <prefix>-scout session.
// What scouting is: docs/dev/scout.md; the control: docs/devboard.md.
import { useEffect, useRef, useState } from 'react'
import { finished } from '../../src/finished'
import { sessionName } from '../../src/names'
import type { Snapshot } from '../../src/types'
import { Actions, CLOSE_HINT, JoinButton, sessionLabel, sessionTone, stopAction } from './actions'

// The values are the category names the scout skill's code lens accepts (.claude/skills/scout/code.md).
const CATEGORIES = [
  { value: '', label: 'All categories' },
  { value: 'security', label: 'Correctness & security' },
  { value: 'docs', label: 'Docs & tests' },
  { value: 'deps', label: 'Deps & performance' },
  { value: 'structure', label: 'Structure & duplication' },
]
// Matches ARGS_MAX in src/server.ts, less the quotes.
const FOCUS_MAX = 190

function Panel({ board }: { board: Snapshot }) {
  const [category, setCategory] = useState('')
  const [focus, setFocus] = useState('')
  const name = sessionName(board.sessionPrefix, 'scout', null)
  const live = board.sessions.find((s) => s.name === name && s.state !== 'ended')

  if (live) {
    const stop = stopAction(live)
    const done = finished(live, undefined, board.scoutReports)
    return (
      <div className="text-sm">
        <p>
          <code className="text-zinc-200">{name}</code>{' '}
          <span className={sessionTone(live)}>{sessionLabel(live, undefined, null, board.scoutReports)}</span>
        </p>
        <Actions
          actions={stop ? [done ? { ...stop, label: 'Close', hint: CLOSE_HINT, danger: false } : stop] : []}
          lead={live.remoteUrl ? <JoinButton url={live.remoteUrl} /> : undefined}
        />
      </div>
    )
  }

  // Free text replaces the category; double quotes would close the skill argument's own.
  const text = focus.trim().replace(/"/g, "'")
  const args = text ? `"${text}"` : category
  return (
    <div className="space-y-2 text-sm">
      <p className="text-zinc-300">Audit code merged since the last full run for up to five findings, filed as one report issue.</p>
      <select
        value={category}
        disabled={text !== ''}
        onChange={(e) => setCategory(e.target.value)}
        className="w-full rounded bg-zinc-800 px-2 py-1 text-zinc-200 disabled:opacity-50"
      >
        {CATEGORIES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      <input
        value={focus}
        maxLength={FOCUS_MAX}
        onChange={(e) => setFocus(e.target.value)}
        placeholder="or a free-text focus (optional)"
        className="w-full rounded bg-zinc-800 px-2 py-1 text-zinc-200 placeholder:text-zinc-500"
      />
      <Actions
        actions={[{ label: 'Scout', path: '/api/launch', body: { verb: 'scout', args }, hint: `Start a Claude session running /devboard:scout code${args ? ` ${args}` : ''}` }]}
      />
    </div>
  )
}

export function ScoutButton({ board }: { board: Snapshot }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  const live = board.sessions.find((s) => s.name === sessionName(board.sessionPrefix, 'scout', null) && s.state !== 'ended')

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

  return (
    // Click only, unlike Activity: a hover popover would close while you type a focus.
    <span ref={ref} className="relative inline-block">
      <button
        aria-label="Scout"
        title="Scout"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`rounded p-1 hover:bg-zinc-800 hover:text-sky-300 ${live ? sessionTone(live) : 'text-zinc-400'}`}
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M15.5 8.5 L13.5 13.5 L8.5 15.5 L10.5 10.5 Z" fill="currentColor" />
        </svg>
      </button>
      {open && (
        <div className="absolute top-full right-0 z-20 pt-1">
          <div className="w-72 max-w-[calc(100vw-2rem)] rounded-lg bg-zinc-900 p-3 font-normal text-zinc-200 shadow-xl ring-1 ring-zinc-700">
            <Panel board={board} />
          </div>
        </div>
      )}
    </span>
  )
}
