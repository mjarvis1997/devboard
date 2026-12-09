// The /pets scene: the room model drawn as a lofi study room in three.js. What it shows: docs/devboard.md (Cat room).
import * as THREE from 'three'
import { isGeneric, type Cat, type Room, type StationCat } from '../../../src/pets'
import type { Session } from '../../../src/types'
import { Cat3D, PLAIN } from './cat3d'
import * as F from './furniture'
import { disposeKit } from './kit'
import { SERVER_SCALE, Server3D } from './servers'
import { ACTIVITY, PLACE, type Activity } from './words'

export type { Spot } from './furniture'

export interface Placed {
  key: string
  cat: StationCat
  activity: Activity
  place: string
  pos: THREE.Vector3
  rotY: number
  size: number
}

export type Pick = { kind: 'cat'; key: string } | { kind: 'session'; name: string } | { kind: 'spot'; spot: F.Spot }

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const AT = {
  bed: v(0.1, 0, 3.7),
  backlog: v(-3.45, 0, 4.1),
  mirror: v(-2.4, 0, 0.8),
  map: v(-1, 0, -2.2),
  door: v(4, 0, -4.3),
  // The rug sits between the To Do bed, the basket, and the map table.
  rug: v(1.1, 0, 0.5),
  mat: v(1.6, 0, -0.1),
  post: v(-3.15, 0, -1.3),
  tree: v(-4.95, 0, -3.95),
  basket: v(4.6, 0, 0.1),
  record: v(2.3, 0, -4.68),
}
// Centre seat first, so one working cat sits in the middle of the desk.
const DESK_SEATS = [-1, -2.05, 0.05]
const DESK_Y = 0.9
const TREE_TOP = 2.6
// Facing the camera, which looks in from +x +z.
const TO_CAMERA = Math.PI / 4
export const BASKET_MAX = 12
// Session servers stand along the left wall facing the room: a row on the floor, then a row stacked on top.
const SERVER_ZS = [-0.5, 0.5, 1.5, 2.5]
const SERVER_SLOTS = [0, SERVER_SCALE * 0.51].flatMap((y) => SERVER_ZS.map((z) => v(-5.6, y, z)))
export const SERVERS_MAX = SERVER_SLOTS.length

const facing = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z)
// The mirror's glass faces the backlog bed.
const MIRROR_ROT = facing(AT.mirror, AT.backlog)

