// Per-user settings in ~/.devboard/settings.json, and the address other devices use. See docs/devboard.md#settings.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ConfigError } from './config'
import { devboardHome } from './home'
import { tailnetHost } from './tailnet'

export interface Settings {
  // Scheme and host other devices reach this machine at, as an origin with no port; null when unset.
  remoteUrl: string | null
}

type Env = Record<string, string | undefined>

const KEYS = ['remoteUrl']
const EXAMPLE = 'e.g. "https://box.example.ts.net"'

export function settingsFile(env: Env = process.env, home: string = homedir()): string {
  return join(devboardHome(env, home), 'settings.json')
}

function parseRemoteUrl(v: unknown, bad: (what: string) => ConfigError): string {
  const rule = `remoteUrl must be an http or https scheme and host with no port or path, ${EXAMPLE}`
  if (typeof v !== 'string') throw bad(rule)
  let url: URL
  try {
    url = new URL(v)
  } catch {
    throw bad(rule)
  }
  // URL drops a scheme's default port (https://x:443), so look for any port in the text itself.
  const authority = v.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0]
  const plain = (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== ''
  if (!plain || /:\d*$/.test(authority) || url.pathname !== '/' || url.search || url.hash || url.username || url.password) throw bad(rule)
  return url.origin
}

export function parseSettings(raw: unknown, file: string): Settings {
  const bad = (what: string) => new ConfigError(`${file}: ${what}`)
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw bad('must be a JSON object')
  const o = raw as Record<string, unknown>
  for (const k of Object.keys(o)) if (!KEYS.includes(k)) throw bad(`unknown key ${k}`)
  return { remoteUrl: o.remoteUrl === undefined ? null : parseRemoteUrl(o.remoteUrl, bad) }
}

export function loadSettings(file: string = settingsFile()): Settings {
  if (!existsSync(file)) return { remoteUrl: null }
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    throw new ConfigError(`${file}: not valid JSON (${e instanceof Error ? e.message : e})`)
  }
  return parseSettings(raw, file)
}

// The base URL, without a port, that printed links for other devices start with: remoteUrl, else the tailnet name over http, else null.
export async function remoteBase(s: Settings, tailnet: () => Promise<string | null> = tailnetHost): Promise<string | null> {
  if (s.remoteUrl) return s.remoteUrl
  const host = await tailnet()
  return host ? `http://${host}` : null
}
