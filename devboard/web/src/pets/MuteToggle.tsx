// The cat page's sound toggle. Sound and notifications are on by default: the first click or key anywhere on the page unlocks audio and asks for notification permission.
import { useEffect, useState } from 'react'
import { canNotify } from './alerts'
import { audioLocked, unlockAudio } from './meow'

const KEY = 'devboard.pets.muted'

export function readMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

function saveMuted(muted: boolean) {
  try {
    localStorage.setItem(KEY, muted ? '1' : '0')
  } catch {
    // Private mode or blocked storage: the toggle still works for this visit.
  }
}

function Speaker({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 9 h4 l5 -4 v14 l-5 -4 h-4 Z" fill="currentColor" />
      {on ? <path d="M16 9 q2 3 0 6 M18.5 6.5 q4 5.5 0 11" /> : <path d="M16 9 l5 6 M21 9 l-5 6" />}
    </svg>
  )
}

async function enable(): Promise<void> {
  await unlockAudio()
  if (canNotify() && Notification.permission === 'default') await Notification.requestPermission()
}

export function MuteToggle({ muted, onChange }: { muted: boolean; onChange: (muted: boolean) => void }) {
  const [locked, setLocked] = useState(audioLocked)

  // Browsers only allow audio after a user gesture, so arm on the first one anywhere.
  useEffect(() => {
    if (muted || !locked) return
    const arm = () => void enable().then(() => setLocked(audioLocked()))
    const events = ['pointerdown', 'keydown'] as const
    for (const e of events) document.addEventListener(e, arm, { once: true, capture: true })
    return () => {
      for (const e of events) document.removeEventListener(e, arm, { capture: true })
    }
  }, [muted, locked])

  async function click() {
    // Unmuted but still locked: this click only enables sound.
    const next = locked ? false : !muted
    if (!next) {
      await enable()
      setLocked(audioLocked())
    }
    saveMuted(next)
    onChange(next)
  }

  const label = muted ? 'Unmute' : locked ? 'Enable sound' : 'Mute'
  // Over plain http (the tailnet) only the meow can play.
  const hint = canNotify() ? '' : ' (notifications need localhost; sound only here)'
  return (
    <button
      onClick={click}
      title={label + hint}
      aria-label={label}
      className={`rounded p-1 hover:bg-zinc-800 ${muted ? 'text-zinc-500' : locked ? 'animate-pulse text-amber-300' : 'text-zinc-300'}`}
    >
      <Speaker on={!muted && !locked} />
    </button>
  )
}
