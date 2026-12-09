// Zoom and pan for the cat room: the mouse wheel (or trackpad pinch) and a drag on desktop, two-finger pinch and drag on touch.
import type { LofiRoom } from './scene'

// Movement below this many pixels is still a click or tap.
const DRAG = 5

export interface Gestures {
  // True when the pointer that just went up moved far enough to be a drag, so its click should not pick.
  dragged: () => boolean
  dispose: () => void
}

export function attachGestures(el: HTMLElement, scene: LofiRoom, onZoom: (zoom: number) => void): Gestures {
  const points = new Map<number, { x: number; y: number }>()
  let travel = 0
  let wasDrag = false

  const wheel = (e: WheelEvent) => {
    e.preventDefault()
    // A trackpad pinch arrives as a wheel event with ctrlKey and small deltas.
    scene.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY)
    onZoom(scene.zoom)
  }

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    el.setPointerCapture(e.pointerId)
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (points.size === 1) travel = 0
  }

  const move = (e: PointerEvent) => {
    const last = points.get(e.pointerId)
    if (!last) return
    const [a, b] = [...points.values()]
    if (points.size === 2) {
      const before = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }
      last.x = e.clientX
      last.y = e.clientY
      const after = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }
      if (before.d > 0) scene.zoomBy(after.d / before.d, after.mx, after.my)
      scene.panBy(after.mx - before.mx, after.my - before.my)
      travel = Infinity
      onZoom(scene.zoom)
      return
    }
    const dx = e.clientX - last.x
    const dy = e.clientY - last.y
    last.x = e.clientX
    last.y = e.clientY
    travel += Math.hypot(dx, dy)
    if (travel > DRAG) scene.panBy(dx, dy)
  }

  const up = (e: PointerEvent) => {
    if (!points.delete(e.pointerId)) return
    wasDrag = travel > DRAG
    // A finger left over from a pinch should not start a pan with a jump.
    if (points.size === 1) travel = Infinity
  }

  el.addEventListener('wheel', wheel, { passive: false })
  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
  return {
    dragged: () => wasDrag,
    dispose: () => {
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    },
  }
}
