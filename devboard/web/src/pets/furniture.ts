// The room's furniture and props. A piece that marks a spot carries userData.spot so hovering it names the spot.
import * as THREE from 'three'
import { GEO, canvasTexture, dotMaterial, glow, glyphMaterial, own, part, rng, toon, toonMap, type V3 } from './kit'
import { codeTexture, drawSky, floorTexture, mapTexture, posterTexture, ropeTexture, rugTexture, weaveTexture } from './textures'

export type Spot = 'backlog' | 'bed' | 'mirror' | 'map' | 'door' | 'desk' | 'post' | 'tree' | 'basket' | 'record' | 'whiteboard'

export type Tick = (t: number, dt: number) => void

export interface Build {
  scene: THREE.Scene
  tick: (fn: Tick) => void
}

const H = 4.2
const WOOD = '#8b5a3c'
const TRIM = '#efe2cc'

function group(at: V3, spot?: Spot): THREE.Group {
  const g = new THREE.Group()
  g.position.set(...at)
  if (spot) g.userData.spot = spot
  return g
}

function still(m: THREE.Mesh): THREE.Mesh {
  m.castShadow = false
  return m
}

// Floor, two walls with wainscoting, and a hole in the back wall for the window.
export function shell({ scene }: Build): void {
  scene.add(still(part(GEO.box, toonMap(floorTexture()), [12.6, 0.4, 10.6], [-0.1, -0.2, -0.1])))
  const wall = toon('#7a6a96')
  const side = toon('#6c5d88')
  const low = toon('#4e4366')
  const trim = toon(TRIM)
  const back: [number, number, number, number][] = [
    // x, width, y, height
    [-4.55, 3.5, H / 2, H],
    [3.5, 5.4, H / 2, H],
    [-1, 3.6, 0.6, 1.2],
    [-1, 3.6, 3.8, 0.8],
  ]
  for (const [x, w, y, h] of back) scene.add(still(part(GEO.box, wall, [w, h, 0.3], [x, y, -5.25])))
  scene.add(still(part(GEO.box, side, [0.3, H, 10.6], [-6.25, H / 2, -0.1])))
  scene.add(still(part(GEO.box, low, [12.3, 1, 0.06], [-0.05, 0.5, -5.07])))
  scene.add(still(part(GEO.box, trim, [12.3, 0.07, 0.1], [-0.05, 1.02, -5.05])))
  scene.add(still(part(GEO.box, low, [0.06, 1, 10.5], [-6.07, 0.5, -0.05])))
  scene.add(still(part(GEO.box, trim, [0.1, 0.07, 10.5], [-6.05, 1.02, -0.05])))
}

export function rug({ scene }: Build, at: THREE.Vector3): void {
  const m = still(part(GEO.disc, toonMap(rugTexture()), 2.3, [at.x, 0.012, at.z], [-Math.PI / 2, 0, 0]))
  scene.add(m)
}

// The window over the desk: a sky that follows the clock, rain, a sill with a candle, and curtains.
export function windowView({ scene, tick }: Build): void {
  const sky = canvasTexture(512, 320, (ctx, w, h) => drawSky(ctx, w, h, new Date().getHours() + new Date().getMinutes() / 60))
  scene.add(part(GEO.plane, new THREE.MeshBasicMaterial({ map: sky, toneMapped: false }), [4.6, 3, 1], [-1, 2.3, -5.42]))
  let drawn = Date.now()
  tick(() => {
    if (Date.now() - drawn < 5 * 60_000) return
    drawn = Date.now()
    const c = sky.image as HTMLCanvasElement
    drawSky(c.getContext('2d')!, c.width, c.height, new Date().getHours() + new Date().getMinutes() / 60)
    sky.needsUpdate = true
  })

  const drops = 70
  const r = rng(5)
  const pos = new Float32Array(drops * 6)
  const geo = own(new THREE.BufferGeometry())
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const seeds = Array.from({ length: drops }, () => [-2.75 + r() * 3.5, r() * 2.2, 2.5 + r() * 1.5])
  const rain = new THREE.LineSegments(geo, own(new THREE.LineBasicMaterial({ color: '#c3d0ff', transparent: true, opacity: 0.45 })))
  scene.add(rain)
  tick((t) => {
    seeds.forEach(([x, y0, v], i) => {
      const y = 1.25 + ((((y0 - t * v) % 2.2) + 2.2) % 2.2)
      pos.set([x, y, -5.3, x - 0.03, y + 0.16, -5.3], i * 6)
    })
    geo.attributes.position.needsUpdate = true
  })

  scene.add(part(GEO.plane, glow('#cfe0ff', 0.08), [3.6, 2.2, 1], [-1, 2.3, -5.12]))
  const trim = toon(TRIM)
  for (const [x, y, w, h] of [
    [-2.85, 2.3, 0.1, 2.3],
    [0.85, 2.3, 0.1, 2.3],
    [-1, 3.45, 3.8, 0.1],
    [-1, 1.15, 3.8, 0.1],
    [-1, 2.3, 0.06, 2.2],
    [-1, 2.3, 3.6, 0.06],
  ])
    scene.add(part(GEO.box, trim, [w, h, 0.34], [x, y, -5.2]))
  scene.add(part(GEO.box, trim, [4, 0.08, 0.3], [-1, 1.16, -4.98]))

  const candle = group([0.45, 1.2, -4.96])
  candle.add(part(GEO.cyl, toon('#f6ead2'), [0.05, 0.16, 0.05], [0, 0.08, 0]))
  const flame = new THREE.Sprite(dotMaterial('#ffcf7a', 0.9))
  flame.position.y = 0.22
  flame.scale.setScalar(0.16)
  candle.add(flame, part(GEO.sphere, glow('#ffe7a8'), [0.018, 0.035, 0.018], [0, 0.2, 0]))
  scene.add(candle)
  plant(scene, tick, [-2.4, 1.2, -4.98], 0.45)

  const rose = toon('#cf8a8f')
  scene.add(part(GEO.cyl, toon('#3b2f45'), [0.025, 4.6, 0.025], [-1, 3.62, -4.9], [0, 0, Math.PI / 2]))
  for (const x of [-3.15, 1.15]) {
    const c = group([x, 3.6, -4.88])
    for (let i = 0; i < 4; i++) c.add(part(GEO.cyl, rose, [0.11, 2.9, 0.09], [(i - 1.5) * 0.15, -1.45, (i % 2) * 0.04]))
    scene.add(c)
    tick((t) => (c.rotation.z = 0.015 * Math.sin(t * 0.7 + x)))
  }
}

