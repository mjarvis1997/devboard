// Shared three.js building blocks for the 3D room: unit geometries scaled per part, cached toon materials, canvas textures.
import * as THREE from 'three'
import type { Need } from '../../../src/pets'

export type V3 = [number, number, number]

export const GEO = {
  sphere: new THREE.SphereGeometry(1, 20, 14),
  ico: new THREE.IcosahedronGeometry(1, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 24),
  pot: new THREE.CylinderGeometry(1, 0.72, 1, 20),
  cone: new THREE.ConeGeometry(1, 1, 4),
  shade: new THREE.ConeGeometry(1, 1, 24, 1, true),
  torus: new THREE.TorusGeometry(1, 0.22, 10, 32),
  plane: new THREE.PlaneGeometry(1, 1),
  disc: new THREE.CircleGeometry(1, 40),
  ring: new THREE.RingGeometry(0.42, 0.54, 40),
}

// Four flat tones give the cel-shaded look.
const gradient = new THREE.DataTexture(new Uint8Array([90, 160, 215, 255]), 4, 1, THREE.RedFormat)
gradient.minFilter = THREE.NearestFilter
gradient.magFilter = THREE.NearestFilter
gradient.needsUpdate = true

const materials = new Map<string, THREE.Material>()
const owned = new Set<{ dispose(): void }>()

export function toon(color: THREE.ColorRepresentation, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
  const key = `toon:${String(color)}:${side}`
  let m = materials.get(key) as THREE.MeshToonMaterial | undefined
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: gradient, side })
    materials.set(key, m)
  }
  return m
}

// Cat fur: a soft purple glow keeps dark coats readable against the dark floor.
export function fur(color: THREE.ColorRepresentation): THREE.MeshToonMaterial {
  const key = `fur:${String(color)}`
  let m = materials.get(key) as THREE.MeshToonMaterial | undefined
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: gradient, emissive: '#3d3460', emissiveIntensity: 0.55 })
    materials.set(key, m)
  }
  return m
}

// Unlit, for things that give off light: screens, bulbs, the sky.
export function glow(color: THREE.ColorRepresentation, opacity = 1): THREE.MeshBasicMaterial {
  const key = `glow:${String(color)}:${opacity}`
  let m = materials.get(key) as THREE.MeshBasicMaterial | undefined
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 })
    materials.set(key, m)
  }
  return m
}

export function own<T extends { dispose(): void }>(thing: T): T {
  owned.add(thing)
  return thing
}

export function toonMap(map: THREE.Texture, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
  return own(new THREE.MeshToonMaterial({ map, gradientMap: gradient, side }))
}

export function part(geo: THREE.BufferGeometry, material: THREE.Material, scale: V3 | number, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): THREE.Mesh {
  const m = new THREE.Mesh(geo, material)
  if (typeof scale === 'number') m.scale.setScalar(scale)
  else m.scale.set(...scale)
  m.position.set(...pos)
  m.rotation.set(...rot)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!, w, h)
  const t = own(new THREE.CanvasTexture(canvas))
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// Same seed, same room: furniture details stay put across reloads.
export function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0
    return (s >>> 8) / 0x1000000
  }
}

const NEED_GLYPH: Record<Need, string> = { food: '🐟', water: '💧', hungry: '🍗', play: '🧶', pets: '💗' }
// The board's status lights: amber when a session waits on you, emerald while one is running.
export const LIGHT = { waiting: '#fbbf24', active: '#34d399', stale: '#f87171' }

const sprites = new Map<string, THREE.SpriteMaterial>()

function spriteMaterial(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.SpriteMaterial {
  let m = sprites.get(key)
  if (!m) {
    m = new THREE.SpriteMaterial({ map: canvasTexture(w, h, draw), transparent: true, depthWrite: false })
    sprites.set(key, m)
  }
  return m
}

// A thought bubble with the need's glyph; drawn over everything so a cat behind furniture still calls you.
export function needMaterial(need: Need): THREE.SpriteMaterial {
  const m = spriteMaterial(`need:${need}`, 512, 512, (ctx) => {
    // Drawn on a 128 grid at four times the resolution, so the emoji stays crisp when zoomed in.
    ctx.scale(4, 4)
    // A scalloped cloud (small puffs around an oval body), then three shrinking dots trailing down toward the cat.
    const puffs: [number, number, number][] = []
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2
      puffs.push([64 + 40 * Math.cos(a), 50 + 26 * Math.sin(a), i % 2 ? 13 : 16])
    }
    const cloud = (grow: number) => {
      ctx.beginPath()
      ctx.ellipse(64, 50, 44 + grow, 31 + grow, 0, 0, Math.PI * 2)
      for (const [x, y, r] of puffs) {
        ctx.moveTo(x + r + grow, y)
        ctx.arc(x, y, r + grow, 0, Math.PI * 2)
      }
      for (const [x, y, r] of [
        [36, 99, 6],
        [26, 112, 3.8],
        [19, 121, 2.2],
      ]) {
        ctx.moveTo(x + r + grow, y)
        ctx.arc(x, y, r + grow, 0, Math.PI * 2)
      }
      ctx.fill('nonzero')
    }
    // A thin amber rim with a soft glow, hollowed out so the see-through body doesn't show amber beneath it.
    ctx.save()
    ctx.shadowColor = LIGHT.waiting
    ctx.shadowBlur = 6
    ctx.fillStyle = LIGHT.waiting
    cloud(2.5)
    ctx.restore()
    ctx.globalCompositeOperation = 'destination-out'
    cloud(0)
    ctx.globalCompositeOperation = 'source-over'
    const body = ctx.createRadialGradient(52, 36, 6, 64, 52, 62)
    body.addColorStop(0, 'rgba(255, 255, 255, 0.7)')
    body.addColorStop(1, 'rgba(255, 241, 214, 0.4)')
    ctx.fillStyle = body
    cloud(0)
    ctx.font = '58px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(NEED_GLYPH[need], 64, 52)
  })
  m.depthTest = false
  return m
}

export function glyphMaterial(glyph: string, color: string): THREE.SpriteMaterial {
  return spriteMaterial(`glyph:${glyph}:${color}`, 64, 64, (ctx) => {
    ctx.fillStyle = color
    ctx.font = 'bold 44px ui-rounded, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(glyph, 32, 34)
  })
}

// A soft round dot for dust motes, steam, and bulb halos.
export function dotMaterial(color: string, opacity: number): THREE.SpriteMaterial {
  const m = spriteMaterial(`dot:${color}`, 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
  const clone = own(m.clone())
  clone.opacity = opacity
  clone.blending = THREE.AdditiveBlending
  return clone
}

export function disposeKit(): void {
  for (const m of materials.values()) m.dispose()
  for (const m of sprites.values()) m.dispose()
  for (const o of owned) o.dispose()
  materials.clear()
  sprites.clear()
  owned.clear()
}
