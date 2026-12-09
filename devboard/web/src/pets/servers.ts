// Claude sessions as servers standing in the front of the room: green and steaming while running, yellow and sleepy when they need you, dark once ended.
import * as THREE from 'three'
import type { Session } from '../../../src/types'
import { GEO, LIGHT, canvasTexture, dotMaterial, own, part, toon } from './kit'

export type Power = 'running' | 'idle' | 'off'

export function power(s: Session): Power {
  if (s.state === 'starting' || s.state === 'running') return 'running'
  if (s.state === 'waiting' || s.state === 'idle') return 'idle'
  return 'off'
}

// The screen's face and name plate, redrawn when the power or the label changes.
function drawScreen(ctx: CanvasRenderingContext2D, w: number, h: number, p: Power, label: string): void {
  ctx.fillStyle = p === 'off' ? '#141220' : '#1d1a2e'
  ctx.fillRect(0, 0, w, h)
  if (p === 'off') return
  const c = p === 'running' ? LIGHT.active : LIGHT.waiting
  ctx.strokeStyle = c
  ctx.fillStyle = c
  ctx.lineWidth = 7
  ctx.lineCap = 'round'
  if (p === 'running') {
    // Happy ^ ^ eyes and a smile.
    for (const x of [40, 88]) {
      ctx.beginPath()
      ctx.moveTo(x - 12, 52)
      ctx.lineTo(x, 40)
      ctx.lineTo(x + 12, 52)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(64, 62, 14, 0.15 * Math.PI, 0.85 * Math.PI)
    ctx.stroke()
  } else {
    // Sleepy - - eyes and a small o: waiting for you.
    for (const x of [40, 88]) {
      ctx.beginPath()
      ctx.moveTo(x - 12, 48)
      ctx.lineTo(x + 12, 48)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(64, 72, 6, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.font = 'bold 22px ui-rounded, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 64, 114)
}

// How much bigger than life a server is drawn, so its colour reads across the room.
export const SERVER_SCALE = 2

const glowTexture = () =>
  canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })

export class Server3D {
  readonly group = new THREE.Group()
  private screen: THREE.CanvasTexture
  private screenMat: THREE.MeshBasicMaterial
  // Light strips on every vertical edge and round the top, lit in the status colour.
  private strips: THREE.Mesh[] = []
  private stripOn = {
    running: own(new THREE.MeshBasicMaterial({ color: LIGHT.active, toneMapped: false })),
    idle: own(new THREE.MeshBasicMaterial({ color: LIGHT.waiting, toneMapped: false })),
  }
  private stripOff = toon('#3a3548')
  private floor: THREE.MeshBasicMaterial
  private aura: THREE.Sprite
  private auraMats = { running: dotMaterial(LIGHT.active, 0.5), idle: dotMaterial(LIGHT.waiting, 0.5) }
  private steam: THREE.Sprite[] = []
  private phase = Math.random() * 10
  private state: Power | null = null
  private label = ''

  constructor(readonly name: string) {
    const g = this.group
    g.userData.session = name
    g.scale.setScalar(SERVER_SCALE)
    g.add(part(GEO.box, toon('#cfc8e3'), [0.42, 0.48, 0.42], [0, 0.24, 0]))
    g.add(part(GEO.box, toon('#b4abd0'), [0.44, 0.04, 0.44], [0, 0.49, 0]))
    // Faces +z; vents on the +x side, which the camera also sees.
    for (const y of [0.16, 0.24, 0.32]) g.add(part(GEO.box, toon('#8f86ad'), [0.01, 0.02, 0.26], [0.221, y, 0]))
    for (const x of [-0.222, 0.222])
      for (const z of [-0.222, 0.222]) this.strip([0.025, 0.5, 0.025], [x, 0.25, z])
    for (const z of [-0.222, 0.222]) this.strip([0.47, 0.025, 0.025], [0, 0.5, z])
    for (const x of [-0.222, 0.222]) this.strip([0.025, 0.025, 0.47], [x, 0.5, 0])

    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    this.screen = own(new THREE.CanvasTexture(canvas))
    this.screen.colorSpace = THREE.SRGBColorSpace
    this.screenMat = own(new THREE.MeshBasicMaterial({ map: this.screen, toneMapped: false }))
    const face = part(GEO.plane, this.screenMat, [0.34, 0.34, 1], [0, 0.27, 0.212])
    face.castShadow = false
    g.add(face)

    this.floor = own(new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    const pool = new THREE.Mesh(GEO.plane, this.floor)
    pool.rotation.x = -Math.PI / 2
    pool.position.y = 0.012
    pool.scale.setScalar(1.3)
    this.aura = new THREE.Sprite(this.auraMats.running)
    this.aura.position.y = 0.26
    this.aura.scale.setScalar(1.1)
    g.add(pool, this.aura)

    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Sprite(dotMaterial('#bbf7d0', 0.4))
      this.steam.push(puff)
      g.add(puff)
    }
  }

  private strip(scale: [number, number, number], pos: [number, number, number]): void {
    const m = part(GEO.box, this.stripOff, scale, pos)
    m.castShadow = false
    this.strips.push(m)
    this.group.add(m)
  }

  set(s: Session, label: string): void {
    const p = power(s)
    if (p === this.state && label === this.label) return
    this.state = p
    this.label = label
    const c = this.screen.image as HTMLCanvasElement
    drawScreen(c.getContext('2d')!, c.width, c.height, p, label)
    this.screen.needsUpdate = true
    for (const m of this.strips) m.material = p === 'off' ? this.stripOff : this.stripOn[p]
    if (p !== 'off') {
      this.aura.material = this.auraMats[p]
      this.floor.color.set(p === 'running' ? LIGHT.active : LIGHT.waiting)
    }
  }

  update(t: number): void {
    const on = this.state !== 'off'
    this.aura.visible = on
    this.floor.visible = on
    // Running pulses quickly, idle breathes slowly.
    const pulse = 0.5 + 0.5 * Math.sin(t * (this.state === 'running' ? 4 : 1.2) + this.phase)
    this.aura.material.opacity = 0.3 + 0.3 * pulse
    this.floor.opacity = 0.55 + 0.35 * pulse
    const steaming = this.state === 'running'
    this.steam.forEach((p, i) => {
      p.visible = steaming
      if (!steaming) return
      const f = (t * 0.45 + i / this.steam.length + this.phase) % 1
      p.position.set(0.03 * Math.sin(t * 2 + i), 0.52 + f * 0.6, 0.04 * Math.cos(t * 1.7 + i * 2))
      p.scale.setScalar(0.08 + f * 0.22)
      p.material.opacity = 0.45 * Math.sin(f * Math.PI)
    })
  }
}
