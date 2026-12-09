// The /pets page: the cat room as a lofi study room in three.js, over the board's live state. What it shows: docs/devboard.md (Cat room).
import { useEffect, useMemo, useRef, useState } from 'react'
import { buildRoom, isGeneric, newNeeds, soundingSpots, type Cat, type Need, type Room, type SoundSpot, type StationCat } from '../../../src/pets'
import type { Session, Snapshot } from '../../../src/types'
import { groupByOwner, ownerAvatars, waitingRows } from '../../../src/waiting'
import { Actions, JoinButton, sessionActions, sessionLabel } from '../actions'
import { ActivityPanel } from '../Activity'
import { Card, Link, ago } from '../Card'
import { servedAppUrl } from '../servedApp'
import { useBoard } from '../useBoard'
import { WaitingGroups } from '../Waiting'
import { MuteToggle, readMuted } from './MuteToggle'
import { attachGestures, type Gestures } from './gestures'
import { alertNeeds } from './alerts'
import { Ambience } from './ambience'
import type { NowPlaying } from '../../../src/radio'
import { Radio } from './radio'
import { BASKET_MAX, LofiRoom, ZOOM, type Pick, type Spot } from './scene'
import { power } from './servers'
import { Typing } from './typing'
import { Purr } from './purr'
import { Hum } from './hum'
import { Paper } from './paper'
import { Scratch } from './scratch'
import { NEED_TEXT } from './words'
import './pets.css'

const SPOT_LABEL: Record<Spot, string> = {
  backlog: 'Bed: backlog',
  bed: 'Bed: to do',
  mirror: 'Mirror: refining',
  map: 'Map: planning',
  door: 'Door: waiting on your review (plan or work PR)',
  stretch: 'Mat: ready to work',
  desk: 'Desk: working',
  post: 'Scratching post: test DB',
  tree: 'Cat tree: dev servers',
  basket: 'Basket: recently completed',
  record: 'Record player: lofi hip-hop radio on / off',
  whiteboard: 'Whiteboard: waiting on you (click for the list)',
}

interface Sound {
  set(on: boolean): void
  close(): void
}

const newSounds = (): Record<SoundSpot, Sound> => ({ desk: new Typing(), mirror: new Purr(), map: new Paper(), post: new Scratch(), tree: new Hum() })

const NEED_ICON: Record<Need, string> = { food: '🐟', water: '💧', hungry: '🍗', play: '🧶', pets: '💗' }

// The basket opens the PR heatmap; its sleeping cats have no cards, as too many sit too close to hover one by one.
const BASKET = 'basket'
// A server's card is keyed by its session's name after this prefix.
const SERVER = 'server:'

type Tone = 'waiting' | 'active' | 'stale'

// The same tones as the board's sessions: yellow when the cat waits on you, green while Claude is busy on it; red, like the card's badge, for a stale claim.
const TONE = {
  waiting: { text: 'text-amber-300', dot: 'bg-amber-400' },
  active: { text: 'text-emerald-300', dot: 'bg-emerald-400' },
  stale: { text: 'text-red-300', dot: 'bg-red-400' },
}

const tone = (cat: Cat): Tone | null => (cat.stale ? 'stale' : cat.need ? 'waiting' : cat.active ? 'active' : null)

function serverTone(s: Session): Tone | null {
  const pw = power(s)
  return pw === 'running' ? 'active' : pw === 'idle' ? 'waiting' : null
}

