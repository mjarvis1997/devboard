// Synthesised claws on sisal (no audio assets) while the scratching post's holder is busy, in bursts of a few strokes.
import { audio } from './meow'

const between = (a: number, b: number) => a + Math.random() * (b - a)

// Soft enough to sit under the radio.
const LEVEL = 0.2

export class Scratch {
  private timer: number | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null

  // Starts or stops the scratching; a no-op until audio has been unlocked by a gesture.
  set(on: boolean): void {
    if (on && this.timer === null) this.burst()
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

  // A few rhythmic strokes, then a pause of a second or more.
  private burst(): void {
    const strokes = Math.round(between(2, 5))
    const beat = between(0.28, 0.4)
    let at = 0
    for (let i = 0; i < strokes; i++) {
      this.stroke(at, between(0.15, 0.3))
      at += beat + between(-0.03, 0.03)
    }
    this.timer = window.setTimeout(() => this.burst(), (at + between(1, 2.6)) * 1000)
  }

  // Coarse noise around 1.5 to 2.5 kHz, made grainy by a fast tremolo as the claws catch the fibres.
  private stroke(delay: number, len: number): void {
    const c = audio()
    if (c.state !== 'running') return
    if (!this.out) {
      this.out = c.createGain()
      this.out.gain.value = LEVEL
      this.out.connect(c.destination)
      this.noise = c.createBuffer(1, Math.round(c.sampleRate * 1), c.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const t = c.currentTime + delay
    const src = c.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    src.playbackRate.value = between(0.8, 1.1)
    const band = c.createBiquadFilter()
    band.type = 'bandpass'
    const from = between(1500, 2500)
    band.frequency.setValueAtTime(from, t)
    band.frequency.linearRampToValueAtTime(from * 0.8, t + len)
    band.Q.value = 1.2
    const grain = c.createGain()
    grain.gain.value = 0.5
    const rate = c.createOscillator()
    rate.type = 'square'
    rate.frequency.value = between(30, 60)
    const depth = c.createGain()
    depth.gain.value = 0.45
    rate.connect(depth).connect(grain.gain)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(between(0.6, 1), t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    src.connect(band).connect(grain).connect(g).connect(this.out)
    src.start(t, Math.random() * 0.5)
    src.stop(t + len + 0.02)
    rate.start(t)
    rate.stop(t + len + 0.02)
  }
}
