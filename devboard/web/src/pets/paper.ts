// Synthesised paper rustles and pencil strokes (no audio assets) while a cat plans at the map, with pauses like someone thinking.
import { audio } from './meow'

const between = (a: number, b: number) => a + Math.random() * (b - a)

// Soft enough to sit under the radio.
const LEVEL = 0.2

export class Paper {
  private timer: number | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null

  // Starts or stops the sketching; a no-op until audio has been unlocked by a gesture.
  set(on: boolean): void {
    if (on && this.timer === null) this.thought()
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

  // Now and then a rustle of the sheet, then a run of pencil strokes, then a pause.
  private thought(): void {
    let at = 0
    if (Math.random() < 0.35) {
      at = between(0.25, 0.6)
      this.rustle(0, at)
      at += between(0.1, 0.3)
    }
    const strokes = Math.round(between(2, 7))
    for (let i = 0; i < strokes; i++) {
      const len = between(0.08, 0.25)
      this.stroke(at, len)
      at += len + between(0.04, 0.18)
    }
    this.timer = window.setTimeout(() => this.thought(), (at + between(0.6, Math.random() < 0.25 ? 3 : 1.4)) * 1000)
  }

  private ready(): AudioContext | null {
    const c = audio()
    if (c.state !== 'running') return null
    if (!this.out) {
      this.out = c.createGain()
      this.out.gain.value = LEVEL
      this.out.connect(c.destination)
      this.noise = c.createBuffer(1, Math.round(c.sampleRate * 1), c.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    return c
  }

  // Broad noise around 1 to 3 kHz under a few quick, uneven crinkles.
  private rustle(delay: number, len: number): void {
    const c = this.ready()
    if (!c) return
    const t = c.currentTime + delay
    const src = c.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const band = c.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = between(1200, 2600)
    band.Q.value = 0.6
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    let at = t
    while (at < t + len - 0.04) {
      at += between(0.02, 0.08)
      g.gain.exponentialRampToValueAtTime(between(0.15, 0.6), at)
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    src.connect(band).connect(g).connect(this.out!)
    src.start(t, Math.random() * 0.5)
    src.stop(t + len + 0.02)
  }

  // A thin, high scratch whose pitch drifts as the pencil moves.
  private stroke(delay: number, len: number): void {
    const c = this.ready()
    if (!c) return
    const t = c.currentTime + delay
    const src = c.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const band = c.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = 3
    const from = between(3200, 5500)
    band.frequency.setValueAtTime(from, t)
    band.frequency.linearRampToValueAtTime(from * between(0.85, 1.15), t + len)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(between(0.25, 0.45), t + 0.02)
    g.gain.setValueAtTime(between(0.2, 0.4), t + len - 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    src.connect(band).connect(g).connect(this.out!)
    src.start(t, Math.random() * 0.5)
    src.stop(t + len + 0.02)
  }
}
