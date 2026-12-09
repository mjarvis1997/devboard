// The /pets cat room model: which cats exist, where they sit, what they need, and what a click opens.
// What it all means: docs/devboard.md (Cat room). Keep this file free of Bun/Node imports.
import { finished } from './finished'
import type { BoardIssue, LockEntry, ScoutReport, Session, Snapshot, Stage } from './types'
import { reviewOwner, sessionOwner } from './waiting'

export interface Coat {
  id: string
  body: string
  belly: string
  patches?: string
  stripes?: string
}

export const COATS: Coat[] = [
  { id: 'orange-tabby', body: '#e8913a', belly: '#f6d2a2', stripes: '#b8611d' },
  { id: 'tuxedo', body: '#26262b', belly: '#f4f4f5' },
  { id: 'calico', body: '#f4ede1', belly: '#ffffff', patches: '#d9822b' },
  { id: 'grey', body: '#8b8f98', belly: '#c9ccd2', stripes: '#6b6f78' },
  { id: 'black', body: '#1b1b1f', belly: '#2f2f35' },
  { id: 'cream', body: '#f1e3c6', belly: '#fbf5e8' },
  { id: 'siamese', body: '#ecdcc2', belly: '#f7efe1', patches: '#5b4636' },
  { id: 'brown-tabby', body: '#8a6a4a', belly: '#c8ad8a', stripes: '#4f3a26' },
]

export const NAMES = [
  'Miso', 'Tofu', 'Mochi', 'Pixel', 'Biscuit', 'Nori', 'Pepper', 'Ziggy', 'Olive', 'Pumpkin',
  'Socks', 'Luna', 'Mango', 'Clover', 'Waffles', 'Bean', 'Juniper', 'Toast', 'Sushi', 'Noodle',
  'Pickle', 'Ginger', 'Cosmo', 'Hazel', 'Momo', 'Taco', 'Basil', 'Maple', 'Figgy', 'Dumpling',
]

export interface Look {
  coat: Coat
  name: string
}

// A small integer mixer, so neighbouring issue numbers land far apart.
function mix(n: number): number {
  let x = Math.imul(n | 0, 0x9e3779b1) >>> 0
  x ^= x >>> 16
  x = Math.imul(x, 0x85ebca6b) >>> 0
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35) >>> 0
  x ^= x >>> 16
  return x >>> 0
}

// Coat and name come from different bits, so they do not step through their lists in lockstep.
export function catLook(issue: number): Look {
  const h = mix(issue)
  return { coat: COATS[(h & 0xffff) % COATS.length], name: NAMES[(h >>> 16) % NAMES.length] }
}

export type Zone = 'backlog' | 'bed' | 'mirror' | 'map' | 'door' | 'stretch' | 'desk'

export const ZONE_FOR_STAGE: Partial<Record<Stage, Zone>> = {
  backlog: 'backlog',
  todo: 'bed',
  planning: 'map',
  plan_review: 'door',
  ready_to_work: 'stretch',
  working: 'desk',
  work_review: 'door',
}

export const ZONES: Zone[] = ['backlog', 'bed', 'mirror', 'map', 'door', 'stretch', 'desk']

export type Need = 'food' | 'water' | 'hungry' | 'play' | 'pets'

const NEED_ORDER: Need[] = ['food', 'water', 'hungry', 'play', 'pets']

// An idle session left waiting for input this long makes its cat hungry.
export const HUNGRY_AFTER_MS = 5 * 60_000

export interface IssueNeed {
  need: Need
  // Null when the need comes from the issue itself (a review waiting on you), not a session.
  session: Session | null
}

function sessionNeed(s: Session, issue: BoardIssue | undefined, reports: ScoutReport[], now: number): Need | null {
  if (s.state === 'waiting') return s.waitingOn === 'question' ? 'water' : 'food'
  if (s.state !== 'idle') return null
  if (finished(s, issue, reports)) return 'pets'
  return now - Date.parse(s.lastEventAt) > HUNGRY_AFTER_MS ? 'hungry' : 'play'
}

// The most urgent need among the issue's live sessions, with the session that produced it. With none, a review
// waiting on you leaves the cat bored and wanting to play, unless Claude is busy on the issue.
export function issueNeed(issue: BoardIssue | undefined, sessions: Session[], reports: ScoutReport[] = [], now = Date.now()): IssueNeed | null {
  let best: IssueNeed | null = null
  for (const s of sessions) {
    if (s.state === 'ended') continue
    const need = sessionNeed(s, issue, reports, now)
    if (need && (!best || NEED_ORDER.indexOf(need) < NEED_ORDER.indexOf(best.need))) best = { need, session: s }
  }
  if (!best && issue?.waitingOnHuman && !activeVerb(sessions)) return { need: 'play', session: null }
  return best
}

// The verb of the issue's starting or running session: Claude is busy on it and needs nothing from you.
export function activeVerb(sessions: Session[]): string | null {
  const s = sessions.find((x) => x.state === 'starting' || x.state === 'running')
  return s ? (s.verb ?? 'claude') : null
}

export type Target = { kind: 'session' | 'pr' | 'issue'; url: string }

// The need's session if it has a Claude app URL, else the stage PR, else the issue.
export function clickTarget(issue: BoardIssue | undefined, need: IssueNeed | null, issueUrl: string | null): Target | null {
  if (need?.session?.remoteUrl) return { kind: 'session', url: need.session.remoteUrl }
  if (issue?.stage === 'plan_review' && issue.planPr?.state === 'OPEN') return { kind: 'pr', url: issue.planPr.overviewUrl ?? issue.planPr.url }
  if ((issue?.stage === 'working' || issue?.stage === 'work_review') && issue.workPr) return { kind: 'pr', url: issue.workPr.url }
  const url = issue?.url ?? issueUrl
  return url ? { kind: 'issue', url } : null
}

