// A synthesised low hum (no audio assets) while a cat perches on the cat tree, so the room sounds like the machine is on.
import { audio } from './meow'

const between = (a: number, b: number) => a + Math.random() * (b - a)

// Soft enough to sit under the radio.
const LEVEL = 0.16
// How far each swell overlaps the next, so the hum never drops out.
const FADE = 0.8

export class Hum {
  private timer: number | null = null
  private out: GainNode | null = null

  // Starts or stops the hum; a no-op until audio has been unlocked by a gesture.
  set(on: boolean): void {
    if (on && this.timer === null) this.swell()
    if (!on && this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  close(): void {
    this.set(false)
    this.out?.disconnect()
    this.out = null
  }

  // A swell of a few seconds; the next one starts before this fades out.
  private swell(): void {
    const len = between(3, 4.5)
    this.tone(len)
    this.timer = window.setTimeout(() => this.swell(), (len - FADE) * 1000)
  }

  // A low tone and its octave, with a slow wobble in pitch and level.
  private tone(len: number): void {
    const c = audio()
    if (c.state !== 'running') return
    if (!this.out) {
      this.out = c.createGain()
      this.out.gain.value = LEVEL
      this.out.connect(c.destination)
    }
    const t = c.currentTime
    const base = between(70, 78)
    const peak = between(0.8, 1)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + FADE)
    g.gain.setValueAtTime(peak, t + len - FADE)
    g.gain.linearRampToValueAtTime(0.0001, t + len)
    // Detune in cents.
    const wobble = c.createOscillator()
    wobble.frequency.value = between(0.2, 0.5)
    const wobbleDepth = c.createGain()
    wobbleDepth.gain.value = 8
    wobble.connect(wobbleDepth)
    const low = c.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 300
    low.connect(g).connect(this.out)
    for (const [mult, level, type] of [
      [1, 1, 'sine'],
      [2, 0.25, 'triangle'],
    ] as const) {
      const o = c.createOscillator()
      o.type = type
      o.frequency.value = base * mult
      wobbleDepth.connect(o.detune)
      const og = c.createGain()
      og.gain.value = level
      o.connect(og).connect(low)
      o.start(t)
      o.stop(t + len + 0.05)
    }
    wobble.start(t)
    wobble.stop(t + len + 0.05)
  }
}