// Fairy lights along the top of both walls.
export function stringLights({ scene, tick }: Build): void {
  const colors = ['#ffd27a', '#ff9fb2', '#a8e6ff', '#c9b2ff']
  const halos = colors.map((c) => dotMaterial(c, 0.6))
  const bulbs = colors.map((c) => own(new THREE.MeshBasicMaterial({ color: c })))
  const runs: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-6, 3.95, -5.02), new THREE.Vector3(6.1, 3.95, -5.02)],
    [new THREE.Vector3(-6.02, 3.95, -5), new THREE.Vector3(-6.02, 3.95, 5)],
  ]
  let n = 0
  for (const [a, b] of runs) {
    const pts: THREE.Vector3[] = []
    const spans = 4
    for (let i = 0; i <= 60; i++) {
      const f = i / 60
      const p = a.clone().lerp(b, f)
      p.y -= 0.32 * Math.sin(Math.PI * ((f * spans) % 1))
      pts.push(p)
      if (i % 3 === 1) {
        const k = n++ % colors.length
        const bulb = part(GEO.sphere, bulbs[k], 0.045, [p.x, p.y - 0.05, p.z])
        bulb.castShadow = false
        const halo = new THREE.Sprite(halos[k])
        halo.position.copy(bulb.position)
        halo.scale.setScalar(0.4)
        scene.add(bulb, halo)
      }
    }
    scene.add(new THREE.Line(own(new THREE.BufferGeometry().setFromPoints(pts)), own(new THREE.LineBasicMaterial({ color: '#2a2333' }))))
  }
  tick((t) => halos.forEach((h, i) => (h.opacity = 0.45 + 0.25 * Math.sin(t * 1.3 + i * 1.7))))
}