// Where each cat of the room model sits, what it is doing, and which way it faces.
export function layout(room: Room): Placed[] {
  const out: Placed[] = []
  const put = (key: string, cat: StationCat, activity: Activity, place: string, pos: THREE.Vector3, rotY: number, size = 1) =>
    out.push({ key, cat, activity, place, pos, rotY, size })
  const stationKey = (c: StationCat, generic: string) => (isGeneric(c) ? generic : `cat-${c.issue}`)

  // Three cats inside a bed, the rest curled around it.
  const nap = (cats: Cat[], at: THREE.Vector3, place: string) => {
    const inBed = Math.min(cats.length, 3)
    cats.forEach((c, i) => {
      const inside = i < 3
      const a = inside ? (i * Math.PI * 2) / inBed : 0.3 + (i - 3) * 0.55
      const r = inside ? (inBed === 1 ? 0 : 0.36) : 1.45
      const pos = v(at.x + Math.sin(a) * r, inside ? 0.18 : 0, at.z + Math.cos(a) * r)
      put(`cat-${c.issue}`, c, ACTIVITY.bed, place, pos, a + 1.4, 0.75)
    })
  }
  nap(room.zones.bed, AT.bed, PLACE.bed)
  nap(room.zones.backlog, AT.backlog, PLACE.backlog)

  // In rows of three in front of the mirror, facing it.
  const face = v(Math.sin(MIRROR_ROT), 0, Math.cos(MIRROR_ROT))
  const side = v(face.z, 0, -face.x)
  room.zones.mirror.forEach((c, i) => {
    const pos = AT.mirror
      .clone()
      .addScaledVector(face, 0.8 + Math.floor(i / 3) * 0.75)
      .addScaledVector(side, [0, -0.7, 0.7][i % 3])
    put(`cat-${c.issue}`, c, ACTIVITY.mirror, PLACE.mirror, pos, facing(pos, AT.mirror))
  })

  room.zones.map.forEach((c, i) => {
    const j = i % 7
    // The far side of the table first, so their faces show.
    const a = -Math.PI * 0.75 + (j === 0 ? 0 : Math.ceil(j / 2) * 0.75 * (j % 2 ? 1 : -1))
    const r = 1.15 + Math.floor(i / 7) * 0.85
    const pos = v(AT.map.x + Math.cos(a) * r, 0, AT.map.z + Math.sin(a) * r)
    put(`cat-${c.issue}`, c, ACTIVITY.map, PLACE.map, pos, facing(pos, AT.map))
  })

  // Waiting at the door, looking into the room for you.
  room.zones.door.forEach((c, i) => {
    const pos = v(AT.door.x + [0, -0.85, 0.85][i % 3], 0, AT.door.z + Math.floor(i / 3) * 0.85)
    put(`cat-${c.issue}`, c, ACTIVITY.door, PLACE.door, pos, TO_CAMERA)
  })

  // Along the mat, side-on to the camera so the stretch reads.
  const along = v(Math.SQRT1_2, 0, -Math.SQRT1_2)
  const across = v(Math.SQRT1_2, 0, Math.SQRT1_2)
  room.zones.stretch.forEach((c, i) => {
    const pos = AT.mat
      .clone()
      .addScaledVector(along, [0, -0.9, 0.9][i % 3])
      .addScaledVector(across, Math.floor(i / 3) * 0.9)
    put(`cat-${c.issue}`, c, ACTIVITY.stretch, PLACE.stretch, pos, Math.atan2(along.x, along.z))
  })

  room.zones.desk.forEach((c, i) => {
    const pos = i < DESK_SEATS.length ? v(DESK_SEATS[i], DESK_Y, -4.6) : v(-2.2 + ((i - 3) % 4) * 0.9, 0, -3.2 + Math.floor((i - 3) / 4) * 0.9)
    put(`cat-${c.issue}`, c, ACTIVITY.desk, PLACE.desk, pos, 0)
  })

  const { holder, queue } = room.post
  if (holder) {
    const pos = v(AT.post.x - 0.34, 0, AT.post.z + 0.34)
    put(stationKey(holder, 'generic-post'), holder, 'scratch', PLACE.post, pos, facing(pos, AT.post))
  }
  queue.forEach((c, i) => {
    const pos = v(AT.post.x - 0.2 - Math.floor(i / 5) * 0.8, 0, AT.post.z + 1.3 + (i % 5) * 0.8)
    put(stationKey(c, `generic-queue-${i}`), c, 'queue', PLACE.queue, pos, facing(pos, AT.post), 0.85)
  })

  if (room.tree) put(stationKey(room.tree, 'generic-tree'), room.tree, 'perch', PLACE.tree, v(AT.tree.x, TREE_TOP, AT.tree.z), TO_CAMERA, 0.9)

  room.basket.slice(0, BASKET_MAX).forEach((c, i) => {
    const upper = i >= 7
    const j = upper ? i - 7 : i
    const r = upper ? 0.3 : j === 0 ? 0 : 0.5
    const a = upper ? j * 1.26 + 0.6 : (j - 1) * (Math.PI / 3)
    const pos = v(AT.basket.x + Math.sin(a) * r, 0.18 + (upper ? 0.22 : 0), AT.basket.z + Math.cos(a) * r)
    put(`cat-${c.issue}`, c, 'sleep', PLACE.basket, pos, a * 2 + i, 0.5)
  })
  return out
}

// Zoom is relative to a fit of the whole room; the default crops the outer wall tops and floor corners.
export const ZOOM = { min: 1, max: 3, initial: 1.3 }
const BOUNDS = [-6.4, 6.3].flatMap((x) => [-0.4, 4.6].flatMap((y) => [-5.4, 5.3].map((z) => v(x, y, z))))

export class LofiRoom {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera()
  private timer = new THREE.Timer()
  private raycaster = new THREE.Raycaster()
  private pickables: THREE.Object3D[] = []
  private cats = new Map<string, Cat3D>()
  private servers = new Map<string, Server3D>()
  private placed = new Map<string, Placed>()
  private tickers: F.Tick[] = []
  private screens: THREE.Mesh[]
  private board: (groups: F.BoardGroup[]) => void
  private frame = 0
  private size = { w: 1, h: 1 }
  // The whole-room fit in camera space, and the current zoom and pan on top of it.
  private fit = { cx: 0, cy: 0, hw: 1, hh: 1 }
  private view = { zoom: ZOOM.initial, x: 0, y: 0 }
  private loaded = false
  music = false
  serving = false

