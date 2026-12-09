import { describe, expect, test } from 'bun:test'
import { activeVerb, buildRoom, catLook, COATS, HUNGRY_AFTER_MS, isGeneric, issueNeed, newNeeds, soundingSpots, type Cat, type Room } from './pets'
import type { BoardIssue, LockEntry, PrRef, Session, Snapshot, Stage } from './types'

function issue(number: number, stage: Stage, over: Partial<BoardIssue> = {}): BoardIssue {
  return {
    number,
    title: `Ticket ${number}`,
    url: `https://github.com/o/r/issues/${number}`,
    labels: [],
    assignees: [],
    status: null,
    stage,
    waitingOnHuman: false,
    needsApproachChoice: false,
    changesRequested: false,
    mergeConflict: false,
    stepsDone: null,
    stepsTotal: null,
    completedAt: null,
    claimedBy: [],
    planPr: null,
    workPr: null,
    planClosedAt: null,
    claimStale: false,
    ...over,
  }
}

function session(verb: string, issue: number, over: Partial<Session> = {}): Session {
  return {
    name: `af-${verb}-${issue}`,
    verb,
    issue,
    state: 'running',
    waitingOn: null,
    sessionId: null,
    remoteUrl: `https://claude.ai/code/session_${verb}${issue}`,
    lastEvent: null,
    lastEventAt: new Date().toISOString(),
    startedAt: '2026-10-04T00:00:00Z',
    ...over,
  }
}

function lock(issue: number | null, pid = issue ?? 1): LockEntry {
  return { pid, issue, branch: null, since: null, root: null }
}

function pr(number: number, state: PrRef['state'] = 'OPEN', overviewUrl: string | null = null): PrRef {
  return { number, url: `https://github.com/o/r/pull/${number}`, state, isDraft: false, overviewUrl }
}

function snapshot(over: Partial<Snapshot> = {}): Snapshot {
  return {
    repo: 'devboard',
    boards: [],
    fetchedAt: null,
    rateLimit: null,
    login: null,
    issues: [],
    scoutReports: [],
    sessions: [],
    sessionPrefix: 'af',
    stations: { testdb: { holder: null, waiters: [] }, servers: { holder: null } },
    appPort: 3000,
    activity: { prs: [] },
    ...over,
  }
}

const cats = (room: Room) => Object.values(room.zones).flat()
const find = (room: Room, n: number) => cats(room).find((c) => c.issue === n)

describe('catLook', () => {
  test('is the same for the same number', () => {
    expect(catLook(42)).toEqual(catLook(42))
  })

  test('spreads coats and names across issues', () => {
    const looks = Array.from({ length: 60 }, (_, i) => catLook(i + 1))
    expect(new Set(looks.map((l) => l.coat.id)).size).toBe(COATS.length)
    expect(new Set(looks.map((l) => l.name)).size).toBeGreaterThan(15)
  })
})

describe('zones', () => {
  test('each in-flight stage lands in its zone, sorted by number', () => {
    const room = buildRoom(
      snapshot({
        issues: [
          issue(9, 'todo'),
          issue(3, 'todo'),
          issue(4, 'planning'),
          issue(5, 'plan_review'),
          issue(6, 'ready_to_work'),
          issue(7, 'working'),
          issue(8, 'work_review'),
        ],
      }),
    )
    expect(room.zones.bed.map((c) => c.issue)).toEqual([3, 9])
    expect(room.zones.map.map((c) => c.issue)).toEqual([4])
    expect(room.zones.door.map((c) => c.issue)).toEqual([5, 8])
    expect(room.zones.stretch.map((c) => c.issue)).toEqual([6])
    expect(room.zones.desk.map((c) => c.issue)).toEqual([7])
  })

  test('backlog issues nap in the backlog bed, sorted by number', () => {
    const room = buildRoom(snapshot({ issues: [issue(14, 'backlog'), issue(2, 'backlog'), issue(3, 'todo')] }))
    expect(room.zones.backlog.map((c) => c.issue)).toEqual([2, 14])
    expect(room.zones.bed.map((c) => c.issue)).toEqual([3])
  })

  test('done goes to the basket in snapshot order', () => {
    const room = buildRoom(snapshot({ issues: [issue(12, 'done'), issue(11, 'done')] }))
    expect(cats(room)).toEqual([])
    expect(room.basket.map((c) => c.issue)).toEqual([12, 11])
    expect(room.basket[0].need).toBeNull()
    expect(room.basket[0].target).toEqual({ kind: 'issue', url: 'https://github.com/o/r/issues/12' })
  })
})