export function desk({ scene, tick }: Build, seats: number[]): THREE.Mesh[] {
  const d = group([-1, 0, -4.35], 'desk')
  const wood = toon(WOOD)
  d.add(part(GEO.box, toon('#9c6b47'), [3.5, 0.1, 1.1], [0, 0.85, 0]))
  for (const [x, z] of [
    [-1.65, -0.45],
    [1.65, -0.45],
    [-1.65, 0.45],
    [1.65, 0.45],
  ])
    d.add(part(GEO.box, wood, [0.08, 0.8, 0.08], [x, 0.4, z]))
  d.add(part(GEO.box, wood, [3.3, 0.06, 0.06], [0, 0.25, -0.45]))
  scene.add(d)

  const code = codeTexture()
  const on = new THREE.MeshBasicMaterial({ map: code, toneMapped: false })
  own(on)
  tick((_, dt) => (code.offset.y = (code.offset.y + dt * 0.06) % 1))
  const screens: THREE.Mesh[] = []
  const shell = toon('#c9c3d6')
  const stickers = ['#ff9fb2', '#a8e6ff', '#ffd27a']
  seats.forEach((x, i) => {
    // Built with the user at +z, then turned so the cat behind it faces the room.
    const l = group([x, 0.9, -4.02])
    l.rotation.y = Math.PI
    l.add(part(GEO.box, shell, [0.5, 0.025, 0.34], [0, 0.0125, 0]))
    l.add(part(GEO.box, toon('#3a3548'), [0.44, 0.005, 0.18], [0, 0.027, -0.03]))
    const lid = new THREE.Group()
    lid.position.set(0, 0.025, -0.17)
    lid.rotation.x = -0.28
    lid.add(part(GEO.box, shell, [0.5, 0.34, 0.02], [0, 0.17, 0]))
    const screen = part(GEO.plane, glow('#1c1b2b'), [0.44, 0.28, 1], [0, 0.175, 0.011])
    screen.castShadow = false
    screens.push(screen)
    lid.add(screen, part(GEO.disc, glow(stickers[i % 3]), 0.05, [0.1, 0.22, -0.011], [0, Math.PI, 0]))
    l.add(lid)
    scene.add(l)
  })
  // The screen material when a cat is working at it.
  screens.forEach((s) => (s.userData.on = on))

  const lamp = group([0.6, 0.9, -4.72])
  lamp.add(part(GEO.cyl, toon('#3b3350'), [0.12, 0.04, 0.12], [0, 0.02, 0]))
  lamp.add(part(GEO.cyl, toon('#3b3350'), [0.02, 0.6, 0.02], [0, 0.3, 0], [0, 0, 0.12]))
  lamp.add(part(GEO.shade, toon('#e8b04a', THREE.DoubleSide), [0.16, 0.2, 0.16], [-0.12, 0.6, 0.06], [0, 0, 0.6]))
  lamp.add(part(GEO.sphere, glow('#fff1c9'), 0.05, [-0.14, 0.55, 0.06]))
  scene.add(lamp)
  const light = new THREE.PointLight('#ffb35e', 5, 5.5, 1.3)
  light.position.set(0.4, 1.4, -4.55)
  scene.add(light)

  const mug = group([-2.55, 0.9, -4.0])
  mug.add(part(GEO.cyl, toon('#efe0c4'), [0.075, 0.13, 0.075], [0, 0.065, 0]))
  mug.add(part(GEO.disc, toon('#4a2c1d'), 0.065, [0, 0.125, 0], [-Math.PI / 2, 0, 0]))
  mug.add(part(GEO.torus, toon('#efe0c4'), [0.045, 0.045, 0.06], [0.085, 0.065, 0], [0, 0, Math.PI / 2]))
  scene.add(mug)
  const puffs = Array.from({ length: 6 }, () => new THREE.Sprite(dotMaterial('#ffffff', 0.25)))
  for (const p of puffs) mug.add(p)
  tick((t) =>
    puffs.forEach((p, i) => {
      const f = (t * 0.25 + i / puffs.length) % 1
      p.position.set(0.04 * Math.sin(t * 1.5 + i * 2) * f * 3, 0.15 + f * 0.6, 0)
      p.scale.setScalar(0.05 + f * 0.18)
      p.material.opacity = 0.3 * Math.sin(f * Math.PI)
    }),
  )

  const books = group([-2.5, 0.9, -4.62])
  ;['#e07a5f', '#81b29a', '#f2cc8f'].forEach((c, i) =>
    books.add(part(GEO.box, toon(c), [0.42 - i * 0.04, 0.06, 0.3], [0, 0.03 + i * 0.06, 0], [0, i * 0.2, 0])),
  )
  scene.add(books)
  return screens
}

export function bookshelf({ scene, tick }: Build): void {
  const s = group([-5.8, 0, -1.8])
  const wood = toon('#6e4630')
  s.add(part(GEO.box, toon('#5a3a29'), [0.04, 2.6, 1.5], [-0.18, 1.3, 0]))
  for (const z of [-0.72, 0.72]) s.add(part(GEO.box, wood, [0.42, 2.6, 0.06], [0, 1.3, z]))
  const shelves = [0.05, 0.7, 1.35, 2.0, 2.6]
  for (const y of shelves) s.add(part(GEO.box, wood, [0.42, 0.05, 1.5], [0, y, 0]))
  const palette = ['#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#9c89b8', '#f0a6ca', '#b8bedd', '#5e548e', '#e9c46a']
  const r = rng(21)
  for (const y of shelves.slice(0, -1)) {
    let z = -0.66
    while (z < 0.6) {
      const w = 0.06 + r() * 0.07
      const h = 0.34 + r() * 0.2
      const lean = r() < 0.12 ? 0.25 : 0
      s.add(part(GEO.box, toon(palette[Math.floor(r() * palette.length)]), [0.3, h, w], [0, y + 0.025 + h / 2, z + w / 2], [lean, 0, 0]))
      z += w + 0.01 + (r() < 0.1 ? 0.15 : 0)
    }
  }
  scene.add(s)
  plant(scene, tick, [-5.8, 2.63, -2.2], 0.4)
}

// The map table (planning), with the same map framed on the wall above it.
export function mapTable({ scene }: Build, at: THREE.Vector3): void {
  const t = group([at.x, 0, at.z], 'map')
  const wood = toon('#7b4f36')
  t.add(part(GEO.cyl, toon('#9c6b47'), [0.65, 0.06, 0.65], [0, 0.42, 0]))
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    t.add(part(GEO.cyl, wood, [0.04, 0.4, 0.04], [Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4]))
  }
  const map = toonMap(mapTexture())
  t.add(part(GEO.plane, map, [0.95, 0.67, 1], [0, 0.455, 0], [-Math.PI / 2, 0, 0.25]))
  scene.add(t)

  // Over the stacked session servers, high enough to clear them.
  const wallMap = group([-6.02, 2.85, 1], 'map')
  wallMap.add(part(GEO.plane, map, [1.6, 1.12, 1], [0, 0, 0], [0, Math.PI / 2, 0]))
  wallMap.add(part(GEO.box, toon('#5a3a29'), [0.04, 1.22, 1.7], [-0.03, 0, 0]))
  scene.add(wallMap)
}

