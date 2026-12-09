// Canvas-drawn textures for the 3D room, so the page ships no image assets.
import * as THREE from 'three'
import { canvasTexture, rng } from './kit'

export function floorTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 1024, (ctx, w, h) => {
    const r = rng(7)
    const row = 64
    for (let y = 0; y < h; y += row) {
      let x = -Math.floor(r() * 300)
      while (x < w) {
        const len = 260 + r() * 260
        const l = 40 + r() * 8
        ctx.fillStyle = `hsl(22 42% ${l}%)`
        ctx.fillRect(x, y, len, row)
        ctx.strokeStyle = 'rgba(60,30,15,0.18)'
        ctx.lineWidth = 1.5
        for (let g = 0; g < 4; g++) {
          const gy = y + 8 + r() * (row - 16)
          ctx.beginPath()
          ctx.moveTo(x + 6, gy)
          ctx.bezierCurveTo(x + len * 0.3, gy + r() * 6 - 3, x + len * 0.7, gy + r() * 6 - 3, x + len - 6, gy)
          ctx.stroke()
        }
        ctx.fillStyle = 'rgba(40,20,10,0.45)'
        ctx.fillRect(x, y, 3, row)
        x += len
      }
      ctx.fillStyle = 'rgba(40,20,10,0.5)'
      ctx.fillRect(0, y, w, 3)
    }
  })
}