describe('mirror', () => {
  const refineRoom = (sessions: Session[], issues = [issue(1, 'backlog'), issue(2, 'todo')]) => buildRoom(snapshot({ issues, sessions }))

  test.each(['starting', 'running', 'waiting', 'idle'] as const)('a %s refine session sends backlog and to do cats to the mirror', (state) => {
    const room = refineRoom([session('refine', 1, { state }), session('refine', 2, { state })])
    expect(room.zones.mirror.map((c) => c.issue)).toEqual([1, 2])
    expect(room.zones.backlog).toEqual([])
    expect(room.zones.bed).toEqual([])
  })

  test('an ended refine session leaves them in their beds', () => {
    const room = refineRoom([session('refine', 1, { state: 'ended' }), session('refine', 2, { state: 'ended' })])
    expect(room.zones.mirror).toEqual([])
    expect(room.zones.backlog.map((c) => c.issue)).toEqual([1])
    expect(room.zones.bed.map((c) => c.issue)).toEqual([2])
  })

  test('a non-refine session leaves a to do cat in the bed', () => {
    const room = refineRoom([session('plan', 2)])
    expect(room.zones.mirror).toEqual([])
    expect(room.zones.bed.map((c) => c.issue)).toEqual([2])
  })

  test('a refine session on a planning issue leaves it at the map', () => {
    const room = refineRoom([session('refine', 4)], [issue(4, 'planning')])
    expect(room.zones.mirror).toEqual([])
    expect(room.zones.map.map((c) => c.issue)).toEqual([4])
  })

  test('a refining issue on the cat tree stays on the tree', () => {
    const room = buildRoom(
      snapshot({
        issues: [issue(2, 'todo')],
        sessions: [session('refine', 2)],
        stations: { testdb: { holder: null, waiters: [] }, servers: { holder: lock(2) } },
      }),
    )
    expect((room.tree as Cat).issue).toBe(2)
    expect(find(room, 2)).toBeUndefined()
  })

  test('a mirror cat keeps its need', () => {
    const room = refineRoom([session('refine', 1, { state: 'idle' })])
    expect(room.zones.mirror[0]).toMatchObject({ issue: 1, need: 'play' })
  })
})