export function door({ scene }: Build, at: THREE.Vector3): void {
  const d = group([at.x, 0, -4.97], 'door')
  const trim = toon(TRIM)
  d.add(part(GEO.box, trim, [0.12, 2.45, 0.12], [-0.7, 1.22, 0]))
  d.add(part(GEO.box, trim, [0.12, 2.45, 0.12], [0.7, 1.22, 0]))
  d.add(part(GEO.box, trim, [1.52, 0.12, 0.12], [0, 2.43, 0]))
  d.add(part(GEO.box, toon('#3e6f77'), [1.3, 2.36, 0.08], [0, 1.18, 0.02]))
  const inset = toon('#4b828a')
  for (const y of [0.6, 1.7]) d.add(part(GEO.box, inset, [0.9, 0.7, 0.02], [0, y, 0.07]))
  d.add(part(GEO.sphere, toon('#e2b84f'), 0.05, [0.48, 1.1, 0.1]))
  d.add(part(GEO.box, toon('#c99a5b'), [1.4, 0.02, 0.7], [0, 0.01, 0.75]))
  scene.add(d)
}

// The turntable that tunes in the lofi radio; its record spins and notes float up while it plays.
export function recordPlayer({ scene, tick }: Build, at: THREE.Vector3, playing: () => boolean): void {
  const g = group([at.x, 0, at.z], 'record')
  g.add(part(GEO.box, toon('#7a4b33'), [1.3, 0.6, 0.5], [0, 0.34, 0]))
  for (const x of [-0.58, 0.58]) g.add(part(GEO.box, toon('#5a3a29'), [0.05, 0.05, 0.4], [x, 0.025, 0]))
  g.add(part(GEO.box, toon('#2c2a35'), [0.62, 0.08, 0.44], [-0.2, 0.68, 0]))
  const vinyl = new THREE.Group()
  vinyl.position.set(-0.25, 0.73, 0)
  vinyl.add(part(GEO.cyl, toon('#141218'), [0.18, 0.012, 0.18]))
  vinyl.add(part(GEO.cyl, toon('#ff9fb2'), [0.06, 0.016, 0.06]))
  vinyl.add(part(GEO.box, toon('#fff1c9'), [0.03, 0.017, 0.012], [0.03, 0, 0]))
  g.add(vinyl)
  g.add(part(GEO.box, toon('#d0c8dc'), [0.02, 0.02, 0.3], [-0.02, 0.76, 0.02], [0, 0.4, 0]))
  const sleeves = ['#f2cc8f', '#9c89b8', '#81b29a']
  sleeves.forEach((c, i) => g.add(part(GEO.box, toon(c), [0.42, 0.42, 0.02], [0.3 + i * 0.05, 0.86, -0.12 + i * 0.03], [-0.2, 0, 0])))
  scene.add(g)
  const notes = ['♪', '♫', '♪'].map((n, i) => {
    const s = new THREE.Sprite(glyphMaterial(n, ['#ffd27a', '#ff9fb2', '#a8e6ff'][i]).clone())
    own(s.material)
    g.add(s)
    return s
  })
  tick((t, dt) => {
    const on = playing()
    if (on) vinyl.rotation.y -= dt * 3.5
    notes.forEach((s, i) => {
      s.visible = on
      if (!on) return
      const f = (t * 0.3 + i / 3) % 1
      s.position.set(-0.25 + Math.sin(t + i * 2) * 0.25, 0.9 + f * 1.1, 0.1)
      s.scale.setScalar(0.25)
      s.material.opacity = Math.sin(f * Math.PI)
    })
  })
}

export interface BoardLine {
  issue: string
  why: string
  title: string
}

export interface BoardGroup {
  owner: string | null
  avatarUrl: string | null
  lines: BoardLine[]
}

const BOARD_ROWS = 6
const MARKER = '"Marker Felt", "Chalkboard SE", "Comic Sans MS", ui-rounded, sans-serif'
// Tight enough that three headings, six rows, and "+n more" fit the 620 px texture.
const BOARD_TOP = 76
const HEADING_H = 38
const ROW_H = 64
const AVATAR = 28

function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text
  let s = text
  while (s.length > 1 && ctx.measureText(`${s}…`).width > width) s = s.slice(0, -1)
  return `${s}…`
}

