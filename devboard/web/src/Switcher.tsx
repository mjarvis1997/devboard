// The repo name in the header, a menu of the other running devboards when there are any. See docs/devboard.md#other-boards.
import { useEffect, useRef, useState } from 'react'
import type { BoardRef } from '../../src/types'
import { boardUrl } from './servedApp'

const NAME = 'inline-flex items-center gap-1 rounded-full bg-zinc-800/70 px-3 py-1 text-sm font-medium text-zinc-200'

export function Switcher({ repo, boards }: { repo: string; boards: BoardRef[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)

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

  if (boards.length === 0) return <span className={NAME}>{repo}</span>

  return (
    <span ref={ref} className="relative inline-block">
      <button
        title="Switch to another devboard"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${NAME} hover:bg-zinc-700 hover:text-sky-300`}
      >
        {repo}
        <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M2.5 4.5 L6 8 L9.5 4.5" />
        </svg>
      </button>
      {open && (
        <div className="absolute top-full left-0 z-20 pt-1.5">
          <ul role="menu" className="min-w-40 max-w-[calc(100vw-2rem)] rounded-xl bg-zinc-900 p-1.5 text-sm font-normal text-zinc-200 shadow-2xl ring-1 ring-zinc-800">
            {boards.map((b) => (
              <li key={b.port} role="none">
                <a role="menuitem" href={boardUrl(b.port)} className="block truncate rounded-lg px-2.5 py-1.5 hover:bg-zinc-800 hover:text-sky-300">
                  {b.name}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </span>
  )
}
