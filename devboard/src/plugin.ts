// Where the bundled plugin is, and how a copy installed under its old name reads from Claude Code's settings files.
// See plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

// The install from before the plugin came with the package; the only code that still says the old name.
export const OLD_PLUGIN = 'factory@ragtag'
export const OLD_MARKETPLACE = 'ragtag'

const PACKAGE = new URL('..', import.meta.url).pathname
// The checkout's plugin first, so a stale packed copy never wins over it.
const CANDIDATES = [join(PACKAGE, '..', 'plugin'), join(PACKAGE, 'plugin')]

// The plugin folder sessions load with --plugin-dir; null when the package has none.
export function pluginDir(candidates: string[] = CANDIDATES, exists: (path: string) => boolean = existsSync): string | null {
  return candidates.find((dir) => exists(join(dir, '.claude-plugin', 'plugin.json'))) ?? null
}

export function pluginArgs(dir: string | null = pluginDir()): string[] {
  return dir ? ['--plugin-dir', dir] : []
}

type Settings = { enabledPlugins?: Record<string, unknown>; extraKnownMarketplaces?: Record<string, unknown> }

function parse<T>(text: string | null): T | null {
  if (text === null) return null
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null ? (value as T) : null
  } catch {
    return null
  }
}

// Whether a settings file enables the old install.
export function enabledIn(settingsText: string | null): boolean {
  return parse<Settings>(settingsText)?.enabledPlugins?.[OLD_PLUGIN] === true
}

// The old install's entries a repo's settings file still declares, as display names.
export function repoEntries(settingsText: string | null): string[] {
  const settings = parse<Settings>(settingsText)
  const found: string[] = []
  if (settings?.enabledPlugins && OLD_PLUGIN in settings.enabledPlugins) found.push(`enabledPlugins["${OLD_PLUGIN}"]`)
  if (settings?.extraKnownMarketplaces && OLD_MARKETPLACE in settings.extraKnownMarketplaces) found.push(`extraKnownMarketplaces.${OLD_MARKETPLACE}`)
  return found
}