// A loaded avatar, or the owner's initial in a circle until it loads or when it can't.
function drawAvatar(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, login: string, x: number, y: number): void {
  const r = AVATAR / 2
  ctx.save()
  ctx.beginPath()
  ctx.arc(x + r, y + r, r, 0, Math.PI * 2)
  if (img) {
    ctx.clip()
    ctx.drawImage(img, x, y, AVATAR, AVATAR)
  } else {
    ctx.fillStyle = '#d97706'
    ctx.fill()
    ctx.fillStyle = '#f6f3ec'
    ctx.font = `bold 20px ${MARKER}`
    ctx.textAlign = 'center'
    ctx.fillText(login[0]?.toUpperCase() ?? '?', x + r, y + 5)
  }
  ctx.restore()
}

function drawBoard(ctx: CanvasRenderingContext2D, w: number, h: number, groups: BoardGroup[], avatar: (url: string | null) => HTMLImageElement | null): void {
  const total = groups.reduce((n, g) => n + g.lines.length, 0)
  ctx.fillStyle = '#f6f3ec'
  ctx.fillRect(0, 0, w, h)
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#d97706'
  ctx.font = `bold 44px ${MARKER}`
  ctx.fillText(total ? `Waiting on you (${total})` : 'Waiting on you', 24, 16)
  ctx.fillRect(24, 66, w - 48, 4)
  if (total === 0) {
    ctx.fillStyle = '#15803d'
    ctx.font = `44px ${MARKER}`
    ctx.fillText('Nothing! ✓', 24, 100)
    return
  }
  let y = BOARD_TOP
  let drawn = 0
  for (const g of groups) {
    if (drawn === BOARD_ROWS) break
    if (g.owner) {
      drawAvatar(ctx, avatar(g.avatarUrl), g.owner, 24, y + 4)
      ctx.fillStyle = '#d97706'
      ctx.font = `bold 28px ${MARKER}`
      ctx.fillText(fit(ctx, g.owner, w - 72 - AVATAR), 32 + AVATAR, y + 4)
    } else {
      ctx.fillStyle = '#a8a29e'
      ctx.font = `28px ${MARKER}`
      ctx.fillText('unclaimed', 24, y + 4)
    }
    y += HEADING_H
    for (const l of g.lines.slice(0, BOARD_ROWS - drawn)) {
      ctx.font = `bold 34px ${MARKER}`
      ctx.fillStyle = '#1e3a8a'
      ctx.fillText(l.issue, 24, y)
      const x = 36 + ctx.measureText(l.issue).width
      ctx.fillStyle = '#b91c1c'
      ctx.fillText(fit(ctx, l.why, w - x - 24), x, y)
      ctx.font = `24px ${MARKER}`
      ctx.fillStyle = '#57534e'
      ctx.fillText(fit(ctx, l.title, w - 48), 24, y + 36)
      y += ROW_H
      drawn++
    }
  }
  if (total > drawn) {
    ctx.font = `28px ${MARKER}`
    ctx.fillStyle = '#57534e'
    ctx.fillText(`+${total - drawn} more`, w - 170, h - 38)
  }
}

// The waiting-on-you whiteboard beside the door, with an amber light over it that pulses while anything waits.
export function whiteboard({ scene, tick }: Build, at: V3): (groups: BoardGroup[]) => void {
  const g = group(at, 'whiteboard')
  // Avatars by URL: loaded, still loading (null), or failed (null); a load redraws the board with the latest groups.
  const avatars = new Map<string, HTMLImageElement | null>()
  let groups: BoardGroup[] = []
  const avatar = (url: string | null): HTMLImageElement | null => {
    if (!url) return null
    if (!avatars.has(url)) {
      avatars.set(url, null)
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        avatars.set(url, img)
        draw()
      }
      img.src = url
    }
    return avatars.get(url) ?? null
  }
  const tex = canvasTexture(512, 620, (ctx, w, h) => drawBoard(ctx, w, h, [], avatar))
  const draw = () => {
    const c = tex.image as HTMLCanvasElement
    drawBoard(c.getContext('2d')!, c.width, c.height, groups, avatar)
    tex.needsUpdate = true
  }
  g.add(part(GEO.box, toon('#c9ced6'), [1.4, 1.72, 0.05]))
  g.add(part(GEO.plane, own(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })), [1.3, 1.62, 1], [0, 0, 0.03]))
  g.add(part(GEO.box, toon('#9aa1ad'), [1.2, 0.04, 0.1], [0, -0.88, 0.05]))
  const pens = ['#1e3a8a', '#b91c1c', '#15803d']
  pens.forEach((c, i) => g.add(part(GEO.cyl, toon(c), [0.02, 0.16, 0.02], [-0.4 + i * 0.12, -0.85, 0.07], [0, 0, Math.PI / 2])))

  const lit = own(new THREE.MeshBasicMaterial({ color: '#ffb02e' }))
  const off = toon('#6b6478')
  const bulb = part(GEO.sphere, off, [0.12, 0.08, 0.08], [0, 0.98, 0.06])
  g.add(part(GEO.box, toon('#3b2f45'), [0.3, 0.06, 0.1], [0, 0.94, 0.04]), bulb)
  const halo = new THREE.Sprite(dotMaterial('#ffa630', 0.8))
  halo.position.set(0, 0.98, 0.1)
  const wash = new THREE.PointLight('#ffa63a', 0, 3.2, 1.6)
  wash.position.set(0, 0.6, 0.6)
  g.add(halo, wash)
  scene.add(g)

  let waiting = 0
  tick((t) => {
    const on = waiting > 0
    bulb.material = on ? lit : off
    halo.visible = on
    const pulse = 0.5 + 0.5 * Math.sin(t * 3)
    halo.scale.setScalar(0.5 + 0.25 * pulse)
    halo.material.opacity = 0.5 + 0.4 * pulse
    wash.intensity = on ? 1.2 + 1.6 * pulse : 0
  })

  return (next) => {
    groups = next
    waiting = groups.reduce((n, gr) => n + gr.lines.length, 0)
    draw()
  }
}

