// Per-user profiles in ~/.devboard/profiles.json: the token and Claude args every session and board runs with.
// Shape and selection: docs/devboard.md#profiles.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { ConfigError } from './config'
import { devboardHome, leftBehind, moveCommand } from './home'

export interface Profile {
  name: string
  // Absolute path, or null for a profile that only pins Claude args.
  envFile: string | null
  secrets: 'op' | 'none'
  claudeArgs: string[]
}

export interface Profiles {
  file: string
  default: string | null
  profiles: Record<string, Profile>
}

type Env = Record<string, string | undefined>
type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

export function profilesFile(env: Env = process.env, home: string = homedir()): string {
  return join(devboardHome(env, home), 'profiles.json')
}

// envFile is absolute, under ~/, or relative to the profiles file, so the tokens' env files can sit beside it.
function resolveEnvFile(value: string, file: string, home: string): string {
  if (value === '~' || value.startsWith('~/')) return join(home, value.slice(1))
  return isAbsolute(value) ? value : join(dirname(file), value)
}

export function parseProfiles(raw: unknown, file: string, home: string = homedir()): Profiles {
  const bad = (what: string) => new ConfigError(`${file}: ${what}`)
  if (!isObj(raw)) throw bad('must be a JSON object')
  for (const k of Object.keys(raw)) if (k !== 'default' && k !== 'profiles') throw bad(`unknown key ${k}`)
  if (!isObj(raw.profiles) || Object.keys(raw.profiles).length === 0) throw bad('profiles must be an object with at least one profile')
  const profiles: Record<string, Profile> = {}
  for (const [name, p] of Object.entries(raw.profiles)) {
    const at = `profiles.${name}`
    if (!isObj(p)) throw bad(`${at} must be an object`)
    for (const k of Object.keys(p)) if (!['envFile', 'secrets', 'claudeArgs'].includes(k)) throw bad(`unknown key ${at}.${k}`)
    if (p.envFile !== undefined && (typeof p.envFile !== 'string' || p.envFile === '')) throw bad(`${at}.envFile must be a non-empty string`)
    const secrets = p.secrets ?? 'none'
    if (secrets !== 'op' && secrets !== 'none') throw bad(`${at}.secrets must be "op" or "none"`)
    if (secrets === 'op' && !p.envFile) throw bad(`${at}: secrets "op" needs envFile`)
    const claudeArgs = p.claudeArgs ?? []
    if (!Array.isArray(claudeArgs) || !claudeArgs.every((a) => typeof a === 'string')) throw bad(`${at}.claudeArgs must be an array of strings`)
    profiles[name] = { name, envFile: p.envFile ? resolveEnvFile(p.envFile, file, home) : null, secrets, claudeArgs: [...claudeArgs] }
  }
  const def = raw.default ?? null
  if (def !== null && (typeof def !== 'string' || !Object.hasOwn(profiles, def))) throw bad('default must name one of the profiles')
  return { file, default: def, profiles }
}

// null when the user has no profiles file; a file that is there but invalid is an error.
export function loadProfiles(file: string = profilesFile()): Profiles | null {
  if (!existsSync(file)) return null
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    throw new ConfigError(`${file}: not valid JSON (${e instanceof Error ? e.message : e})`)
  }
  return parseProfiles(raw, file)
}

// The asked-for profile (--profile, then DEVBOARD_PROFILE), else the file's default, else its only profile.
export function pickProfile(p: Profiles, name?: string): Profile {
  const names = Object.keys(p.profiles)
  const chosen = name ?? p.default ?? (names.length === 1 ? names[0] : undefined)
  if (chosen === undefined) throw new ConfigError(`${p.file}: no default profile; pass --profile <name> (${names.join(', ')}) or set "default"`)
  if (!Object.hasOwn(p.profiles, chosen)) throw new ConfigError(`${p.file}: no profile "${chosen}" (have: ${names.join(', ')})`)
  return p.profiles[chosen]
}

// What to say when profiles are still where 0.15 kept them, else null.
export function movedProfiles(env: Env = process.env, home: string = homedir(), exists?: (path: string) => boolean): string | null {
  const old = leftBehind(env, home, exists)
  if (!old.config) return null
  return `profiles are still in ${old.config}; devboard reads ${devboardHome(env, home)} now, so move them: ${moveCommand(devboardHome(env, home), old)}`
}

// The profile a set-up repo's session and board run as; there is no fallback to the user's own gh login.
export function requireProfile(p: Profiles | null, name?: string, file: string = profilesFile(), moved: string | null = movedProfiles()): Profile {
  if (!p && moved) throw new ConfigError(moved)
  if (!p) throw new ConfigError(`no profiles file at ${file}: sessions and the board take their GitHub token from a profile, so create one first (docs/devboard.md#profiles)`)
  return pickProfile(p, name)
}

// The profile this process runs as (DEVBOARD_PROFILE, else the default), or null without a profiles file.
export function activeProfile(env: Env = process.env): Profile | null {
  const p = loadProfiles(profilesFile(env))
  return p ? pickProfile(p, env.DEVBOARD_PROFILE || undefined) : null
}

// Splits rc's own --profile <name> (or --profile=<name>) from the args passed on to claude.
export function takeProfileFlag(argv: string[]): { profile: string | undefined; args: string[] } {
  let profile: string | undefined
  const args: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--profile') {
      profile = argv[++i]
      if (!profile || profile.startsWith('-')) throw new ConfigError('--profile needs a profile name')
    } else if (a.startsWith('--profile=')) {
      profile = a.slice('--profile='.length)
      if (!profile) throw new ConfigError('--profile needs a profile name')
    } else {
      args.push(a)
    }
  }
  return { profile, args }
}
