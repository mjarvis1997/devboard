import { describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadSettings, parseSettings, remoteBase, settingsFile } from './settings'

const FILE = '/h/.devboard/settings.json'

describe('settingsFile', () => {
  test('under ~/.devboard, or DEVBOARD_HOME when set', () => {
    expect(settingsFile({}, '/h')).toBe(FILE)
    expect(settingsFile({ DEVBOARD_HOME: '/x' }, '/h')).toBe('/x/settings.json')
  })
})

describe('parseSettings', () => {
  test('an empty object leaves remoteUrl unset', () => {
    expect(parseSettings({}, FILE)).toEqual({ remoteUrl: null })
  })

  test('accepts an http or https scheme and host, stored as its origin', () => {
    expect(parseSettings({ remoteUrl: 'https://box.example.ts.net' }, FILE).remoteUrl).toBe('https://box.example.ts.net')
    expect(parseSettings({ remoteUrl: 'https://box.example.ts.net/' }, FILE).remoteUrl).toBe('https://box.example.ts.net')
    expect(parseSettings({ remoteUrl: 'http://box.local' }, FILE).remoteUrl).toBe('http://box.local')
  })

  test('rejects a port, a path, a query, another scheme, a non-string, and a non-URL', () => {
    for (const v of ['https://box.example.ts.net:443', 'https://box.example.ts.net:8443/', 'https://box/board', 'https://box?x=1', 'https://box#x', 'https://u:p@box', 'ftp://box', 42, 'box.example.ts.net'])
      expect(() => parseSettings({ remoteUrl: v }, FILE)).toThrow(`${FILE}: remoteUrl must be an http or https scheme and host`)
  })

  test('rejects unknown keys and a non-object', () => {
    expect(() => parseSettings({ remoteURL: 'https://box' }, FILE)).toThrow(`${FILE}: unknown key remoteURL`)
    expect(() => parseSettings([], FILE)).toThrow('must be a JSON object')
  })
})

describe('loadSettings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'devboard-settings-'))

  test('a missing file is the defaults', () => {
    expect(loadSettings(join(dir, 'none.json'))).toEqual({ remoteUrl: null })
  })

  test('bad JSON is an error naming the file', () => {
    const file = join(dir, 'bad.json')
    writeFileSync(file, '{')
    expect(() => loadSettings(file)).toThrow(`${file}: not valid JSON`)
  })

  test('reads remoteUrl', () => {
    const file = join(dir, 'ok.json')
    writeFileSync(file, '{"remoteUrl": "https://box.example.ts.net/"}')
    expect(loadSettings(file)).toEqual({ remoteUrl: 'https://box.example.ts.net' })
  })
})

describe('remoteBase', () => {
  test('prefers remoteUrl and does not ask Tailscale', async () => {
    let asked = false
    const tailnet = async () => {
      asked = true
      return 'mac.tail.ts.net'
    }
    expect(await remoteBase({ remoteUrl: 'https://box.example.ts.net' }, tailnet)).toBe('https://box.example.ts.net')
    expect(asked).toBe(false)
  })

  test('falls back to the tailnet name over http, and null without either', async () => {
    expect(await remoteBase({ remoteUrl: null }, async () => 'mac.tail.ts.net')).toBe('http://mac.tail.ts.net')
    expect(await remoteBase({ remoteUrl: null }, async () => null)).toBeNull()
  })
})