// A lava lamp on top of the bookshelf.
export function lavaLamp({ scene, tick }: Build, at: V3): void {
  const metal = toon('#b9b3cc')
  const lamp = group(at)
  lamp.scale.setScalar(1.4)
  lamp.add(part(own(new THREE.CylinderGeometry(0.55, 1, 1, 24)), metal, [0.13, 0.22, 0.13], [0, 0.11, 0]))
  lamp.add(part(own(new THREE.CylinderGeometry(0.6, 1, 1, 24)), glow('#e0306f', 0.55), [0.1, 0.52, 0.1], [0, 0.48, 0]))
  lamp.add(part(own(new THREE.CylinderGeometry(0.45, 1, 1, 24)), metal, [0.065, 0.1, 0.065], [0, 0.79, 0]))
  const blobs = [0.045, 0.035, 0.05, 0.03].map((r, i) => {
    const b = part(GEO.sphere, glow('#ffc04d'), r)
    b.castShadow = false
    lamp.add(b)
    return { b, r, speed: 0.18 + i * 0.05, phase: i * 1.9 }
  })
  const halo = new THREE.Sprite(dotMaterial('#ff6f9f', 0.35))
  halo.position.y = 0.5
  halo.scale.setScalar(1.1)
  lamp.add(halo)
  scene.add(lamp)
  const light = new THREE.PointLight('#ff7aa8', 2.2, 3.2, 1.4)
  light.position.set(at[0] + 0.35, at[1] + 0.7, at[2])
  scene.add(light)

  // Wax rises and sinks inside the glass, which narrows toward the top.
  tick((t) => {
    for (const { b, r, speed, phase } of blobs) {
      const f = 0.5 - 0.5 * Math.cos(t * speed + phase)
      const y = 0.27 + f * 0.4
      const inside = 0.1 - 0.04 * ((y - 0.22) / 0.52) - r
      b.position.set(Math.sin(t * 0.3 + phase) * inside * 0.6, y, Math.cos(t * 0.23 + phase) * inside * 0.6)
      const squash = 1 + 0.25 * Math.sin(t * speed * 2 + phase)
      b.scale.set(r / squash, r * squash * 1.3, r / squash)
    }
    halo.material.opacity = 0.3 + 0.06 * Math.sin(t * 0.5)
  })
}

export function poster({ scene }: Build): void {
  const p = group([2.3, 2.45, -5.05])
  p.add(part(GEO.box, toon('#3b2f45'), [1.1, 1.45, 0.04]))
  p.add(part(GEO.plane, toonMap(posterTexture()), [1, 1.35, 1], [0, 0, 0.025]))
  scene.add(p)
}