export function rugTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (ctx, w) => {
    const c = w / 2
    const rings = ['#e3a76f', '#f3e3c3', '#c9706b', '#f3e3c3', '#6f9a9b', '#f3e3c3', '#e3a76f', '#c9706b']
    rings.forEach((color, i) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(c, c, c - i * 30, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
      ctx.beginPath()
      ctx.arc(c + Math.cos(a) * (c - 45), c + Math.sin(a) * (c - 45), 5, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

export function mapTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 360, (ctx, w, h) => {
    const r = rng(42)
    ctx.fillStyle = '#ecd9b2'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(150,110,60,${0.04 + r() * 0.05})`
      ctx.beginPath()
      ctx.arc(r() * w, r() * h, 10 + r() * 40, 0, Math.PI * 2)
      ctx.fill()
    }
    // Two islands.
    for (const [cx, cy, s] of [
      [150, 150, 90],
      [370, 230, 70],
    ]) {
      ctx.fillStyle = '#a9c79a'
      ctx.strokeStyle = '#6d5a3a'
      ctx.lineWidth = 3
      ctx.beginPath()
      for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 10) {
        const rr = s * (0.7 + r() * 0.35)
        const x = cx + Math.cos(a) * rr
        const y = cy + Math.sin(a) * rr * 0.7
        if (a === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    ctx.setLineDash([10, 10])
    ctx.strokeStyle = '#c0392b'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(110, 130)
    ctx.bezierCurveTo(220, 60, 300, 300, 380, 220)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(368, 208)
    ctx.lineTo(392, 232)
    ctx.moveTo(392, 208)
    ctx.lineTo(368, 232)
    ctx.stroke()
    ctx.strokeStyle = '#6d5a3a'
    ctx.lineWidth = 6
    ctx.strokeRect(8, 8, w - 16, h - 16)
  })
}

export function codeTexture(): THREE.CanvasTexture {
  const t = canvasTexture(256, 256, (ctx, w, h) => {
    const r = rng(3)
    ctx.fillStyle = '#1d1a2e'
    ctx.fillRect(0, 0, w, h)
    const colors = ['#ff9eb5', '#9fd6ff', '#ffe08a', '#b6f0a8', '#d3b6ff', '#e8e4ff']
    let indent = 0
    for (let y = 8; y < h; y += 14) {
      indent = Math.max(0, Math.min(4, indent + Math.floor(r() * 3) - 1))
      let x = 10 + indent * 14
      const words = 1 + Math.floor(r() * 4)
      for (let i = 0; i < words && x < w - 20; i++) {
        const len = 12 + r() * 40
        ctx.fillStyle = colors[Math.floor(r() * colors.length)]
        ctx.fillRect(x, y, len, 6)
        x += len + 6
      }
    }
  })
  t.wrapT = THREE.RepeatWrapping
  return t
}

export function posterTexture(): THREE.CanvasTexture {
  return canvasTexture(300, 400, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#5b4b8a')
    g.addColorStop(0.55, '#f08a7e')
    g.addColorStop(1, '#ffd29a')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#ffe6a8'
    ctx.beginPath()
    ctx.arc(w / 2, h * 0.58, 70, Math.PI, 0)
    ctx.fill()
    ctx.fillStyle = '#4a3a6b'
    for (let i = 0; i < 6; i++) ctx.fillRect(0, h * 0.6 + i * 16, w, 6 + i)
    // A sitting cat on the shore, watching the sun go down.
    ctx.fillStyle = '#2a2140'
    ctx.beginPath()
    ctx.ellipse(w * 0.3, h * 0.56, 16, 20, 0, 0, Math.PI * 2)
    ctx.arc(w * 0.3, h * 0.5, 12, 0, Math.PI * 2)
    ctx.moveTo(w * 0.3 - 11, h * 0.49)
    ctx.lineTo(w * 0.3 - 8, h * 0.46)
    ctx.lineTo(w * 0.3 - 3, h * 0.48)
    ctx.moveTo(w * 0.3 + 11, h * 0.49)
    ctx.lineTo(w * 0.3 + 8, h * 0.46)
    ctx.lineTo(w * 0.3 + 3, h * 0.48)
    ctx.fill()
    ctx.strokeStyle = '#2a2140'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(w * 0.3 + 14, h * 0.6)
    ctx.quadraticCurveTo(w * 0.3 + 34, h * 0.6, w * 0.3 + 28, h * 0.54)
    ctx.stroke()
  })
}

export function ropeTexture(): THREE.CanvasTexture {
  const t = canvasTexture(64, 64, (ctx, w, h) => {
    for (let y = 0; y < h; y += 8) {
      ctx.fillStyle = y % 16 ? '#cfae7c' : '#bf9a64'
      ctx.fillRect(0, y, w, 8)
      ctx.fillStyle = 'rgba(90,60,30,0.35)'
      ctx.fillRect(0, y + 6, w, 2)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(2, 6)
  return t
}

export function weaveTexture(): THREE.CanvasTexture {
  const t = canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = '#b07a45'
    ctx.fillRect(0, 0, 64, 64)
    ctx.fillStyle = '#c99358'
    for (let y = 0; y < 64; y += 16)
      for (let x = 0; x < 64; x += 16) {
        const off = (y / 16) % 2 ? 8 : 0
        ctx.fillRect(x + off, y + 2, 7, 12)
      }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(8, 2)
  return t
}

// The window's view follows the local clock: night, dawn, day, or dusk over a city skyline.
export function drawSky(ctx: CanvasRenderingContext2D, w: number, h: number, hour: number): void {
  const night = hour < 5.5 || hour >= 20
  const dawn = hour >= 5.5 && hour < 8
  const dusk = hour >= 17 && hour < 20
  const [top, bottom] = night ? ['#0c1030', '#3b2e60'] : dawn ? ['#4a437e', '#f7a59b'] : dusk ? ['#2f2a66', '#ff9f7a'] : ['#78aee0', '#d4e8f4']
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  const r = rng(11)
  if (night) {
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(255,255,240,${0.3 + r() * 0.6})`
      ctx.fillRect(r() * w, r() * h * 0.6, 1.5, 1.5)
    }
    ctx.fillStyle = '#f6f0d2'
    ctx.beginPath()
    ctx.arc(w * 0.72, h * 0.24, 24, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = top
    ctx.beginPath()
    ctx.arc(w * 0.72 + 10, h * 0.24 - 6, 21, 0, Math.PI * 2)
    ctx.fill()
  } else {
    const sy = dawn || dusk ? h * 0.62 : h * 0.2
    const sun = ctx.createRadialGradient(w * 0.3, sy, 0, w * 0.3, sy, 70)
    sun.addColorStop(0, '#fff3c4')
    sun.addColorStop(0.35, '#ffd28a')
    sun.addColorStop(1, 'rgba(255,210,138,0)')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, w, h)
  }
  const lit = night ? 0.4 : dawn || dusk ? 0.22 : 0
  const layers: [string, number, number][] = night
    ? [
        ['#2a2350', 0.45, 0.62],
        ['#1a1636', 0.3, 0.8],
      ]
    : [
        ['rgba(60,50,110,0.55)', 0.45, 0.62],
        ['rgba(40,32,80,0.8)', 0.3, 0.8],
      ]
  for (const [color, minH, maxH] of layers) {
    let x = -10
    while (x < w) {
      const bw = 24 + r() * 40
      const bh = h * (1 - (minH + r() * (maxH - minH))) * 0.9
      ctx.fillStyle = color
      ctx.fillRect(x, h - bh, bw, bh)
      for (let wy = h - bh + 8; wy < h - 6; wy += 10)
        for (let wx = x + 5; wx < x + bw - 5; wx += 8)
          if (r() < lit) {
            ctx.fillStyle = r() < 0.8 ? '#ffd98a' : '#ffb3c7'
            ctx.fillRect(wx, wy, 3, 4)
            ctx.fillStyle = color
          }
      x += bw + 2
    }
  }
}
