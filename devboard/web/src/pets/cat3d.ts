// A low-poly cat for the 3D room: coat from the pets model, pose and motion from its activity, and a walk between spots.
import * as THREE from 'three'
import type { Coat, Need } from '../../../src/pets'
import type { Activity } from './words'
import { GEO, LIGHT, fur as furMat, glyphMaterial, needMaterial, part } from './kit'

interface Pose {
  s: [number, number, number]
  tilt: number
  head: [number, number, number]
  nod: number
}

// The cat faces +z. tilt leans the body forward, nod tips the face down.
const POSES = {
  sit: { s: [1, 1, 1], tilt: 0, head: [0, 0.68, 0.1], nod: 0 },
  loaf: { s: [1.18, 0.58, 1.3], tilt: 0, head: [0, 0.4, 0.3], nod: 0.15 },
  bow: { s: [1, 0.72, 1.45], tilt: 0.42, head: [0, 0.34, 0.52], nod: -0.45 },
  rear: { s: [0.95, 1.28, 0.95], tilt: 0.28, head: [0, 0.96, 0.32], nod: -0.35 },
} satisfies Record<string, Pose>

type PoseName = keyof typeof POSES

const TAIL = new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.12, 0.02, -0.18), new THREE.Vector3(0.3, 0.12, -0.2), new THREE.Vector3(0.38, 0.34, -0.08)]),
  16,
  0.045,
  8,
)

const SPEED = 2.2
// Cats are drawn a bit larger than life so they read at room scale.
const SCALE = 1.25
const SLEEPY: Activity[] = ['nap', 'sleep']

export class Cat3D {
  readonly group = new THREE.Group()
  private body = new THREE.Group()
  private head = new THREE.Group()
  private tail = new THREE.Group()
  private paws: THREE.Mesh[] = []
  private eyesOpen = new THREE.Group()
  private eyesShut = new THREE.Group()
  private ears: THREE.Mesh[] = []
  private brows = new THREE.Group()
  private steam = new THREE.Sprite(glyphMaterial('💢', '#ef4444'))
  private ring: THREE.Mesh
  private ringMat: THREE.MeshBasicMaterial
  private bubble = new THREE.Sprite()
  private zzz: THREE.Sprite[] = []
  private phase = Math.random() * 10
  private cur: Pose = structuredClone(POSES.sit) as Pose
  private from = new THREE.Vector3()
  private target = new THREE.Vector3()
  private hop = 1
  private facing = 0
  private size = 1
  private appear = 0
  activity: Activity = 'queue'
  need: Need | null = null
  active = false
  stale = false
  selected = false
  leaving = false

