// A synthesised meow (no audio asset). Browsers keep the AudioContext suspended until a user gesture resumes it.
let ctx: AudioContext | null = null

export function audio(): AudioContext {
  ctx ??= new AudioContext()
  return ctx
}

export const audioLocked = () => ctx?.state !== 'running'

// Call from a click handler.
export async function unlockAudio(): Promise<void> {
  await audio()
    .resume()
    .catch(() => {})
}

// Loud enough to be heard over the radio: two meows through a limiter so they never clip.
export function meow(): void {
  const c = audio()
  if (c.state !== 'running') return
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -6
  limiter.ratio.value = 12
  limiter.connect(c.destination)
  voice(c, limiter, c.currentTime, 0.9)
  voice(c, limiter, c.currentTime + 0.55, 1.12)
}

function voice(c: AudioContext, out: AudioNode, t: number, pitch: number): void {
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.9, t + 0.04)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42)
  const filter = c.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 2800
  filter.connect(gain).connect(out)
  // A fundamental and a quieter octave, gliding up then down: "mee-ow".
  for (const [mult, level] of [
    [1, 1],
    [2, 0.35],
  ]) {
    const osc = c.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(520 * mult * pitch, t)
    osc.frequency.exponentialRampToValueAtTime(880 * mult * pitch, t + 0.12)
    osc.frequency.exponentialRampToValueAtTime(420 * mult * pitch, t + 0.42)
    const g = c.createGain()
    g.gain.value = level
    osc.connect(g).connect(filter)
    osc.start(t)
    osc.stop(t + 0.45)
  }
}