export interface Cat {
  issue: number
  title: string | null
  // The issue's own page, shown beside the click target when that is a session or PR.
  url: string | null
  look: Look
  need: Need | null
  // Set when a session is starting or running for the issue; a need still wins in the card.
  active: string | null
  // Your claim on the issue has no live session left (docs/devboard.md, Launching, claims, and release).
  stale: boolean
  target: Target | null
  // True when the cat's need belongs to another dev.
  teammate: boolean
}

// A lock taken outside a ticket session (someone's terminal): no issue, so no name and no link.
export interface GenericCat {
  generic: true
  issue: null
}

export type StationCat = Cat | GenericCat

export const isGeneric = (c: StationCat): c is GenericCat => 'generic' in c

// Issues with a live refine session groom at the mirror (docs/devboard.md, Cat room).
function refining(sessions: Session[]): Set<number> {
  return new Set(sessions.filter((s) => s.verb === 'refine' && s.state !== 'ended' && s.issue !== null).map((s) => s.issue as number))
}

export interface Room {
  zones: Record<Zone, Cat[]>
  post: { holder: StationCat | null; queue: StationCat[] }
  tree: StationCat | null
  basket: Cat[]
}

export function buildRoom(board: Snapshot, now = Date.now()): Room {
  const byNumber = new Map(board.issues.map((i) => [i.number, i]))
  // An issue missing from the snapshot still gets a link, built from any known issue URL.
  const sample = board.issues[0]?.url ?? null
  const issueUrl = (n: number) => byNumber.get(n)?.url ?? sample?.replace(/\/issues\/\d+$/, `/issues/${n}`) ?? null

  const cat = (n: number): Cat => {
    const issue = byNumber.get(n)
    const sessions = board.sessions.filter((s) => s.issue === n)
    const need = issueNeed(issue, sessions, board.scoutReports, now)
    const owner = need ? (need.session ? sessionOwner(board, issue) : reviewOwner(issue)) : null
    const teammate = board.login !== null && owner !== null && owner !== board.login
    return {
      issue: n,
      title: issue?.title ?? null,
      url: issueUrl(n),
      look: catLook(n),
      need: need?.need ?? null,
      active: activeVerb(sessions),
      stale: issue?.claimStale ?? false,
      target: clickTarget(issue, need, issueUrl(n)),
      teammate,
    }
  }

  // Each issue gets one cat: the tree wins over the post, and the post holder over the queue.
  const placed = new Set<number>()
  const station = (entry: LockEntry | null): StationCat | null => {
    if (!entry) return null
    if (entry.issue === null) return { generic: true, issue: null }
    if (placed.has(entry.issue)) return null
    placed.add(entry.issue)
    return cat(entry.issue)
  }
  // An unconfigured station leaves its furniture empty.
  const { testdb, servers } = board.stations
  const tree = station(servers?.holder ?? null)
  const holder = station(testdb?.holder ?? null)
  const queue = (testdb?.waiters ?? []).map(station).filter((c): c is StationCat => c !== null)

  const zones: Record<Zone, Cat[]> = { backlog: [], bed: [], mirror: [], map: [], door: [], stretch: [], desk: [] }
  const grooming = refining(board.sessions)
  const sorted = [...board.issues].sort((a, b) => a.number - b.number)
  for (const i of sorted) {
    const zone = (i.stage === 'backlog' || i.stage === 'todo') && grooming.has(i.number) ? 'mirror' : ZONE_FOR_STAGE[i.stage]
    if (zone && !placed.has(i.number)) zones[zone].push(cat(i.number))
  }
  const basket = board.issues
    .filter((i) => i.stage === 'done' && !placed.has(i.number))
    .map((i): Cat => ({ issue: i.number, title: i.title, url: i.url, look: catLook(i.number), need: null, active: null, stale: false, target: { kind: 'issue', url: i.url }, teammate: false }))

  return { zones, post: { holder, queue }, tree, basket }
}

export type SoundSpot = 'desk' | 'mirror' | 'map' | 'post' | 'tree'

// Which spots play their activity sound (docs/devboard.md, Cat room).
export function soundingSpots(room: Room): Set<SoundSpot> {
  const spots = new Set<SoundSpot>()
  for (const zone of ['desk', 'mirror', 'map'] as const) if (room.zones[zone].some((c) => c.active)) spots.add(zone)
  const holder = room.post.holder
  if (holder && !isGeneric(holder) && holder.active) spots.add('post')
  if (room.tree) spots.add('tree')
  return spots
}

function allCats(room: Room): Cat[] {
  const station = [room.tree, room.post.holder, ...room.post.queue].filter((c): c is Cat => c !== null && !isGeneric(c))
  return [...Object.values(room.zones).flat(), ...station, ...room.basket]
}

// Your cats whose need changed to a new non-null one since the previous room; nothing on the first room.
export function newNeeds(prev: Room | null, next: Room): Cat[] {
  if (!prev) return []
  const before = new Map(allCats(prev).map((c) => [c.issue, c.need]))
  return allCats(next).filter((c) => c.need !== null && !c.teammate && c.need !== (before.get(c.issue) ?? null))
}