  constructor(
    readonly key: string,
    coat: Coat,
  ) {
    const fur = furMat(coat.body)
    const belly = furMat(coat.belly)
    const pink = furMat('#f2a7b5')
    // Dark coats get yellow-green eyes, which would otherwise vanish into the fur.
    const dark = new THREE.Color(coat.body).getHSL({ h: 0, s: 0, l: 0 }).l < 0.25 ? furMat('#d9f27a') : furMat('#1d1a22')

    const b = this.body
    b.add(part(GEO.sphere, fur, [0.3, 0.34, 0.32], [0, 0.32, 0]))
    b.add(part(GEO.sphere, belly, [0.19, 0.22, 0.12], [0, 0.32, 0.22]))
    b.add(part(GEO.sphere, fur, 0.17, [-0.17, 0.16, -0.02]))
    b.add(part(GEO.sphere, fur, 0.17, [0.17, 0.16, -0.02]))
    for (const x of [-0.1, 0.1]) {
      const paw = part(GEO.sphere, belly, [0.07, 0.05, 0.09], [x, 0.05, 0.27])
      this.paws.push(paw)
      b.add(paw)
    }
    if (coat.patches) b.add(part(GEO.sphere, furMat(coat.patches), [0.16, 0.18, 0.2], [0.17, 0.4, -0.06]))
    if (coat.stripes) {
      const stripe = furMat(coat.stripes)
      for (const y of [0.4, 0.5, 0.58]) b.add(part(GEO.sphere, stripe, [0.305 * (1 - (y - 0.4)), 0.025, 0.325 * (1 - (y - 0.4))], [0, y, -0.01]))
    }
    this.tail.position.set(0, 0.1, -0.26)
    const tail = new THREE.Mesh(TAIL, fur)
    tail.castShadow = true
    this.tail.add(tail)
    b.add(this.tail)

    const h = this.head
    h.add(part(GEO.sphere, fur, [0.26, 0.23, 0.24]))
    h.add(part(GEO.sphere, belly, [0.12, 0.08, 0.08], [0, -0.07, 0.19]))
    h.add(part(GEO.sphere, pink, 0.026, [0, -0.025, 0.265]))
    for (const s of [-1, 1]) {
      const ear = part(GEO.cone, fur, [0.09, 0.17, 0.07], [s * 0.14, 0.2, 0], [0, Math.PI / 4, s * -0.3])
      const inner = part(GEO.cone, pink, [0.05, 0.1, 0.03], [s * 0.135, 0.19, 0.04], [0, Math.PI / 4, s * -0.3])
      this.ears.push(ear, inner)
      h.add(ear, inner)
      // Brows slanting down toward the nose, shown only when mad.
      this.brows.add(part(GEO.box, dark, [0.08, 0.016, 0.01], [s * 0.09, 0.085, 0.218], [0, 0, s * 0.45]))
      this.eyesOpen.add(part(GEO.sphere, dark, [0.034, 0.042, 0.02], [s * 0.09, 0.03, 0.215]))
      this.eyesShut.add(part(GEO.box, dark, [0.07, 0.012, 0.01], [s * 0.09, 0.025, 0.222]))
    }
    if (coat.patches) h.add(part(GEO.sphere, furMat(coat.patches), [0.14, 0.12, 0.12], [0.13, 0.1, 0.03]))
    if (coat.stripes) {
      const stripe = furMat(coat.stripes)
      for (const x of [-0.06, 0, 0.06]) h.add(part(GEO.box, stripe, [0.022, 0.09, 0.02], [x, 0.14, 0.18], [-0.6, 0, x * 3]))
    }
    h.add(this.eyesOpen, this.eyesShut, this.brows)

    this.ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false })
    this.ring = new THREE.Mesh(GEO.ring, this.ringMat)
    this.ring.rotation.x = -Math.PI / 2
    this.ring.position.y = 0.02
    this.ring.renderOrder = 2

    this.bubble.scale.set(0.8, 0.8, 1)
    // Anchor at the tip of the bubble's trailing dots (lower left of its texture), so they lead down to this cat's head.
    this.bubble.center.set(0.16, 0.06)
    this.bubble.renderOrder = 10
    for (let i = 0; i < 3; i++) {
      const z = new THREE.Sprite(glyphMaterial('z', '#e8e4ff').clone())
      z.material.depthWrite = false
      this.zzz.push(z)
    }

    this.steam.renderOrder = 10
    this.group.add(this.body, this.head, this.ring, this.bubble, this.steam, ...this.zzz)
    this.group.userData.pick = key
    this.group.scale.setScalar(0)
  }

  // Walk (or hop up) to a new spot. A new cat pops in where it belongs, or just is there when the page loads.
  place(pos: THREE.Vector3, rotY: number, size: number, first: boolean, instant = false): void {
    this.size = size
    this.facing = rotY
    if (instant) {
      this.appear = 1
      this.group.scale.setScalar(size * SCALE)
    }
    if (first) {
      this.group.position.copy(pos)
      this.group.rotation.y = rotY
      this.target.copy(pos)
      this.hop = 1
      return
    }
    if (pos.distanceTo(this.target) < 0.01) return
    this.from.copy(this.group.position)
    this.target.copy(pos)
    this.hop = 0
  }

  // A need shows its thought bubble and an amber ring (a quiet one, a teammate's need, only the ring); an active session alone shows an emerald ring; a stale claim makes the cat mad, with a red ring.
  setStatus(need: Need | null, active: boolean, quiet = false, stale = false): void {
    this.need = need
    this.active = active
    this.stale = stale
    this.bubble.visible = need !== null && !quiet
    if (need) this.bubble.material = needMaterial(need)
  }

  // Returns false once a leaving cat has shrunk away.
  update(t: number, dt: number): boolean {
    const g = this.group
    this.appear = THREE.MathUtils.clamp(this.appear + (this.leaving ? -dt : dt) * 2.5, 0, 1)
    if (this.leaving && this.appear === 0) return false
    const pop = this.appear < 1 ? Math.sin(this.appear * Math.PI * 0.5) * (1 + 0.15 * Math.sin(this.appear * Math.PI)) : 1
    g.scale.setScalar(this.size * SCALE * pop)

    const walking = this.hop < 1
    if (walking) {
      const dist = Math.max(this.from.distanceTo(this.target), 0.01)
      this.hop = Math.min(1, this.hop + (dt * SPEED) / dist)
      const p = this.hop
      g.position.lerpVectors(this.from, this.target, p)
      const climb = Math.abs(this.target.y - this.from.y)
      g.position.y += Math.sin(Math.PI * p) * (0.15 + climb * 0.4) + Math.abs(Math.sin(p * dist * 5)) * 0.06
      const dx = this.target.x - this.from.x
      const dz = this.target.z - this.from.z
      if (Math.hypot(dx, dz) > 0.05) turn(g, Math.atan2(dx, dz), dt * 10)
    } else {
      turn(g, this.facing, dt * 4)
    }

    const sleepy = !walking && SLEEPY.includes(this.activity)
    const pose = walking ? 'sit' : poseFor(this.activity, t + this.phase)
    blend(this.cur, POSES[pose], 1 - Math.exp(-dt * 6))
    const c = this.cur
    const breath = 1 + 0.025 * Math.sin((t + this.phase) * (sleepy ? 1.3 : 2))
    this.body.scale.set(c.s[0], c.s[1] * breath, c.s[2])
    this.body.rotation.x = c.tilt
    this.head.position.set(...c.head)

    let nod = c.nod
    let look = 0
    let tailSway = 0.25 * Math.sin((t + this.phase) * 1.6)
    this.tail.rotation.x = 0
    const tt = t + this.phase
    // Grooming switches paws every few seconds; the head turns toward the raised one.
    const groomSide = Math.floor(tt / 3.5) % 2 ? 1 : -1
    switch (walking ? 'walk' : this.activity) {
      case 'read':
        nod += 0.45
        look = 0.25 * Math.sin(tt * 0.6)
        break
      case 'type':
        nod += 0.2 + 0.04 * Math.sin(tt * 8)
        break
      case 'wait':
        tailSway = 0.5 * Math.sin(tt * 3)
        look = Math.sin(tt * 0.35) > 0.6 ? 0.7 : 0
        break
      case 'queue':
        look = 0.3 * Math.sin(tt * 0.5)
        break
      case 'perch':
        look = 0.4 * Math.sin(tt * 0.3)
        this.tail.rotation.x = 0.9
        break
      case 'groom':
        nod += 0.3 + 0.08 * Math.sin(tt * 6)
        look = groomSide * 0.35
        break
      case 'nap':
      case 'sleep':
        tailSway = 0.08 * Math.sin(tt * 0.8)
        break
    }
    // Mad: tail lashing, ears flattened sideways, brows down, and a 💢 throbbing by its head.
    if (this.stale) tailSway = 0.6 * Math.sin(tt * 7)
    for (const ear of this.ears) {
      const side = Math.sign(ear.position.x)
      ear.rotation.z = THREE.MathUtils.lerp(ear.rotation.z, side * (this.stale ? -1.2 : -0.3), 1 - Math.exp(-dt * 8))
    }
    this.brows.visible = this.stale
    this.head.rotation.x = THREE.MathUtils.lerp(this.head.rotation.x, nod, 1 - Math.exp(-dt * 6))
    this.head.rotation.y = THREE.MathUtils.lerp(this.head.rotation.y, look, 1 - Math.exp(-dt * 3))
    this.tail.rotation.y = tailSway

    const [l, r] = this.paws
    l.position.set(-0.1, 0.05, 0.27)
    r.position.set(0.1, 0.05, 0.27)
    if (!walking && this.activity === 'type') {
      l.position.y += 0.05 * Math.max(0, Math.sin(tt * 14))
      r.position.y += 0.05 * Math.max(0, Math.sin(tt * 14 + Math.PI))
    } else if (!walking && this.activity === 'scratch') {
      l.position.y += 0.12 + 0.1 * Math.sin(tt * 7)
      r.position.y += 0.12 + 0.1 * Math.sin(tt * 7 + Math.PI)
    } else if (!walking && this.activity === 'groom') {
      const paw = groomSide > 0 ? r : l
      paw.position.set(groomSide * 0.07, 0.48 + 0.04 * Math.sin(tt * 6), 0.3)
    }

    const blink = (tt * 1.7) % 4.3 < 0.12
    this.eyesOpen.visible = !(sleepy || blink)
    this.eyesShut.visible = !this.eyesOpen.visible

    const top = pose === 'loaf' ? 0.72 : pose === 'rear' ? 1.3 : 1.02
    this.bubble.position.set(0, top + 0.06 * Math.sin(t * 3 + this.phase), 0)
    this.steam.visible = this.stale
    this.steam.position.set(0.24, top - 0.12, 0.12)
    this.steam.scale.setScalar(0.26 + 0.06 * Math.abs(Math.sin(t * 5 + this.phase)))
    this.ring.visible = this.need !== null || this.active || this.stale || this.selected
    this.ringMat.opacity = this.selected ? 0.9 : 0.35 + 0.25 * Math.sin(t * 4)
    this.ringMat.color.set(this.selected ? '#ffffff' : this.stale ? LIGHT.stale : this.need ? LIGHT.waiting : LIGHT.active)

    this.zzz.forEach((z, i) => {
      z.visible = sleepy
      if (!sleepy) return
      const p = (t * 0.35 + i / 3 + this.phase) % 1
      z.position.set(0.15 + p * 0.25, 0.7 + p * 0.7, 0.15)
      z.scale.setScalar(0.12 + p * 0.14)
      z.material.opacity = Math.sin(p * Math.PI)
    })
    return true
  }

  dispose(): void {
    this.ringMat.dispose()
    for (const z of this.zzz) z.material.dispose()
  }
}

function poseFor(activity: Activity, t: number): PoseName {
  switch (activity) {
    case 'nap':
    case 'sleep':
    case 'perch':
      return 'loaf'
    case 'stretch':
      return t % 7 < 3 ? 'bow' : 'sit'
    case 'scratch':
      return 'rear'
    default:
      return 'sit'
  }
}

function blend(cur: Pose, to: Pose, k: number): void {
  for (let i = 0; i < 3; i++) {
    cur.s[i] += (to.s[i] - cur.s[i]) * k
    cur.head[i] += (to.head[i] - cur.head[i]) * k
  }
  cur.tilt += (to.tilt - cur.tilt) * k
  cur.nod += (to.nod - cur.nod) * k
}

function turn(obj: THREE.Object3D, to: number, k: number): void {
  const d = Math.atan2(Math.sin(to - obj.rotation.y), Math.cos(to - obj.rotation.y))
  obj.rotation.y += d * Math.min(1, k)
}

// The plain grey cat for a lock taken from someone's terminal.
export const PLAIN: Coat = { id: 'plain', body: '#a8a29e', belly: '#d6d3d1' }
