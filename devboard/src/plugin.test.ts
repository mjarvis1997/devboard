import { describe, expect, test } from 'bun:test'
import { enabledIn, pluginDir, repoEntries } from './plugin'

const settings = (marketplace: object | null, enabled: unknown = true) =>
  JSON.stringify({ enabledPlugins: { 'factory@ragtag': enabled }, ...(marketplace ? { extraKnownMarketplaces: { ragtag: marketplace } } : {}) })

describe('enabledIn', () => {
  test('true only when the file enables factory@ragtag', () => {
    expect(enabledIn(settings(null))).toBe(true)
    expect(enabledIn(settings(null, false))).toBe(false)
    expect(enabledIn(JSON.stringify({ enabledPlugins: { 'other@x': true } }))).toBe(false)
    expect(enabledIn('{ not json')).toBe(false)
    expect(enabledIn('null')).toBe(false)
    expect(enabledIn(null)).toBe(false)
  })
})

describe('repoEntries', () => {
  test('names each leftover entry, whatever its value', () => {
    expect(repoEntries(JSON.stringify({ enabledPlugins: { 'factory@ragtag': false } }))).toEqual(['enabledPlugins["factory@ragtag"]'])
    expect(repoEntries(JSON.stringify({ extraKnownMarketplaces: { ragtag: {} } }))).toEqual(['extraKnownMarketplaces.ragtag'])
    expect(repoEntries(settings({}))).toEqual(['enabledPlugins["factory@ragtag"]', 'extraKnownMarketplaces.ragtag'])
  })

  test('empty when there are none, no file, or invalid JSON', () => {
    expect(repoEntries(JSON.stringify({ enabledPlugins: { 'other@x': true }, hooks: {} }))).toEqual([])
    expect(repoEntries(null)).toEqual([])
    expect(repoEntries('{ not json')).toEqual([])
  })
})

describe('pluginDir', () => {
  const having = (...dirs: string[]) => (path: string) => dirs.some((d) => path === `${d}/.claude-plugin/plugin.json`)

  test('the first candidate holding a plugin manifest: the checkout over a packed copy', () => {
    expect(pluginDir(['/repo/plugin', '/repo/devboard/plugin'], having('/repo/plugin', '/repo/devboard/plugin'))).toBe('/repo/plugin')
    expect(pluginDir(['/nm/@s/plugin', '/nm/@s/devboard/plugin'], having('/nm/@s/devboard/plugin'))).toBe('/nm/@s/devboard/plugin')
  })

  test('null when no candidate has one', () => {
    expect(pluginDir(['/a', '/b'], having())).toBeNull()
  })

  test("this checkout's plugin by default", () => {
    expect(pluginDir()).toBe(new URL('../../plugin', import.meta.url).pathname)
  })
})

describe('the Antigravity layout', () => {
  const PLUGIN = new URL('../../plugin/', import.meta.url).pathname
  const GUARD = /^command -v devboard-hook >\/dev\/null && devboard-hook (\w+) \|\| true$/

  test('a plain manifest named devboard, with no $schema (agy then ignores skills)', async () => {
    const manifest = await Bun.file(`${PLUGIN}.antigravity-plugin/plugin.json`).json()
    expect(manifest.name).toBe('devboard')
    expect(manifest).not.toHaveProperty('$schema')
  })

  test('hooks.json at the root has the devboard hook, each command guarded and naming its event', async () => {
    const hook = (await Bun.file(`${PLUGIN}hooks.json`).json()).devboard
    expect(Object.keys(hook).sort()).toEqual(['PostToolUse', 'PreToolUse', 'SessionStart', 'Stop'])
    for (const event of ['SessionStart', 'Stop']) {
      for (const h of hook[event]) expect(h.command.match(GUARD)?.[1]).toBe(event)
    }
    for (const event of ['PreToolUse', 'PostToolUse']) {
      for (const group of hook[event]) {
        expect(typeof group.matcher).toBe('string')
        for (const h of group.hooks) expect(h.command.match(GUARD)?.[1]).toBe(event)
      }
    }
    expect(hook.PreToolUse.map((g: { matcher: string }) => g.matcher)).toEqual(['ask_question'])
  })

  test('rules/AGENTS.md holds the session rules, and the Claude Code hook prints it', async () => {
    expect(await Bun.file(`${PLUGIN}rules/AGENTS.md`).text()).toContain('## Links in replies')
    const claude = await Bun.file(`${PLUGIN}hooks/hooks.json`).text()
    expect(claude).toContain('${CLAUDE_PLUGIN_ROOT}/rules/AGENTS.md')
    expect(claude).not.toContain('session-rules.md')
  })
})