describe('needs', () => {
  const todo = issue(1, 'todo')

  test('the most urgent live session wins', () => {
    const sessions = [
      session('plan', 1, { name: 'a', state: 'idle' }),
      session('work', 1, { name: 'b', state: 'waiting', waitingOn: 'question' }),
      session('serve', 1, { name: 'c', state: 'waiting', waitingOn: 'permission' }),
    ]
    const need = issueNeed(todo, sessions)
    expect(need?.need).toBe('food')
    expect(need?.session?.name).toBe('c')
    expect(issueNeed(todo, sessions.slice(0, 2))?.need).toBe('water')
  })

  test('starting, running, and ended sessions give no need', () => {
    for (const state of ['starting', 'running', 'ended'] as const) {
      expect(issueNeed(todo, [session('plan', 1, { state })])).toBeNull()
    }
    expect(issueNeed(todo, [session('plan', 1, { state: 'ended', waitingOn: 'permission' })])).toBeNull()
  })

  test('an idle plan session wants to play before plan review and pets after', () => {
    const idle = [session('plan', 1, { state: 'idle' })]
    expect(issueNeed(issue(1, 'planning'), idle)?.need).toBe('play')
    expect(issueNeed(issue(1, 'plan_review'), idle)?.need).toBe('pets')
  })

  test('an idle serve session wants to play: the branch is up to try', () => {
    expect(issueNeed(issue(1, 'work_review'), [session('serve', 1, { state: 'idle' })])?.need).toBe('play')
  })

  test('a review waiting on you with no session needs leaves the cat wanting to play', () => {
    const review = issue(1, 'plan_review', { waitingOnHuman: true })
    expect(issueNeed(review, [])).toEqual({ need: 'play', session: null })
    expect(issueNeed(review, [session('plan', 1, { state: 'waiting', waitingOn: 'question' })])?.need).toBe('water')
    expect(issueNeed(review, [session('work', 1, { state: 'running' })])).toBeNull()
    expect(issueNeed(issue(1, 'plan_review'), [])).toBeNull()
  })

  test('an idle session waiting for input over five minutes makes its cat hungry', () => {
    const at = Date.parse('2026-01-01T00:00:00Z')
    const idle = [session('work', 1, { state: 'idle', lastEventAt: new Date(at).toISOString() })]
    expect(issueNeed(issue(1, 'working'), idle, [], at + HUNGRY_AFTER_MS)?.need).toBe('play')
    expect(issueNeed(issue(1, 'working'), idle, [], at + HUNGRY_AFTER_MS + 1)?.need).toBe('hungry')
    expect(issueNeed(issue(1, 'plan_review'), [session('plan', 1, { state: 'idle', lastEventAt: idle[0].lastEventAt })], [], at + HUNGRY_AFTER_MS + 1)?.need).toBe('pets')
  })
})

describe('active', () => {
  test('a starting or running session marks the cat active with its verb', () => {
    expect(activeVerb([session('work', 1, { state: 'running' })])).toBe('work')
    expect(activeVerb([session('plan', 1, { state: 'idle' }), session('serve', 1, { state: 'starting' })])).toBe('serve')
  })

  test('idle, waiting, and ended sessions are not active', () => {
    for (const state of ['idle', 'waiting', 'ended'] as const) expect(activeVerb([session('work', 1, { state })])).toBeNull()
  })

  test('buildRoom sets it per issue', () => {
    const room = buildRoom(snapshot({ issues: [issue(7, 'working'), issue(8, 'work_review')], sessions: [session('work', 7)] }))
    expect(find(room, 7)?.active).toBe('work')
    expect(find(room, 8)?.active).toBeNull()
  })
})

describe('stale', () => {
  test('a stale claim marks its cat stale', () => {
    const room = buildRoom(snapshot({ issues: [issue(7, 'working', { claimStale: true }), issue(8, 'working')] }))
    expect(find(room, 7)?.stale).toBe(true)
    expect(find(room, 8)?.stale).toBe(false)
  })
})

describe('click targets', () => {
  const target = (i: BoardIssue, sessions: Session[] = []) => find(buildRoom(snapshot({ issues: [i], sessions })), i.number)?.target

  test('a need opens its session', () => {
    expect(target(issue(1, 'planning'), [session('plan', 1, { state: 'idle' })])).toEqual({
      kind: 'session',
      url: 'https://claude.ai/code/session_plan1',
    })
  })

  test('a need without a remote URL falls back to the stage PR or issue', () => {
    const s = [session('work', 2, { state: 'waiting', waitingOn: 'permission', remoteUrl: null })]
    expect(target(issue(2, 'working', { workPr: pr(20) }), s)).toEqual({ kind: 'pr', url: 'https://github.com/o/r/pull/20' })
    expect(target(issue(2, 'ready_to_work'), s)).toEqual({ kind: 'issue', url: 'https://github.com/o/r/issues/2' })
  })

  test('the stage PR for each stage, else the issue', () => {
    expect(target(issue(1, 'plan_review', { planPr: pr(10) }))?.url).toBe('https://github.com/o/r/pull/10')
    expect(target(issue(1, 'plan_review', { planPr: pr(10, 'CLOSED') }))?.kind).toBe('issue')
    const overview = 'https://github.com/o/r/blob/abc123/plans/todo/2026-10-05-x/OVERVIEW.md'
    expect(target(issue(1, 'plan_review', { planPr: pr(10, 'OPEN', overview) }))).toEqual({ kind: 'pr', url: overview })
    expect(target(issue(1, 'working', { workPr: pr(11) }))?.url).toBe('https://github.com/o/r/pull/11')
    expect(target(issue(1, 'work_review', { planPr: pr(10, 'MERGED'), workPr: pr(11) }))?.url).toBe('https://github.com/o/r/pull/11')
    for (const stage of ['todo', 'planning', 'ready_to_work'] as const) {
      expect(target(issue(1, stage, { planPr: pr(10, 'MERGED') }))).toEqual({ kind: 'issue', url: 'https://github.com/o/r/issues/1' })
    }
  })
})

