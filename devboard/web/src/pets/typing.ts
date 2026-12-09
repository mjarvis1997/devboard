// Synthesised keyboard typing (no audio assets) while a cat's session is busy, in bursts like words with pauses between.
import { audio } from './meow'

const between = (a: number, b: number) => a + Math.random() * (b - a)

// Soft enough to sit under the radio.
const LEVEL = 0.22

export class Typing {
  private timer: number | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null

  // Starts or stops the clatter; a no-op until audio has been unlocked by a gesture.
  set(on: boolean): void {
    if (on && this.timer === null) this.word()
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

  // A burst of keys, then a pause; each key lands a little unevenly.
  private word(): void {
    const keys = Math.round(between(3, 9))
    let at = 0
    for (let i = 0; i < keys; i++) {
      at += between(0.06, 0.16)
      this.key(at, i === keys - 1 && Math.random() < 0.6)
    }
    this.timer = window.setTimeout(() => this.word(), (at + between(0.15, Math.random() < 0.15 ? 1.6 : 0.5)) * 1000)
  }

  private key(delay: number, space: boolean): void {
    const c = audio()
    if (c.state !== 'running') return
    if (!this.out) {
      this.out = c.createGain()
      this.out.gain.value = LEVEL
      this.out.connect(c.destination)
      this.noise = c.createBuffer(1, Math.round(c.sampleRate * 0.05), c.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const t = c.currentTime + delay
    // The click: a short band of noise; the spacebar is lower and a touch longer.
    const src = c.createBufferSource()
    src.buffer = this.noise
    src.playbackRate.value = between(0.85, 1.15)
    const band = c.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = space ? between(900, 1200) : between(2200, 3800)
    band.Q.value = 1.4
    const g = c.createGain()
    const len = space ? 0.05 : 0.03
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(between(0.6, 1), t + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    src.connect(band).connect(g).connect(this.out)
    src.start(t)
    src.stop(t + len + 0.01)
    // The key bottoming out: a quick low thump.
    const thump = c.createOscillator()
    thump.frequency.setValueAtTime(space ? 140 : 210, t)
    thump.frequency.exponentialRampToValueAtTime(70, t + 0.03)
    const tg = c.createGain()
    tg.gain.setValueAtTime(0.0001, t)
    tg.gain.exponentialRampToValueAtTime(space ? 0.5 : 0.3, t + 0.003)
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.04)
    thump.connect(tg).connect(this.out)
    thump.start(t)
    thump.stop(t + 0.05)
  }
}
