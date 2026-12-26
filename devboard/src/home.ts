// The per-user devboard folder: profiles, their env files, plans, sessions, and running boards. See docs/configuration.md#profiles.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

type Env = Record<string, string | undefined>

export function devboardHome(env: Env = process.env, home: string = homedir()): string {
  return env.DEVBOARD_HOME || join(home, '.devboard')
}

// The folders 0.15 and earlier used that are still on disk, null when gone.
export interface LeftBehind {
  config: string | null
  plans: string | null
}

export function leftBehind(env: Env = process.env, home: string = homedir(), exists: (path: string) => boolean = existsSync): LeftBehind {
  const dir = devboardHome(env, home)
  const config = join(env.XDG_CONFIG_HOME || join(home, '.config'), 'devboard')
  const plans = join(env.XDG_DATA_HOME || join(home, '.local/share'), 'devboard', 'plans')
  return {
    config: config !== dir && exists(join(config, 'profiles.json')) ? config : null,
    plans: plans !== join(dir, 'plans') && exists(plans) ? plans : null,
  }
}

// One shell line that moves them into `dir`, or null with nothing to move. Plans are copied then removed, so an existing plans folder is merged.
export function moveCommand(dir: string, old: LeftBehind): string | null {
  if (!old.config && !old.plans) return null
  const steps = [`mkdir -p ${dir}/plans`]
  if (old.config) steps.push(`mv -n ${old.config}/* ${dir}/`)
  if (old.plans) steps.push(`cp -R ${old.plans}/. ${dir}/plans/`, `rm -r ${old.plans}`)
  return steps.join(' && ')
}
