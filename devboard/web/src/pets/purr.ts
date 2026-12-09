// A synthesised purr (no audio assets) while a cat grooms at the mirror: low pulses swelling on each breath in and out.
import { audio } from './meow'

const between = (a: number, b: number) => a + Math.random() * (b - a)

// Soft enough to sit under the radio.
const LEVEL = 0.2

export class Purr {
  private timer: number | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null

  // Starts or stops the purr; a no-op until audio has been unlocked by a gesture.
  set(on: boolean): void {
    if (on && this.timer === null) this.breath()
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

  // One breath in, a short gap, one breath out (a touch louder), then the next tick.
  private breath(): void {
    const inhale = between(1, 1.5)
    const gap = between(0.15, 0.3)
    const exhale = between(1, 1.5)
    this.phase(0, inhale, 0.6)
    this.phase(inhale + gap, exhale, 1)
    this.timer = window.setTimeout(() => this.breath(), (inhale + gap + exhale + between(0.1, 0.3)) * 1000)
  }

  // Low-passed noise chopped into ~25 Hz pulses, under a swell over the phase.
  private phase(delay: number, len: number, peak: number): void {
    const c = audio()
    if (c.state !== 'running') return
    if (!this.out) {
      this.out = c.createGain()
      this.out.gain.value = LEVEL
      this.out.connect(c.destination)
      this.noise = c.createBuffer(1, Math.round(c.sampleRate * 2), c.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const t = c.currentTime + delay
    const src = c.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const low = c.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = between(180, 260)
    low.Q.value = 0.9
    // The pulses: a gain that a ~25 Hz oscillator swings between silence and full.
    const pulse = c.createGain()
    pulse.gain.value = 0.5
    const rate = c.createOscillator()
    rate.frequency.setValueAtTime(between(23, 27), t)
    rate.frequency.linearRampToValueAtTime(between(22, 26), t + len)
    const depth = c.createGain()
    depth.gain.value = 0.5
    rate.connect(depth).connect(pulse.gain)
    const swell = c.createGain()
    swell.gain.setValueAtTime(0.0001, t)
    swell.gain.exponentialRampToValueAtTime(peak, t + len * 0.35)
    swell.gain.exponentialRampToValueAtTime(0.0001, t + len)
    src.connect(low).connect(pulse).connect(swell).connect(this.out)
    src.start(t, Math.random())
    src.stop(t + len + 0.02)
    rate.start(t)
    rate.stop(t + len + 0.02)
  }
}
