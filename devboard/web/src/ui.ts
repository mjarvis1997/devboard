// The board's shared look (stage hues, surfaces, chips, buttons): docs/devboard.md#the-page.
import type { Stage } from '../../src/types'

export interface StageTone {
  label: string
  text: string
  dot: string
  pill: string
  bar: string
  ring: string
  fill: string
}

// Literal class strings, so Tailwind's scanner sees every one.
export const STAGE_TONE: Record<Stage, StageTone> = {
  todo: {
    label: 'To Do',
    text: 'text-zinc-400',
    dot: 'bg-zinc-400',
    pill: 'bg-zinc-400/10 text-zinc-300',
    bar: 'bg-zinc-400',
    ring: 'ring-2 ring-zinc-400',
    fill: 'bg-zinc-300 text-zinc-950 hover:bg-zinc-200',
  },
  planning: {
    label: 'Planning',
    text: 'text-violet-400',
    dot: 'bg-violet-400',
    pill: 'bg-violet-400/10 text-violet-400',
    bar: 'bg-violet-400',
    ring: 'ring-2 ring-violet-400',
    fill: 'bg-violet-400 text-violet-950 hover:bg-violet-300',
  },
  plan_review: {
    label: 'Plan ready',
    text: 'text-sky-400',
    dot: 'bg-sky-400',
    pill: 'bg-sky-400/10 text-sky-400',
    bar: 'bg-sky-400',
    ring: 'ring-2 ring-sky-400',
    fill: 'bg-sky-400 text-sky-950 hover:bg-sky-300',
  },
  working: {
    label: 'Working',
    text: 'text-emerald-400',
    dot: 'bg-emerald-400',
    pill: 'bg-emerald-400/10 text-emerald-400',
    bar: 'bg-emerald-400',
    ring: 'ring-2 ring-emerald-400',
    fill: 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300',
  },
  work_review: {
    label: 'Work review',
    text: 'text-pink-400',
    dot: 'bg-pink-400',
    pill: 'bg-pink-400/10 text-pink-400',
    bar: 'bg-pink-400',
    ring: 'ring-2 ring-pink-400',
    fill: 'bg-pink-400 text-pink-950 hover:bg-pink-300',
  },
  done: {
    label: 'Done',
    text: 'text-zinc-500',
    dot: 'bg-zinc-500',
    pill: 'bg-zinc-500/10 text-zinc-400',
    bar: 'bg-zinc-500',
    ring: 'ring-2 ring-zinc-500',
    fill: 'bg-zinc-400 text-zinc-950 hover:bg-zinc-300',
  },
}

export const PANEL = 'rounded-2xl bg-zinc-900 p-4'
export const CARD = 'rounded-xl bg-zinc-900 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
export const CHIP = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium'
export const BUTTON = 'inline-block rounded-lg px-3 py-1 text-xs font-medium disabled:opacity-50'
export const BUTTON_NEUTRAL = 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
export const BUTTON_PRIMARY = 'bg-sky-400 text-sky-950 hover:bg-sky-300'

// The header's round icon buttons (Cat room, Activity).
export const ICON_BUTTON = 'inline-flex h-[34px] w-[34px] items-center justify-center rounded-full bg-zinc-800 text-zinc-400'
