// The record player's lofi hip-hop radio: free internet streams, trying the next station when one fails.
import { STATIONS } from '../../../src/radio'

const VOLUME = 0.6

export class Radio {
  private audio = new Audio()
  private station = 0
  private ducked = 0
  playing = false

  constructor(private onChange: () => void) {
    this.audio.preload = 'none'
    this.audio.volume = VOLUME
    this.audio.onerror = () => void this.next()
  }

  get name(): string {
    return STATIONS[this.station].name
  }

  // Its index, for asking the server what it is playing.
  get id(): number {
    return this.station
  }

  // Call from a click handler: browsers only start audio after a user gesture.
  async play(): Promise<void> {
    this.playing = true
    this.onChange()
    // A live stream can't resume where it paused, so tune in afresh.
    this.audio.src = STATIONS[this.station].url
    // A dead station also fires `error`, which moves on; only a blocked play stops here.
    await this.audio.play().catch((e: unknown) => e instanceof DOMException && e.name === 'NotAllowedError' && this.stop())
  }

  // Drop under a meow for a moment, so the cat is heard.
  duck(): void {
    this.audio.volume = VOLUME / 4
    clearTimeout(this.ducked)
    this.ducked = window.setTimeout(() => (this.audio.volume = VOLUME), 1400)
  }

  setMuted(muted: boolean): void {
    this.audio.muted = muted
  }

  stop(): void {
    this.playing = false
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    this.onChange()
  }

  close(): void {
    this.stop()
    this.audio.onerror = null
  }

  private async next(): Promise<void> {
    if (!this.playing) return
    if (this.station === STATIONS.length - 1) {
      this.station = 0
      return this.stop()
    }
    this.station++
    await this.play()
  }
}
