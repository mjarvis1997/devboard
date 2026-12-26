// Per-user profiles in ~/.devboard/profiles.json: the token and runners every session and board runs with.
// Shape and selection: docs/configuration.md#profiles.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { ConfigError } from './config'
import { devboardHome, leftBehind, moveCommand } from './home'
import { RUNNER_TYPES, STAGES, type Stage } from './kinds'

export interface RunnerConfig {
  type: string
  args: string[]
}

export interface Profile {
  name: string
  // Absolute path, or null for a profile that only pins runners.
  envFile: string | null
  secrets: 'op' | 'none'
  // Name → runner; at least one.
  runners: Record<string, RunnerConfig>
  // Names one of runners.
  defaultRunner: string
  // Stage (plan, work, serve, refine, review) → a runner name; an unmapped stage uses defaultRunner.
  stages: Partial<Record<Stage, string>>
  // Whether the board starts a review when the work skill fires work-ready: never, once per work PR, or on every ready.
  autoReview: AutoReview
}

export const AUTO_REVIEW = ['off', 'once', 'always'] as const
export type AutoReview = (typeof AUTO_REVIEW)[number]

// A profile's runner, by name.
export type NamedRunner = RunnerConfig & { name: string }

// What a profile without runners gets, and what the board uses with no profile.
const CLAUDE: NamedRunner = { name: 'claude', type: 'claude', args: [] }

export function defaultRunnerOf(p: Profile | null): NamedRunner {
  return p ? { name: p.defaultRunner, ...p.runners[p.defaultRunner] } : CLAUDE
}

export function runnerForStage(p: Profile | null, stage: Stage): NamedRunner {
  const name = p?.stages[stage]
  return p && name ? { name, ...p.runners[name] } : defaultRunnerOf(p)
}

// A runner by its name in the profile, or the built-in claude with no profile; null for any other name.
export function runnerByName(p: Profile | null, name: string): NamedRunner | null {
  if (!p) return name === CLAUDE.name ? CLAUDE : null
  return Object.hasOwn(p.runners, name) ? { name, ...p.runners[name] } : null
}

// The runner names a free session can start with, and the one picked by default.
export function profileRunners(p: Profile | null): { names: string[]; default: string } {
  return p ? { names: Object.keys(p.runners), default: p.defaultRunner } : { names: [CLAUDE.name], default: CLAUDE.name }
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

function parseRunners(p: Obj, at: string, bad: (what: string) => ConfigError): Pick<Profile, 'runners' | 'defaultRunner' | 'stages'> {
  const raw = p.runners ?? { [CLAUDE.name]: { type: CLAUDE.type } }
  if (!isObj(raw) || Object.keys(raw).length === 0) throw bad(`${at}.runners must be an object with at least one runner`)
  const runners: Record<string, RunnerConfig> = {}
  for (const [name, r] of Object.entries(raw)) {
    const rat = `${at}.runners.${name}`
    if (!isObj(r)) throw bad(`${rat} must be an object`)
    for (const k of Object.keys(r)) if (k !== 'type' && k !== 'args') throw bad(`unknown key ${rat}.${k}`)
    if (typeof r.type !== 'string' || !RUNNER_TYPES.includes(r.type)) throw bad(`${rat}.type must be one of ${RUNNER_TYPES.join(', ')}`)
    const args = r.args ?? []
    if (!Array.isArray(args) || !args.every((a) => typeof a === 'string')) throw bad(`${rat}.args must be an array of strings`)
    runners[name] = { type: r.type, args: [...args] }
  }
  const names = Object.keys(runners)
  const named = (v: unknown) => typeof v === 'string' && Object.hasOwn(runners, v)
  const defaultRunner = p.defaultRunner ?? (names.length === 1 ? names[0] : undefined)
  if (defaultRunner === undefined) throw bad(`${at}.defaultRunner is needed with more than one runner (${names.join(', ')})`)
  if (!named(defaultRunner)) throw bad(`${at}.defaultRunner must name one of the runners (${names.join(', ')})`)
  const rawStages = p.stages ?? {}
  if (!isObj(rawStages)) throw bad(`${at}.stages must be an object`)
  const stages: Partial<Record<Stage, string>> = {}
  for (const [stage, runner] of Object.entries(rawStages)) {
    if (!(STAGES as readonly string[]).includes(stage)) throw bad(`unknown stage ${at}.stages.${stage}; one of ${STAGES.join(', ')}`)
    if (!named(runner)) throw bad(`${at}.stages.${stage} must name one of the runners (${names.join(', ')})`)
    stages[stage as Stage] = runner as string
  }
  return { runners, defaultRunner: defaultRunner as string, stages }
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
    if ('claudeArgs' in p) {
      throw bad(`${at}.claudeArgs is no longer read: replace it with "runners": { "claude": { "type": "claude", "args": ${JSON.stringify(p.claudeArgs)} } } (docs/configuration.md#profiles)`)
    }
    for (const k of Object.keys(p)) if (!['envFile', 'secrets', 'runners', 'defaultRunner', 'stages', 'autoReview'].includes(k)) throw bad(`unknown key ${at}.${k}`)
    if (p.envFile !== undefined && (typeof p.envFile !== 'string' || p.envFile === '')) throw bad(`${at}.envFile must be a non-empty string`)
    const secrets = p.secrets ?? 'none'
    if (secrets !== 'op' && secrets !== 'none') throw bad(`${at}.secrets must be "op" or "none"`)
    if (secrets === 'op' && !p.envFile) throw bad(`${at}: secrets "op" needs envFile`)
    const autoReview = p.autoReview ?? 'off'
    if (!(AUTO_REVIEW as readonly unknown[]).includes(autoReview)) throw bad(`${at}.autoReview must be one of ${AUTO_REVIEW.map((v) => `"${v}"`).join(', ')}`)
    profiles[name] = { name, envFile: p.envFile ? resolveEnvFile(p.envFile, file, home) : null, secrets, ...parseRunners(p, at, bad), autoReview: autoReview as AutoReview }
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
  if (!p) throw new ConfigError(`no profiles file at ${file}: sessions and the board take their GitHub token from a profile, so create one first (docs/configuration.md#profiles)`)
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