const Dot = ({ tone }: { tone: Tone }) => <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${TONE[tone].dot}`} />

function Status({ cat }: { cat: Cat }) {
  const t = tone(cat)
  if (!t) return null
  return (
    <p className={`mt-1 flex items-center gap-1.5 ${TONE[t].text}`}>
      <Dot tone={t} />
      {cat.stale ? (
        <>
          <span className="text-lg leading-none">😾</span>
          Mad: stale claim, no session is running
        </>
      ) : cat.need ? (
        <>
          <span className="text-lg leading-none">{NEED_ICON[cat.need]}</span>
          {NEED_TEXT[cat.need]}
        </>
      ) : (
        `${cat.active} session running`
      )}
    </p>
  )
}

// The cat's name, place, and status over the board's card for its issue, with Join (the session it waits on, else any live one) leading the buttons.
function CatCard({ cat, place, board }: { cat: StationCat; place: string; board: Snapshot }) {
  if (isGeneric(cat))
    return (
      <>
        <p className="font-semibold text-zinc-100">Someone's terminal</p>
        <p className="mt-1 text-xs text-zinc-400">{place}, from a command run outside a ticket session.</p>
      </>
    )
  const issue = board.issues.find((i) => i.number === cat.issue)
  const live = board.sessions.filter((s) => s.issue === cat.issue && s.state !== 'ended')
  const join = cat.target?.kind === 'session' ? cat.target.url : live.find((s) => s.remoteUrl)?.remoteUrl
  return (
    <>
      <p className="font-semibold text-zinc-100">{cat.look.name}</p>
      <p className="text-xs text-zinc-400">{place}</p>
      <Status cat={cat} />
      {issue && (
        <div className="mt-2">
          <Card
            key={cat.issue}
            issue={issue}
            live={live}
            servingIssue={board.stations.servers?.holder?.issue ?? null}
            canServe={board.stations.servers !== null}
            reports={board.scoutReports}
            lead={join ? <JoinButton url={join} /> : undefined}
          />
        </div>
      )}
    </>
  )
}

// A server's session: its state, Join, and its Stop (or Close once its skill is done), like a row of the board's Sessions list.
function ServerCard({ session: s, board }: { session: Session; board: Snapshot }) {
  const issue = board.issues.find((i) => i.number === s.issue)
  const t = serverTone(s)
  const label = s.state === 'ended' ? 'ended' : sessionLabel(s, issue, board.stations.servers?.holder?.issue ?? null, board.scoutReports)
  return (
    <>
      <p className="font-semibold text-zinc-100">{s.name}</p>
      <p className="text-xs text-zinc-400">
        {issue ? (
          <>
            Server: <Link href={issue.url}>#{issue.number}</Link> {issue.title}
          </>
        ) : (
          `Server: ${s.verb ?? 'Claude'} session`
        )}
      </p>
      <p className={`mt-1 flex items-center gap-1.5 ${t ? TONE[t].text : 'text-zinc-500'}`}>
        {t && <Dot tone={t} />}
        {label}
        <span className="text-xs text-zinc-500">
          · {s.lastEvent ?? 'no events yet'} {ago(s.lastEventAt)}
        </span>
      </p>
      <Actions key={s.name} actions={sessionActions(s, issue, board.scoutReports)} lead={s.state !== 'ended' ? <JoinButton url={s.remoteUrl} /> : undefined} />
    </>
  )
}

// A hover preview lets the pointer through: over the canvas it keeps the hover alive, where taking it would close the preview and reopen it, over and over.
const passThrough = (preview?: boolean) => (preview ? 'pointer-events-none' : '')

function CardDialog({ hidden, preview, onClose, children }: { hidden?: boolean; preview?: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      role="dialog"
      className={`absolute inset-x-3 bottom-20 z-40 mx-auto max-w-sm rounded-lg bg-zinc-800 p-3 text-sm text-zinc-300 shadow-xl ring-1 ring-zinc-700 ${hidden ? 'hidden' : ''} ${passThrough(preview)}`}
    >
      <button onClick={onClose} aria-label="Close" className="absolute top-1.5 right-2.5 text-lg text-zinc-500 hover:text-zinc-200">
        ×
      </button>
      {children}
    </div>
  )
}

// Hung from the top, clear of the basket, so its squares stay put as the day list below them changes length.
function BasketDialog({ activity, hidden, preview, onClose }: { activity: Snapshot['activity']; hidden?: boolean; preview?: boolean; onClose: () => void }) {
  return (
    <div role="dialog" className={`absolute inset-x-3 top-20 z-40 mx-auto w-fit ${hidden ? 'hidden' : ''} ${passThrough(preview)}`}>
      <button onClick={onClose} aria-label="Close" className="absolute top-1.5 right-2.5 z-10 text-lg text-zinc-500 hover:text-zinc-200">
        ×
      </button>
      <ActivityPanel activity={activity} />
    </div>
  )
}

function spotLabel(spot: Spot, room: Room | null): string {
  if (spot === 'tree') return room?.tree ? 'Cat tree: dev servers (click to open the served app)' : 'Cat tree: dev servers (free)'
  if (spot === 'basket' && room && room.basket.length > BASKET_MAX) return `${SPOT_LABEL.basket} (${room.basket.length}, showing ${BASKET_MAX})`
  return SPOT_LABEL[spot]
}

function needCounts(room: Room): [Need, number][] {
  const counts = new Map<Need, number>()
  const cats = [...Object.values(room.zones).flat(), room.tree, room.post.holder, ...room.post.queue]
  for (const c of cats) if (c && !isGeneric(c) && c.need) counts.set(c.need, (counts.get(c.need) ?? 0) + 1)
  return [...counts]
}

const ZOOM_KEY = 'devboard.pets.zoom'

function readZoom(): number {
  try {
    return Number(localStorage.getItem(ZOOM_KEY)) || ZOOM.initial
  } catch {
    return ZOOM.initial
  }
}

function saveZoom(zoom: number) {
  try {
    localStorage.setItem(ZOOM_KEY, zoom.toFixed(2))
  } catch {
    // Private mode or blocked storage: zoom still works for this visit.
  }
}

// Ticks the header clock and lets an idle cat turn hungry between board updates.
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [])
  return now
}

const SONG_POLL_MS = 20_000

// What the playing station is on, asked of the server (the browser can't read a stream's titles); null while off.
function useNowPlaying(station: number | null): NowPlaying | null {
  const [song, setSong] = useState<NowPlaying | null>(null)
  useEffect(() => {
    setSong(null)
    if (station == null) return
    let live = true
    const ask = () =>
      fetch(`/api/radio/${station}`)
        .then((r) => r.json() as Promise<{ now: NowPlaying | null }>)
        .then((r) => live && setSong(r.now))
        .catch(() => {})
    void ask()
    const id = setInterval(ask, SONG_POLL_MS)
    return () => {
      live = false
      clearInterval(id)
    }
  }, [station])
  return song
}

export function Pets() {
  const { board, connected } = useBoard()
  const now = useNow()
  const room = useMemo(() => (board ? buildRoom(board, now) : null), [board, now])
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<LofiRoom | null>(null)
  const ambience = useRef<Ambience | null>(null)
  const radio = useRef<Radio | null>(null)
  const sounds = useRef<Record<SoundSpot, Sound> | null>(null)
  const gestures = useRef<Gestures | null>(null)
  const prev = useRef<Room | null>(null)
  const [muted, setMuted] = useState(readMuted)
  const [music, setMusic] = useState(false)
  const [station, setStation] = useState(0)
  const song = useNowPlaying(music ? station : null)
  const [open, setOpen] = useState<string | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const waiting = useMemo(() => (board ? waitingRows(board) : []), [board])
  const [hover, setHover] = useState<{ x: number; y: number; label: string; tone: Tone | null } | null>(null)
  // The cat whose card (or BASKET, the heatmap) previews under the mouse; it shows in the pinned card's spot until the pointer leaves.
  const [preview, setPreview] = useState<string | null>(null)
  const shown = preview ?? open
  const time = new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

  useEffect(() => {
    const el = canvas.current!
    const s = (scene.current = new LofiRoom(el, readZoom()))
    const g = (gestures.current = attachGestures(el, s, saveZoom))
    const fit = () => s.resize(el.clientWidth, el.clientHeight)
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    fit()
    return () => {
      ro.disconnect()
      g.dispose()
      s.dispose()
      scene.current = null
      ambience.current?.close()
      ambience.current = null
      radio.current?.close()
      radio.current = null
      for (const sound of Object.values(sounds.current ?? {})) sound.close()
      sounds.current = null
    }
  }, [])

  useEffect(() => {
    if (room) scene.current?.setRoom(room)
  }, [room])

  useEffect(() => {
    if (board) scene.current?.setSessions(board.sessions)
  }, [board])

  useEffect(() => {
    if (!board) return
    const avatars = ownerAvatars(board)
    scene.current?.setWaiting(
      groupByOwner(waiting, board.login).map(({ owner, rows }) => ({
        owner,
        avatarUrl: owner ? (avatars.get(owner) ?? `https://github.com/${owner}.png?size=40`) : null,
        lines: rows.map((r) => ({ issue: r.issue !== null ? `#${r.issue}` : 'session', why: r.why, title: r.title ?? '' })),
      })),
    )
  }, [board, waiting])

  // The first room after load only sets the baseline, so a reload never meows.
  useEffect(() => {
    if (!room) return
    const fresh = newNeeds(prev.current, room)
    prev.current = room
    if (muted || fresh.length === 0) return
    radio.current?.duck()
    alertNeeds(fresh)
  }, [room, muted])

  // Joined into a string, as a new Set each render would rerun the effect.
  const sounding = room ? [...soundingSpots(room)].sort().join() : ''
  // Each busy spot plays its own sound, once however many cats are there.
  useEffect(() => {
    const spots = new Set(sounding.split(','))
    sounds.current ??= newSounds()
    for (const [spot, sound] of Object.entries(sounds.current)) sound.set(spots.has(spot) && !muted)
  }, [sounding, muted])

  // A server's card rings its issue's cat.
  const ringed = shown?.startsWith(SERVER) ? `cat-${board?.sessions.find((s) => SERVER + s.name === shown)?.issue}` : shown
  useEffect(() => scene.current?.setSelected(ringed), [ringed])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(null)
      setListOpen(false)
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])

  // The sound button mutes the radio and the city under it as well as the meow.
  useEffect(() => {
    radio.current?.setMuted(muted)
    ambience.current?.setMuted(muted)
  }, [muted])

  // The radio with a faint city under it. The radio reports back itself, since a dead station can stop it later.
  async function toggleMusic() {
    ambience.current ??= new Ambience()
    radio.current ??= new Radio(() => {
      const on = radio.current?.playing ?? false
      setMusic(on)
      setStation(radio.current?.id ?? 0)
      if (scene.current) scene.current.music = on
      if (!on) ambience.current?.stop()
    })
    radio.current.setMuted(muted)
    ambience.current.setMuted(muted)
    if (radio.current.playing) return radio.current.stop()
    await Promise.all([radio.current.play(), ambience.current.play()])
  }

  function labelFor(p: Pick): { label: string; tone: Tone | null } {
    if (p.kind === 'spot') return { label: spotLabel(p.spot, room), tone: null }
    if (p.kind === 'session') {
      const s = board?.sessions.find((x) => x.name === p.name)
      if (!s) return { label: p.name, tone: null }
      const issue = board?.issues.find((i) => i.number === s.issue)
      const label = `${s.name} · ${s.state === 'ended' ? 'ended' : sessionLabel(s, issue, board?.stations.servers?.holder?.issue ?? null, board?.scoutReports ?? [])}`
      return { label, tone: serverTone(s) }
    }
    const placed = scene.current?.placement(p.key)
    if (!placed || isGeneric(placed.cat)) return { label: "Someone's terminal", tone: null }
    return { label: `${placed.cat.look.name} #${placed.cat.issue}`, tone: tone(placed.cat) }
  }

  function inBasket(p: Pick): boolean {
    return p.kind === 'spot' && p.spot === 'basket'
  }

  // The card a pick opens: a cat's, the basket's heatmap, or a server's session card.
  function cardKeyFor(p: Pick): string | null {
    if (inBasket(p)) return BASKET
    if (p.kind === 'cat') return p.key
    if (p.kind === 'session') return SERVER + p.name
    return null
  }

  function clearHover() {
    setHover(null)
    setPreview(null)
  }

  function onMove(e: React.PointerEvent) {
    if (e.pointerType !== 'mouse' || e.buttons) return clearHover()
    const p = scene.current?.pick(e.clientX, e.clientY) ?? null
    setHover(p ? { x: e.clientX, y: e.clientY, ...labelFor(p) } : null)
    setPreview(p ? cardKeyFor(p) : null)
  }

  function onClick(e: React.MouseEvent) {
    if (gestures.current?.dragged()) return
    const p = scene.current?.pick(e.clientX, e.clientY) ?? null
    setListOpen(p?.kind === 'spot' && p.spot === 'whiteboard' && !listOpen)
    if (!p) return setOpen(null)
    const key = cardKeyFor(p)
    if (key) return setOpen(open === key ? null : key)
    setOpen(null)
    if (p.kind !== 'spot') return
    if (p.spot === 'record') void toggleMusic()
    else if (p.spot === 'tree' && room?.tree && board?.appPort) window.open(servedAppUrl(board.appPort), '_blank', 'noreferrer')
  }

  const cardFor = (key: string | null): React.ReactNode => {
    if (!key || !board) return null
    if (key.startsWith(SERVER)) {
      const s = board.sessions.find((x) => SERVER + x.name === key)
      return s ? <ServerCard session={s} board={board} /> : null
    }
    const p = scene.current?.placement(key)
    return p ? <CatCard cat={p.cat} place={p.place} board={board} /> : null
  }
  const pinned = cardFor(open)
  const previewed = preview && preview !== open ? cardFor(preview) : null
  const counts = room ? needCounts(room) : []
  const total = room ? [...Object.values(room.zones).flat(), room.tree, room.post.holder, ...room.post.queue].filter(Boolean).length : 0

  return (
    <div className="pets fixed inset-0 overflow-hidden">
      <canvas
        ref={canvas}
        className={`h-full w-full ${hover ? 'cursor-pointer' : ''}`}
        onPointerMove={onMove}
        onPointerLeave={clearHover}
        onClick={onClick}
      />

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 p-3 sm:p-4">
        <div className="hud pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-3 py-2">
          <span className="font-semibold tracking-wide">devboard ☕ lofi pets</span>
          <span
            title={connected ? 'live' : 'reconnecting…'}
            className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-300' : 'animate-pulse bg-zinc-400'}`}
          />
          <span className="text-xs opacity-70">{time}</span>
          <span className="text-xs opacity-70">
            {total} {total === 1 ? 'cat' : 'cats'} awake
          </span>
          {counts.map(([need, n]) => (
            <span key={need} title={NEED_TEXT[need]} className="flex items-center gap-1 text-xs">
              <span className="text-lg leading-none">{NEED_ICON[need]}</span> {n}
            </span>
          ))}
        </div>
        <span className="flex-1" />
        <nav className="hud pointer-events-auto flex items-center gap-3 rounded-2xl px-3 py-2 text-sm">
          <MuteToggle muted={muted} onChange={setMuted} />
          <a href="/" title="Back to the board" className="rounded bg-zinc-800 px-2 py-0.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700">
            Board
          </a>
        </nav>
      </header>

      {board?.error && (
        <p className="absolute top-16 left-3 rounded-xl bg-red-950/90 p-2 text-sm text-red-200 sm:left-4">GitHub poll failed: {board.error}</p>
      )}
      {!room && <p className="hud absolute bottom-20 left-1/2 -translate-x-1/2 rounded-2xl px-3 py-2 text-sm">brewing coffee…</p>}

      <button onClick={toggleMusic} className="hud now-playing absolute bottom-3 left-3 flex items-center gap-3 rounded-2xl py-2 pr-4 pl-2 text-left sm:bottom-4 sm:left-4">
        <span className={`vinyl ${music ? 'vinyl--spin' : ''}`} aria-hidden="true" />
        <span className="leading-tight">
          <span className="block text-[11px] tracking-widest uppercase opacity-60">{music ? 'on air' : 'paused'}</span>
          {music && song ? (
            <>
              <span className="block max-w-56 truncate text-sm sm:max-w-72">{song.title}</span>
              {song.artist && <span className="block max-w-56 truncate text-xs opacity-70 sm:max-w-72">{song.artist}</span>}
            </>
          ) : (
            <span className="block text-sm">{music && radio.current ? radio.current.name : 'lofi hip-hop radio'}</span>
          )}
        </span>
        <span className="ml-1 text-lg" aria-label={music ? 'Pause' : 'Play'}>
          {music ? '❚❚' : '▶'}
        </span>
      </button>

      {hover && !preview && !open && (
        <span className="pointer-events-none fixed z-30 flex items-center gap-1.5 rounded bg-zinc-900/95 px-1.5 py-0.5 text-xs whitespace-nowrap text-zinc-100 ring-1 ring-zinc-700" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          {hover.tone && <Dot tone={hover.tone} />}
          {hover.label}
        </span>
      )}

      {listOpen && !pinned && !previewed && shown !== BASKET && (
        <div role="dialog" className="absolute inset-x-3 bottom-20 z-40 mx-auto max-w-md rounded-lg bg-zinc-900 p-3 text-sm text-zinc-300 shadow-xl ring-2 ring-amber-500">
          <button onClick={() => setListOpen(false)} aria-label="Close" className="absolute top-1.5 right-2.5 text-lg text-zinc-500 hover:text-zinc-200">
            ×
          </button>
          <p className="font-semibold text-amber-300">Waiting on you {waiting.length > 0 && `(${waiting.length})`}</p>
          {waiting.length === 0 ? (
            <p className="mt-1 text-zinc-400">Nothing is waiting on you.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto">{board && <WaitingGroups board={board} rows={waiting} />}</div>
          )}
        </div>
      )}

      {/* The pinned card stays mounted under a preview, so its in-flight action or confirm prompt survives. */}
      {pinned && (
        <CardDialog hidden={previewed !== null || preview === BASKET} onClose={() => setOpen(null)}>
          {pinned}
        </CardDialog>
      )}
      {previewed && (
        <CardDialog key={preview} preview onClose={() => setPreview(null)}>
          {previewed}
        </CardDialog>
      )}
      {(open === BASKET || preview === BASKET) && board && (
        <BasketDialog activity={board.activity} hidden={shown !== BASKET} preview={open !== BASKET} onClose={() => setOpen(null)} />
      )}
    </div>
  )
}
