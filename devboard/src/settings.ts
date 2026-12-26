// Per-user settings in ~/.devboard/settings.json, and the address other devices use. See docs/configuration.md#settings.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ConfigError, isPort } from './config'
import { devboardHome } from './home'
import { tailnetHost } from './tailnet'

export interface Settings {
  // Scheme and host other devices reach this machine at, as an origin with no port; null when unset.
  remoteUrl: string | null
  // The board's port; previews run on the next one.
  port: number
  // The address the board and previews listen on: every address, or loopback only behind a forwarder.
  host: Host
}

// Only these two: the session hooks always post to 127.0.0.1, so any bind must include it.
export const HOSTS = ['0.0.0.0', '127.0.0.1'] as const
export type Host = (typeof HOSTS)[number]

type Env = Record<string, string | undefined>

const KEYS = ['remoteUrl', 'port', 'host']
export const DEFAULT_PORT = 20000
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
  const port = o.port ?? DEFAULT_PORT
  // At most 65534, so the preview's port + 1 is a port too.
  if (!isPort(port) || port > 65534) throw bad('port must be a whole number from 1 to 65534, e.g. 20000')
  const host = o.host ?? HOSTS[0]
  if (!HOSTS.includes(host as Host)) throw bad('host must be "0.0.0.0" (every address) or "127.0.0.1" (loopback only, behind a forwarder such as tailscale serve)')
  return { remoteUrl: o.remoteUrl === undefined ? null : parseRemoteUrl(o.remoteUrl, bad), port, host: host as Host }
}

export function loadSettings(file: string = settingsFile()): Settings {
  if (!existsSync(file)) return { remoteUrl: null, port: DEFAULT_PORT, host: HOSTS[0] }
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    throw new ConfigError(`${file}: not valid JSON (${e instanceof Error ? e.message : e})`)
  }
  return parseSettings(raw, file)
}

// The board's port: DEVBOARD_PORT when set (a preview, or a launched session's hooks), else the settings'.
export function dashboardPort(env: Env = process.env): number {
  return env.DEVBOARD_PORT ? Number(env.DEVBOARD_PORT) : loadSettings(settingsFile(env)).port
}

// Why the server couldn't bind, and the fix: on 0.0.0.0 a forwarder may hold the port on one address only.
export function listenFailure(host: Host, port: number): string {
  const base = `port ${port} is in use on ${host}`
  if (host === '127.0.0.1') return `${base}: stop what is listening on it, or set "port" in ~/.devboard/settings.json`
  return `${base}, perhaps on one address only, by a forwarder such as tailscale serve: to sit behind it set "host": "127.0.0.1" in ~/.devboard/settings.json, else stop what holds the port or set "port" there`
}

export function previewPort(env: Env = process.env): number {
  return dashboardPort(env) + 1
}

// The base URL, without a port, that printed links for other devices start with: remoteUrl, else the tailnet name over http, else null.
export async function remoteBase(s: Settings, tailnet: () => Promise<string | null> = tailnetHost): Promise<string | null> {
  if (s.remoteUrl) return s.remoteUrl
  const host = await tailnet()
  return host ? `http://${host}` : null
}
