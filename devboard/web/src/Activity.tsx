// The PR activity heatmap: an icon at the top right of the page that opens on hover or tap.
// What it counts: docs/devboard.md.
import { useEffect, useRef, useState } from 'react'
import { ACTIVITY_DAYS, activityLevel, activityWeeks, localDate, prKind, type ActivityDay, type PrKind } from '../../src/activity'
import type { Snapshot } from '../../src/types'
import { ICON_BUTTON } from './ui'

const LEVELS = ['bg-zinc-800', 'bg-emerald-900', 'bg-emerald-700', 'bg-emerald-500', 'bg-emerald-300']
const KIND_TONES: Record<PrKind, string> = {
  work: 'bg-sky-900 text-sky-200',
  other: 'bg-zinc-800 text-zinc-300',
}
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', '']

function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

function plural(n: number): string {
  return `${n} PR${n === 1 ? '' : 's'}`
}

export function ActivityPanel({ activity, branchPrefix }: { activity: Snapshot['activity']; branchPrefix: string }) {
  const weeks = activityWeeks(activity.prs, new Date())
  const days = weeks.flat().filter((d): d is ActivityDay => d !== null)
  const total = days.reduce((n, d) => n + d.prs.length, 0)
  // Hover previews a day; a click or tap pins it, so the pointer can travel to its links.
  const [pinned, setPinned] = useState(localDate(new Date()))
  const [hovered, setHovered] = useState<string | null>(null)
  const selected = hovered ?? pinned
  const day = days.find((d) => d.date === selected)

  return (
    <div className="w-80 max-w-[calc(100vw-2rem)] rounded-lg bg-zinc-900 p-3 text-sm font-normal text-zinc-200 shadow-xl ring-1 ring-zinc-700">
      <p className="mb-2 text-zinc-300">
        {plural(total)} merged in the last {ACTIVITY_DAYS} days
      </p>
      <div className="flex gap-1" onPointerLeave={() => setHovered(null)}>
        <div className="grid grid-rows-7 gap-[3px] pr-1 text-[10px] leading-4 text-zinc-500">
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="h-4">
              {w}
            </span>
          ))}
        </div>
        {weeks.map((week, i) => (
          <div key={i} className="grid grid-rows-7 gap-[3px]">
            {week.map((d, j) =>
              d ? (
                <button
                  key={d.date}
                  aria-label={`${dayLabel(d.date)}: ${plural(d.prs.length)}`}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(d.date)}
                  onFocus={() => setPinned(d.date)}
                  onClick={() => setPinned(d.date)}
                  className={`h-4 w-4 rounded-sm ${LEVELS[activityLevel(d.prs.length)]} ${d.date === selected ? 'ring-2 ring-sky-400' : ''}`}
                />
              ) : (
                <span key={j} className="h-4 w-4" />
              ),
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 flex items-center justify-end gap-[3px] text-[10px] text-zinc-500">
        Less
        {LEVELS.map((c) => (
          <span key={c} className={`h-2.5 w-2.5 rounded-sm ${c}`} />
        ))}
        More
      </div>
      {day && (
        <div className="mt-2 border-t border-zinc-800 pt-2">
          <p className="mb-1 font-medium">
            {dayLabel(day.date)} · {plural(day.prs.length)}
          </p>
          {day.prs.length === 0 ? (
            <p className="text-zinc-500">Nothing merged.</p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {day.prs.map((pr) => {
                const kind = prKind(pr, branchPrefix)
                return (
                  <li key={pr.number} className="flex items-baseline gap-1.5">
                    <span className={`shrink-0 rounded px-1 text-[10px] font-medium ${KIND_TONES[kind]}`}>{kind}</span>
                    <a href={pr.url} target="_blank" rel="noreferrer" className="min-w-0 text-zinc-200 hover:underline">
                      <span className="text-sky-400">#{pr.number}</span> {pr.title}
                    </a>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
      {activity.error && <p className="mt-2 text-xs text-red-400">Fetching merged PRs failed: {activity.error}</p>}
    </div>
  )
}

export function ActivityButton({ activity, branchPrefix }: { activity: Snapshot['activity']; branchPrefix: string }) {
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

  return (
    <span
      ref={ref}
      className="relative inline-block"
      // Mouse only: a tap also fires pointerenter, which would fight the click toggle.
      onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)}
    >
      <button
        aria-label="PR activity"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${ICON_BUTTON} hover:bg-zinc-700 hover:text-emerald-400`}
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden>
          <rect x="1" y="1" width="6" height="6" rx="1" opacity="0.4" />
          <rect x="9" y="1" width="6" height="6" rx="1" />
          <rect x="1" y="9" width="6" height="6" rx="1" />
          <rect x="9" y="9" width="6" height="6" rx="1" opacity="0.7" />
        </svg>
      </button>
      {open && (
        // pt-1 rather than a margin, so the pointer can cross into the panel without leaving.
        <div className="absolute top-full right-0 z-20 pt-1">
          <ActivityPanel activity={activity} branchPrefix={branchPrefix} />
        </div>
      )}
    </span>
  )
}
