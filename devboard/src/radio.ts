// The cat room's lofi radio: the stations, and what each is playing, read from the stream's ICY metadata (browsers can't see it).
export const STATIONS = [
  { name: 'Lofi Radio', url: 'https://boxradio-edge-00.streamafrica.net/lofi' },
  { name: 'Lofi Hip Hop Radio', url: 'https://stream.zeno.fm/0r0xa792kwzuv' },
  { name: 'I♥CHILLHOP', url: 'https://streams.ilovemusic.de/iloveradio17.mp3' },
]

export interface NowPlaying {
  artist: string | null
  title: string
}

// The title from one ICY metadata block, e.g. StreamTitle='Artist - Song';StreamUrl='';
export function streamTitle(meta: string): string | null {
  const m = /StreamTitle='(.*?)';(?:Stream\w+=|\s*$)/s.exec(meta.replace(/\0+$/, ''))
  return m?.[1].trim() || null
}

export function splitTitle(s: string): NowPlaying {
  const i = s.indexOf(' - ')
  return i < 0 ? { artist: null, title: s } : { artist: s.slice(0, i).trim(), title: s.slice(i + 3).trim() }
}

// Reads up to the stream's first metadata block, then hangs up.
async function readNowPlaying(url: string): Promise<NowPlaying | null> {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), 8000)
  try {
    const res = await fetch(url, { headers: { 'Icy-MetaData': '1' }, signal: ac.signal })
    const every = Number(res.headers.get('icy-metaint'))
    if (!res.ok || !every || !res.body) return null
    const reader = res.body.getReader()
    let buf = new Uint8Array(0)
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return null
      const grown = new Uint8Array(buf.length + value.length)
      grown.set(buf)
      grown.set(value, buf.length)
      buf = grown
      if (buf.length <= every) continue
      const end = every + 1 + buf[every] * 16
      if (buf.length < end) continue
      const title = streamTitle(new TextDecoder().decode(buf.subarray(every + 1, end)))
      return title ? splitTitle(title) : null
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    ac.abort()
  }
}

const CACHE_MS = 15_000
const cache = new Map<number, { at: number; now: Promise<NowPlaying | null> }>()

export function nowPlaying(station: number): Promise<NowPlaying | null> {
  const hit = cache.get(station)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.now
  const now = readNowPlaying(STATIONS[station].url)
  cache.set(station, { at: Date.now(), now })
  return now
}
