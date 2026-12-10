// The per-user devboard folder: profiles, their env files, and plans. See docs/devboard.md#profiles.
import { homedir } from 'node:os'
import { join } from 'node:path'

export function devboardHome(env: Record<string, string | undefined> = process.env, home: string = homedir()): string {
  return env.DEVBOARD_HOME || join(home, '.devboard')
}
