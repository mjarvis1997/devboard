// A faint city under the radio in WebAudio (no audio assets): street rumble, the odd passing car, and rain now and then.
const between = (a: number, b: number) => a + Math.random() * (b - a)

// Kept well under the music.
const LEVEL = 0.18

export class Ambience {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private rain!: GainNode
  private noise!: AudioBuffer
  private brown!: AudioBuffer
  private beds: AudioScheduledSourceNode[] = []
  private timers: number[] = []
  private muted = false
  playing = false

  // Call from a click handler: browsers only start audio after a user gesture.
  async play(): Promise<void> {
    if (this.playing) return
    const c = this.setup()
    await c.resume()
    this.playing = true
    this.fade(this.muted ? 0 : LEVEL, 2)
    this.startBeds()
    this.every(6, 16, (t) => this.car(t))
    this.every(40, 120, (t) => this.shower(t))
  }

  stop(): void {
    if (!this.playing || !this.ctx) return
    this.playing = false
    this.clearTimers()
    const c = this.ctx
    this.fade(0, 0.8)
    const beds = this.beds
    this.beds = []
    setTimeout(() => {
      for (const b of beds) b.stop()
      if (!this.playing) void c.suspend()
    }, 900)
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.playing) this.fade(muted ? 0 : LEVEL, 0.3)
  }

  close(): void {
    this.clearTimers()
    this.playing = false
    void this.ctx?.close()
    this.ctx = null
  }

  private fade(to: number, secs: number): void {
    const t = this.ctx!.currentTime
    const g = this.master.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(to, t + secs)
  }

  private clearTimers(): void {
    for (const id of this.timers) clearTimeout(id)
    this.timers = []
  }

  // Run `fn` again and again, a random lo to hi seconds apart.
  private every(lo: number, hi: number, fn: (t: number) => void): void {
    const id = window.setTimeout(() => {
      this.timers = this.timers.filter((x) => x !== id)
      if (!this.playing) return
      fn(this.ctx!.currentTime + 0.05)
      this.every(lo, hi, fn)
    }, between(lo, hi) * 1000)
    this.timers.push(id)
  }

  private setup(): AudioContext {
    if (this.ctx) return this.ctx
    const c = (this.ctx = new AudioContext())
    this.master = c.createGain()
    this.master.gain.value = 0
    this.master.connect(c.destination)
    const len = c.sampleRate * 4
    this.noise = c.createBuffer(1, len, c.sampleRate)
    this.brown = c.createBuffer(1, len, c.sampleRate)
    const white = this.noise.getChannelData(0)
    const brown = this.brown.getChannelData(0)
    let last = 0
    for (let i = 0; i < len; i++) {
      white[i] = Math.random() * 2 - 1
      last = (last + 0.02 * white[i]) / 1.02
      brown[i] = last * 3.5
    }
    return c
  }

  private source(buffer: AudioBuffer, loop = false): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource()
    s.buffer = buffer
    s.loop = loop
    return s
  }

  private filter(type: BiquadFilterType, freq: number, q = 1): BiquadFilterNode {
    const f = this.ctx!.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    return f
  }

  private gain(value: number): GainNode {
    const g = this.ctx!.createGain()
    g.gain.value = value
    return g
  }

  // The street's low rumble, and a rain bed that stays silent until a shower.
  private startBeds(): void {
    const c = this.ctx!
    const street = this.source(this.brown, true)
    street.connect(this.filter('lowpass', 200, 0.7)).connect(this.gain(0.6)).connect(this.master)
    const rain = this.source(this.noise, true)
    this.rain = this.gain(0)
    rain.connect(this.filter('lowpass', 1100, 0.5)).connect(this.rain).connect(this.master)
    for (const s of [street, rain]) s.start(c.currentTime, Math.random() * 3)
    this.beds = [street, rain]
  }

  // Rain comes in softly, stays a while, and passes.
  private shower(t: number): void {
    const g = this.rain.gain
    const hold = between(25, 60)
    const peak = between(0.12, 0.2)
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(peak, t + 8)
    g.setValueAtTime(peak, t + 8 + hold)
    g.linearRampToValueAtTime(0, t + 18 + hold)
  }

  // A car going by on the street below: tyre hiss and engine, panned across.
  private car(t: number): void {
    const c = this.ctx!
    const dur = between(3, 5)
    const pan = c.createStereoPanner()
    const dir = Math.random() < 0.5 ? -1 : 1
    pan.pan.setValueAtTime(-0.7 * dir, t)
    pan.pan.linearRampToValueAtTime(0.7 * dir, t + dur)
    const env = c.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(between(0.15, 0.3), t + dur * 0.5)
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    env.connect(pan).connect(this.master)
    const hiss = this.source(this.noise)
    const tone = this.filter('bandpass', 700, 0.6)
    tone.frequency.setValueAtTime(350, t)
    tone.frequency.exponentialRampToValueAtTime(1200, t + dur * 0.5)
    tone.frequency.exponentialRampToValueAtTime(300, t + dur)
    hiss.connect(tone).connect(env)
    const engine = this.source(this.brown)
    engine.connect(this.filter('lowpass', 150)).connect(this.gain(2)).connect(env)
    for (const s of [hiss, engine]) {
      s.start(t, Math.random() * 2)
      s.stop(t + dur + 0.1)
    }
  }
}