  constructor(
    private canvas: HTMLCanvasElement,
    zoom = ZOOM.initial,
  ) {
    this.view.zoom = THREE.MathUtils.clamp(zoom, ZOOM.min, ZOOM.max)
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }))
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    r.toneMapping = THREE.ACESFilmicToneMapping
    r.toneMappingExposure = 1.1

    this.lights()
    const b: F.Build = { scene: this.scene, tick: (fn) => this.tickers.push(fn) }
    F.shell(b)
    F.rug(b, AT.rug)
    F.windowView(b)
    F.stringLights(b)
    this.screens = F.desk(b, DESK_SEATS)
    F.bookshelf(b)
    F.lavaLamp(b, [-5.8, 2.63, -1.35])
    F.mapTable(b, AT.map)
    F.door(b, AT.door)
    F.recordPlayer(b, AT.record, () => this.music)
    F.poster(b)
    this.board = F.whiteboard(b, [5.47, 2.45, -5.05])
    F.clock(b)
    F.floorLamp(b)
    F.bed(b, AT.bed)
    F.bed(b, AT.backlog, 'backlog', ['#e3a6a1', '#c47f7a'])
    F.mirror(b, AT.mirror, MIRROR_ROT)
    F.mat(b, AT.mat)
    F.post(b, AT.post)
    F.tree(b, AT.tree, TREE_TOP, () => this.serving)
    F.basket(b, AT.basket)
    F.plant(this.scene, b.tick, [5.5, 0, -2.6], 1.2)
    F.plant(this.scene, b.tick, [-1.6, 0, 4.6], 0.9)
    F.motes(b)
    this.scene.traverse((o) => o.userData.spot && this.pickables.push(o))

    const loop = (now?: number) => {
      this.frame = requestAnimationFrame(loop)
      this.tick(now)
    }
    loop()
  }

  private lights(): void {
    this.scene.add(new THREE.HemisphereLight('#c3b2ff', '#4a2f3a', 1.3))
    const key = new THREE.DirectionalLight('#ffd9b0', 1.5)
    key.position.set(7, 11, 6)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 })
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.02
    this.scene.add(key)
    const moon = new THREE.PointLight('#8fb3ff', 3, 7, 1.2)
    moon.position.set(-1, 2.4, -4.4)
    this.scene.add(moon)
  }

  // The camera looks down from the front-right corner and slowly sways.
  private aim(azimuth: number): void {
    const el = 0.66
    const d = 40
    this.camera.position.set(Math.sin(azimuth) * Math.cos(el) * d, 0.8 + Math.sin(el) * d, Math.cos(azimuth) * Math.cos(el) * d)
    this.camera.lookAt(0, 0.8, 0)
    this.camera.updateMatrixWorld()
  }

  get zoom(): number {
    return this.view.zoom
  }

  // Fit the whole room in the viewport at any aspect; zoom and pan then work inside that fit.
  resize(w: number, h: number): void {
    this.size = { w, h }
    this.renderer.setSize(w, h, false)
    this.aim(Math.PI / 4)
    const inv = this.camera.matrixWorldInverse
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const p of BOUNDS) {
      const q = p.clone().applyMatrix4(inv)
      x0 = Math.min(x0, q.x)
      x1 = Math.max(x1, q.x)
      y0 = Math.min(y0, q.y)
      y1 = Math.max(y1, q.y)
    }
    const aspect = w / h
    const hh = Math.max((y1 - y0) / 2, (x1 - x0) / 2 / aspect) * 1.04
    this.fit = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: hh * aspect, hh }
    this.applyView()
  }

  // Zoom by a factor, keeping the point under the given screen position (default: the centre) still.
  zoomBy(factor: number, clientX?: number, clientY?: number): void {
    const v = this.view
    const zoom = THREE.MathUtils.clamp(v.zoom * factor, ZOOM.min, ZOOM.max)
    if (clientX !== undefined && clientY !== undefined) {
      const [nx, ny] = this.ndc(clientX, clientY)
      // The point under the cursor, as an offset from the fit centre, stays put across the zoom.
      v.x += nx * this.fit.hw * (1 / v.zoom - 1 / zoom)
      v.y += ny * this.fit.hh * (1 / v.zoom - 1 / zoom)
    }
    v.zoom = zoom
    this.applyView()
  }

  // Pan by a drag of dx, dy pixels.
  panBy(dx: number, dy: number): void {
    this.view.x -= (dx / this.size.w) * 2 * (this.fit.hw / this.view.zoom)
    this.view.y += (dy / this.size.h) * 2 * (this.fit.hh / this.view.zoom)
    this.applyView()
  }

  // Apply zoom and pan, keeping the view inside the whole-room fit.
  private applyView(): void {
    const { fit, view } = this
    const hw = fit.hw / view.zoom
    const hh = fit.hh / view.zoom
    view.x = THREE.MathUtils.clamp(view.x, -(fit.hw - hw), fit.hw - hw)
    view.y = THREE.MathUtils.clamp(view.y, -(fit.hh - hh), fit.hh - hh)
    const cx = fit.cx + view.x
    const cy = fit.cy + view.y
    Object.assign(this.camera, { left: cx - hw, right: cx + hw, top: cy + hh, bottom: cy - hh, near: 0.1, far: 100 })
    this.camera.updateProjectionMatrix()
  }

  private ndc(clientX: number, clientY: number): [number, number] {
    const rect = this.canvas.getBoundingClientRect()
    return [((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1]
  }

  setRoom(room: Room): void {
    this.serving = room.tree !== null
    const next = layout(room)
    const keys = new Set(next.map((p) => p.key))
    for (const [k, cat] of this.cats) if (!keys.has(k)) cat.leaving = true
    for (const p of next) {
      let cat = this.cats.get(p.key)
      const first = !cat
      if (!cat) {
        cat = new Cat3D(p.key, isGeneric(p.cat) ? PLAIN : p.cat.look.coat)
        this.cats.set(p.key, cat)
        this.scene.add(cat.group)
        this.pickables.push(cat.group)
      }
      cat.leaving = false
      cat.activity = p.activity
      if (isGeneric(p.cat)) cat.setStatus(null, false)
      else cat.setStatus(p.cat.need, p.cat.active !== null, p.cat.teammate, p.cat.stale)
      cat.place(p.pos, p.rotY, p.size, first, !this.loaded)
    }
    this.loaded = true
    this.placed = new Map(next.map((p) => [p.key, p]))
    const working = room.zones.desk.length
    this.screens.forEach((s, i) => {
      const on = s.userData.on as THREE.Material
      if (!s.userData.off) s.userData.off = s.material
      s.material = i < working ? on : (s.userData.off as THREE.Material)
    })
  }

  // One server per session, live ones first, then by name; past the floor's room, the rest are left off.
  setSessions(sessions: Session[]): void {
    const ended = (s: Session) => (s.state === 'ended' ? 1 : 0)
    const shown = [...sessions].sort((a, b) => ended(a) - ended(b) || a.name.localeCompare(b.name)).slice(0, SERVERS_MAX)
    const names = new Set(shown.map((s) => s.name))
    for (const [name, server] of this.servers) {
      if (names.has(name)) continue
      this.scene.remove(server.group)
      this.pickables = this.pickables.filter((o) => o !== server.group)
      this.servers.delete(name)
    }
    shown.forEach((s, i) => {
      let server = this.servers.get(s.name)
      if (!server) {
        server = new Server3D(s.name)
        this.servers.set(s.name, server)
        this.scene.add(server.group)
        this.pickables.push(server.group)
      }
      server.group.position.copy(SERVER_SLOTS[i])
      server.group.rotation.y = Math.PI / 2
      server.set(s, `${s.verb ?? 'claude'}${s.issue !== null ? ` #${s.issue}` : ''}`)
    })
  }

  // The waiting-on-you whiteboard: what to write on it; its light pulses while there is anything.
  setWaiting(groups: F.BoardGroup[]): void {
    this.board(groups)
  }

  placement(key: string): Placed | undefined {
    return this.placed.get(key)
  }

  setSelected(key: string | null): void {
    for (const [k, cat] of this.cats) cat.selected = k === key
  }

  pick(clientX: number, clientY: number): Pick | null {
    this.raycaster.setFromCamera(new THREE.Vector2(...this.ndc(clientX, clientY)), this.camera)
    for (const hit of this.raycaster.intersectObjects(this.pickables, true)) {
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
        // Cats in the basket aren't picked one by one; the basket under them is.
        if (o.userData.pick && !this.cats.get(o.userData.pick)?.leaving && this.placed.get(o.userData.pick)?.place !== PLACE.basket)
          return { kind: 'cat', key: o.userData.pick }
        if (o.userData.session) return { kind: 'session', name: o.userData.session }
        if (o.userData.spot) return { kind: 'spot', spot: o.userData.spot }
      }
    }
    return null
  }

  private tick(now?: number): void {
    this.timer.update(now)
    const dt = Math.min(this.timer.getDelta(), 0.1)
    const t = this.timer.getElapsed()
    this.aim(Math.PI / 4 + 0.03 * Math.sin(t * 0.08))
    for (const fn of this.tickers) fn(t, dt)
    for (const server of this.servers.values()) server.update(t)
    for (const [k, cat] of this.cats) {
      if (cat.update(t, dt)) continue
      this.scene.remove(cat.group)
      this.pickables = this.pickables.filter((o) => o !== cat.group)
      cat.dispose()
      this.cats.delete(k)
    }
    if (this.size.w > 1) this.renderer.render(this.scene, this.camera)
  }

  dispose(): void {
    cancelAnimationFrame(this.frame)
    for (const cat of this.cats.values()) cat.dispose()
    this.renderer.dispose()
    disposeKit()
  }
}