describe('stations', () => {
  test('a serving cat sits on the tree, not in its zone', () => {
    const room = buildRoom(
      snapshot({
        issues: [issue(5, 'work_review')],
        stations: { testdb: { holder: lock(5), waiters: [] }, servers: { holder: lock(5) } },
      }),
    )
    expect((room.tree as Cat).issue).toBe(5)
    expect(room.post.holder).toBeNull()
    expect(find(room, 5)).toBeUndefined()
  })

  test('the test DB queue keeps its order and skips the holder', () => {
    const room = buildRoom(
      snapshot({
        issues: [issue(1, 'working'), issue(2, 'working'), issue(3, 'working')],
        stations: { testdb: { holder: lock(2), waiters: [lock(3), lock(2, 99), lock(1)] }, servers: { holder: null } },
      }),
    )
    expect((room.post.holder as Cat).issue).toBe(2)
    expect(room.post.queue.map((c) => c.issue)).toEqual([3, 1])
    expect(room.zones.desk).toEqual([])
  })

  test('a lock with no issue is a generic cat', () => {
    const room = buildRoom(snapshot({ stations: { testdb: { holder: lock(null), waiters: [lock(null, 2)] }, servers: { holder: null } } }))
    expect(room.post.holder && isGeneric(room.post.holder)).toBe(true)
    expect(room.post.queue).toEqual([{ generic: true, issue: null }])
  })

  test('a backlog or unknown issue at a station still gets a cat', () => {
    const room = buildRoom(
      snapshot({
        issues: [issue(1, 'backlog')],
        sessions: [session('serve', 77, { state: 'waiting', waitingOn: 'question' })],
        stations: { testdb: { holder: lock(1), waiters: [] }, servers: { holder: lock(77) } },
      }),
    )
    expect(room.post.holder).toMatchObject({ issue: 1, title: 'Ticket 1', look: catLook(1) })
    expect(room.tree).toMatchObject({ issue: 77, title: null, need: 'water' })
    expect((room.tree as Cat).target?.kind).toBe('session')
  })

  test('unconfigured stations leave the post and tree empty, and their cats in their zones', () => {
    const room = buildRoom(snapshot({ issues: [issue(2, 'working')], stations: { testdb: null, servers: null }, appPort: null }))
    expect(room.post).toEqual({ holder: null, queue: [] })
    expect(room.tree).toBeNull()
    expect(room.zones.desk.map((c) => c.issue)).toEqual([2])
  })
})

describe('newNeeds', () => {
  const room = (sessions: Session[]) => buildRoom(snapshot({ issues: [issue(1, 'working')], sessions }))
  const none = room([])
  const food = room([session('work', 1, { state: 'waiting', waitingOn: 'permission' })])
  const water = room([session('work', 1, { state: 'waiting', waitingOn: 'question' })])
  const issues = (cs: Cat[]) => cs.map((c) => [c.issue, c.need])

  test('the first room is never new', () => {
    expect(newNeeds(null, food)).toEqual([])
  })

  test('fires on a new or changed need', () => {
    expect(issues(newNeeds(none, food))).toEqual([[1, 'food']])
    expect(issues(newNeeds(food, water))).toEqual([[1, 'water']])
  })

  test('does not fire on the same need or a cleared one', () => {
    expect(newNeeds(food, food)).toEqual([])
    expect(newNeeds(food, none)).toEqual([])
  })
})

