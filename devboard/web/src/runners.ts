// What each runner type supports, from the snapshot, for the Join buttons and waiting rows below the page's root.
import { createContext, useContext } from 'react'
import type { RunnerSupports } from '../../src/runners'
import type { Session } from '../../src/types'

export const Runners = createContext<Record<string, RunnerSupports>>({})

export function useSupports(s: Session): RunnerSupports | null {
  return useContext(Runners)[s.runner] ?? null
}

// Whether a session gets a Join button now: its link is known, or its runner has none and Join copies tmux attach.
export function joinable(s: Session, runners: Record<string, RunnerSupports>): boolean {
  return s.state !== 'ended' && (s.joinUrl !== null || !runners[s.runner]?.join)
}

// The clipboard API needs a secure context, which a tailnet http URL is not, so fall back to a selected textarea.
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text)
  const area = document.createElement('textarea')
  area.value = text
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  document.execCommand('copy')
  area.remove()
}