// A wall clock showing the real time.
export function clock({ scene, tick }: Build): void {
  const c = group([-6.04, 2.75, 3.1])
  c.rotation.y = Math.PI / 2
  c.add(part(GEO.cyl, toon(TRIM), [0.32, 0.04, 0.32], [0, 0, 0], [Math.PI / 2, 0, 0]))
  c.add(part(GEO.torus, toon('#3b2f45'), [0.32, 0.32, 0.25]))
  const hand = (len: number, w: number) => {
    const pivot = new THREE.Group()
    pivot.position.z = 0.03
    pivot.add(part(GEO.box, toon('#2a2333'), [w, len, 0.01], [0, len / 2, 0]))
    c.add(pivot)
    return pivot
  }
  const hour = hand(0.15, 0.03)
  const minute = hand(0.24, 0.02)
  scene.add(c)
  tick(() => {
    const d = new Date()
    minute.rotation.z = -((d.getMinutes() + d.getSeconds() / 60) / 60) * Math.PI * 2
    hour.rotation.z = -(((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2
  })
}

export function plant(scene: THREE.Scene, tick: (fn: Tick) => void, at: V3, size: number): void {
  const p = group(at)
  p.scale.setScalar(size)
  p.add(part(GEO.pot, toon('#c96f4a'), [0.22, 0.32, 0.22], [0, 0.16, 0]))
  p.add(part(GEO.disc, toon('#4a2c1d'), 0.2, [0, 0.315, 0], [-Math.PI / 2, 0, 0]))
  const greens = ['#5f9e6e', '#78b07f', '#4d8a5e']
  const leaves = new THREE.Group()
  leaves.position.y = 0.3
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const up = i % 2 ? 0.7 : 0.4
    const leaf = part(GEO.sphere, toon(greens[i % 3]), [0.09, 0.04, 0.28], [Math.sin(a) * 0.18, 0.2 + up * 0.2, Math.cos(a) * 0.18], [-up, a, 0])
    leaves.add(leaf)
  }
  leaves.add(part(GEO.sphere, toon(greens[1]), [0.08, 0.3, 0.08], [0, 0.35, 0]))
  p.add(leaves)
  scene.add(p)
  const phase = at[0] * 3
  tick((t) => (leaves.rotation.z = 0.03 * Math.sin(t * 0.9 + phase)))
}

export function floorLamp({ scene }: Build): void {
  const l = group([-5.35, 0, 4.4])
  l.add(part(GEO.cyl, toon('#3b3350'), [0.22, 0.04, 0.22], [0, 0.02, 0]))
  l.add(part(GEO.cyl, toon('#3b3350'), [0.025, 1.7, 0.025], [0, 0.85, 0]))
  l.add(part(own(new THREE.CylinderGeometry(0.5, 1, 1, 24, 1, true)), toon('#f3d9b1', THREE.DoubleSide), [0.28, 0.38, 0.28], [0, 1.8, 0]))
  l.add(part(GEO.sphere, glow('#fff1c9'), 0.08, [0, 1.72, 0]))
  scene.add(l)
  const light = new THREE.PointLight('#ffc27a', 4, 6, 1.3)
  light.position.set(-5.2, 1.7, 4.3)
  scene.add(light)
}

export function bed({ scene }: Build, at: THREE.Vector3, spot: Spot = 'bed', colors: [string, string] = ['#b3a6dd', '#8d7fc4']): void {
  const b = group([at.x, 0, at.z], spot)
  b.add(part(GEO.cyl, toon(colors[0]), [0.95, 0.18, 0.95], [0, 0.09, 0]))
  b.add(part(GEO.torus, toon(colors[1]), [0.98, 0.98, 1.3], [0, 0.2, 0], [-Math.PI / 2, 0, 0]))
  scene.add(b)
}

// The grooming mirror (refining): a framed pane on two feet, its face toward local +z.
export function mirror({ scene }: Build, at: THREE.Vector3, rotY: number): void {
  const g = group([at.x, 0, at.z], 'mirror')
  g.rotation.y = rotY
  const wood = toon(WOOD)
  for (const x of [-0.34, 0.34]) g.add(part(GEO.box, wood, [0.08, 0.05, 0.5], [x, 0.025, -0.05]))
  // Leaning back a little, like a floor mirror on its stand.
  const frame = new THREE.Group()
  frame.position.set(0, 0.05, 0)
  frame.rotation.x = -0.08
  frame.add(part(GEO.box, toon('#c99a5b'), [0.82, 1.6, 0.06], [0, 0.85, 0]))
  frame.add(part(GEO.plane, glow('#cfe3f2'), [0.66, 1.42, 1], [0, 0.85, 0.032]))
  frame.add(part(GEO.plane, glow('#ffffff', 0.45), [0.08, 0.9, 1], [-0.12, 0.95, 0.034], [0, 0, -0.5]))
  frame.add(part(GEO.plane, glow('#ffffff', 0.3), [0.04, 0.6, 1], [0.04, 0.85, 0.034], [0, 0, -0.5]))
  g.add(frame)
  scene.add(g)
}

// A rug with a ball of yarn: decoration, no stage's spot.
export function mat({ scene, tick }: Build, at: THREE.Vector3): void {
  const m = group([at.x, 0, at.z])
  m.rotation.y = Math.PI / 4
  m.add(part(GEO.box, toon('#8fbf9f'), [2.4, 0.03, 0.8], [0, 0.03, 0]))
  m.add(part(GEO.cyl, toon('#7aa98a'), [0.1, 0.8, 0.1], [1.25, 0.1, 0], [Math.PI / 2, 0, 0]))
  scene.add(m)
  const yarn = group([at.x + 1.2, 0, at.z + 1.4])
  yarn.add(part(GEO.sphere, toon('#e9a6ff'), 0.13, [0, 0.13, 0]))
  yarn.add(part(GEO.torus, toon('#c77ddf'), [0.11, 0.11, 0.1], [0, 0.13, 0], [0.6, 0.3, 0]))
  yarn.add(part(GEO.torus, toon('#c77ddf'), [0.11, 0.11, 0.1], [0, 0.13, 0], [-0.4, 1.2, 0]))
  scene.add(yarn)
  tick((t) => (yarn.rotation.y = 0.2 * Math.sin(t * 0.5)))
}

export function post({ scene, tick }: Build, at: THREE.Vector3): void {
  const p = group([at.x, 0, at.z], 'post')
  p.add(part(GEO.box, toon('#b3a6dd'), [0.9, 0.1, 0.9], [0, 0.05, 0]))
  p.add(part(GEO.cyl, toonMap(ropeTexture()), [0.14, 1.5, 0.14], [0, 0.85, 0]))
  p.add(part(GEO.cyl, toon('#b3a6dd'), [0.34, 0.08, 0.34], [0, 1.64, 0]))
  const toy = new THREE.Group()
  toy.position.set(0.25, 1.62, 0.1)
  toy.add(part(GEO.cyl, toon('#eee'), [0.005, 0.4, 0.005], [0, -0.2, 0]))
  toy.add(part(GEO.sphere, toon('#ff9fb2'), 0.06, [0, -0.42, 0]))
  p.add(toy)
  scene.add(p)
  tick((t) => (toy.rotation.z = 0.25 * Math.sin(t * 1.6)))
}

// The cat tree (dev servers); its lantern glows while a branch is served.
export function tree({ scene, tick }: Build, at: THREE.Vector3, top: number, serving: () => boolean): void {
  const g = group([at.x, 0, at.z], 'tree')
  const rope = toonMap(ropeTexture())
  const carpet = toon('#9b8ec4')
  g.add(part(GEO.box, carpet, [1.3, 0.12, 1.3], [0, 0.06, 0]))
  g.add(part(GEO.cyl, rope, [0.1, 1.0, 0.1], [-0.3, 0.55, 0.3]))
  g.add(part(GEO.cyl, rope, [0.1, 1.85, 0.1], [0.32, 0.95, -0.25]))
  g.add(part(GEO.cyl, rope, [0.1, top, 0.1], [-0.1, top / 2, -0.35]))
  g.add(part(GEO.cyl, carpet, [0.42, 0.1, 0.42], [-0.3, 1.05, 0.3]))
  g.add(part(GEO.cyl, carpet, [0.42, 0.1, 0.42], [0.32, 1.9, -0.25]))
  g.add(part(GEO.cyl, carpet, [0.52, 0.1, 0.52], [0, top - 0.05, 0]))
  g.add(part(GEO.torus, toon('#b3a6dd'), [0.46, 0.46, 0.5], [0, top + 0.02, 0], [-Math.PI / 2, 0, 0]))
  const lit = own(new THREE.MeshBasicMaterial({ color: '#7cf2a0' }))
  const off = toon('#6b6478')
  const lantern = part(GEO.sphere, off, 0.09, [0.5, 1.75, -0.25])
  const halo = new THREE.Sprite(dotMaterial('#7cf2a0', 0.8))
  halo.position.copy(lantern.position)
  halo.scale.setScalar(0.6)
  g.add(part(GEO.cyl, toon('#eee'), [0.005, 0.12, 0.005], [0.5, 1.85, -0.25]), lantern, halo)
  scene.add(g)
  tick((t) => {
    const on = serving()
    lantern.material = on ? lit : off
    halo.visible = on
    halo.material.opacity = 0.55 + 0.3 * Math.sin(t * 2.5)
  })
}

export function basket({ scene }: Build, at: THREE.Vector3): void {
  const b = group([at.x, 0, at.z], 'basket')
  const weave = toonMap(weaveTexture(), THREE.DoubleSide)
  b.add(part(own(new THREE.CylinderGeometry(0.95, 0.8, 0.42, 28, 1, true)), weave, 1, [0, 0.21, 0]))
  b.add(part(GEO.cyl, toon('#9a683a'), [0.8, 0.04, 0.8], [0, 0.02, 0]))
  b.add(part(GEO.torus, toon('#9a683a'), [0.95, 0.95, 0.5], [0, 0.42, 0], [-Math.PI / 2, 0, 0]))
  b.add(part(GEO.cyl, toon('#f3e3c3'), [0.8, 0.12, 0.8], [0, 0.1, 0]))
  // An unseen hit volume over the sleeping cats, so hovering the pile picks the basket as one solid shape.
  const hit = part(GEO.cyl, toon(WOOD), [0.95, 0.9, 0.95], [0, 0.45, 0])
  hit.visible = false
  b.add(hit)
  scene.add(b)
}

// Dust motes drifting through the lamplight.
export function motes({ scene, tick }: Build): void {
  const n = 70
  const r = rng(9)
  const base = Array.from({ length: n }, () => [-5.5 + r() * 11, 0.3 + r() * 3.3, -4.5 + r() * 9, r() * 10])
  const pos = new Float32Array(n * 3)
  const geo = own(new THREE.BufferGeometry())
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const dot = canvasTexture(32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, 'rgba(255,240,200,1)')
    g.addColorStop(1, 'rgba(255,240,200,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 32, 32)
  })
  const m = own(new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, map: dot, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }))
  scene.add(new THREE.Points(geo, m))
  tick((t) =>
    base.forEach(([x, y, z, p], i) => {
      pos.set([x + Math.sin(t * 0.13 + p) * 0.4, y + Math.sin(t * 0.21 + p * 2) * 0.3, z + Math.cos(t * 0.11 + p) * 0.4], i * 3)
    }),
  )
  tick(() => (geo.attributes.position.needsUpdate = true))
}