describe('teammate', () => {
  const alice = { login: 'alice', avatarUrl: 'https://avatars/alice' }
  const me = { login: 'me', avatarUrl: 'https://avatars/me' }
  const review = (assignees: BoardIssue['assignees']) => issue(1, 'plan_review', { waitingOnHuman: true, assignees })
  const room = (issues: BoardIssue[], login: string | null = 'me', sessions: Session[] = []) => buildRoom(snapshot({ login, issues, sessions }))

  test("a review assigned to another dev is that dev's, and still needs", () => {
    const cat = find(room([review([alice])]), 1)
    expect(cat?.teammate).toBe(true)
    expect(cat?.need).toBe('play')
  })

  test('a review assigned to you or nobody, and any cat when your login is unknown, is yours', () => {
    expect(find(room([review([me])]), 1)?.teammate).toBe(false)
    expect(find(room([review([])]), 1)?.teammate).toBe(false)
    expect(find(room([review([alice])], null), 1)?.teammate).toBe(false)
  })

  test("a session need is yours even on another dev's issue", () => {
    const working = issue(1, 'working', { assignees: [alice] })
    const cat = find(room([working], 'me', [session('work', 1, { state: 'waiting', waitingOn: 'question' })]), 1)
    expect(cat?.need).toBe('water')
    expect(cat?.teammate).toBe(false)
  })

  test("newNeeds skips a teammate's new need and keeps yours", () => {
    const quiet = issue(1, 'plan_review', { assignees: [alice] })
    const mine = issue(2, 'plan_review', { assignees: [me] })
    const before = room([quiet, mine])
    const after = room([{ ...quiet, waitingOnHuman: true }, { ...mine, waitingOnHuman: true }])
    expect(newNeeds(before, after).map((c) => c.issue)).toEqual([2])
  })
})

describe('sounding spots', () => {
  const spots = (over: Partial<Snapshot>) => [...soundingSpots(buildRoom(snapshot(over)))].sort()
  const post = (holder: LockEntry | null, waiters: LockEntry[] = []) => ({ testdb: { holder, waiters }, servers: { holder: null } })
  const tree = (holder: LockEntry) => ({ testdb: { holder: null, waiters: [] }, servers: { holder } })

  test('an active desk cat sounds the desk only', () => {
    expect(spots({ issues: [issue(7, 'working'), issue(8, 'planning')], sessions: [session('work', 7)] })).toEqual(['desk'])
  })

  test('an idle desk cat is silent', () => {
    expect(spots({ issues: [issue(7, 'working')], sessions: [session('work', 7, { state: 'idle' })] })).toEqual([])
  })

  test('a busy cat at the mirror or the map sounds its spot, an idle one does not', () => {
    expect(spots({ issues: [issue(1, 'todo')], sessions: [session('refine', 1)] })).toEqual(['mirror'])
    expect(spots({ issues: [issue(1, 'todo')], sessions: [session('refine', 1, { state: 'idle' })] })).toEqual([])
    expect(spots({ issues: [issue(4, 'planning')], sessions: [session('plan', 4)] })).toEqual(['map'])
    expect(spots({ issues: [issue(4, 'planning')], sessions: [session('plan', 4, { state: 'idle' })] })).toEqual([])
  })

  test('a busy post holder sounds the post', () => {
    expect(spots({ issues: [issue(2, 'working')], sessions: [session('work', 2)], stations: post(lock(2)) })).toEqual(['post'])
  })

  test('a busy queued cat with an idle holder does not', () => {
    expect(spots({ issues: [issue(2, 'working'), issue(3, 'working')], sessions: [session('work', 3)], stations: post(lock(2), [lock(3)]) })).toEqual([])
  })

  test('a generic holder does not', () => {
    expect(spots({ stations: post(lock(null)) })).toEqual([])
  })

  test('any cat on the tree sounds the tree, idle or generic', () => {
    expect(spots({ issues: [issue(5, 'work_review')], stations: tree(lock(5)) })).toEqual(['tree'])
    expect(spots({ stations: tree(lock(null)) })).toEqual(['tree'])
  })

  test('an empty room is silent', () => {
    expect(spots({})).toEqual([])
  })
})
