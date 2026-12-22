import { describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dashboardPort, loadSettings, parseSettings, previewPort, remoteBase, settingsFile } from './settings'

const FILE = '/h/.devboard/settings.json'

describe('settingsFile', () => {
  test('under ~/.devboard, or DEVBOARD_HOME when set', () => {
    expect(settingsFile({}, '/h')).toBe(FILE)
    expect(settingsFile({ DEVBOARD_HOME: '/x' }, '/h')).toBe('/x/settings.json')
  })
})

describe('parseSettings', () => {
  test('an empty object leaves remoteUrl unset and the port at 20000', () => {
    expect(parseSettings({}, FILE)).toEqual({ remoteUrl: null, port: 20000 })
  })

  test('accepts a port from 1 to 65534, leaving remoteUrl alone', () => {
    expect(parseSettings({ port: 21000 }, FILE)).toEqual({ remoteUrl: null, port: 21000 })
    expect(parseSettings({ port: 65534, remoteUrl: 'https://box' }, FILE)).toEqual({ remoteUrl: 'https://box', port: 65534 })
  })

  test('rejects a port outside 1 to 65534, a fraction, and a string, naming the file', () => {
    for (const v of [0, 65535, 1.5, '20000'])
      expect(() => parseSettings({ port: v }, FILE)).toThrow(`${FILE}: port must be a whole number from 1 to 65534, e.g. 20000`)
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
    expect(loadSettings(join(dir, 'none.json'))).toEqual({ remoteUrl: null, port: 20000 })
  })

  test('bad JSON is an error naming the file', () => {
    const file = join(dir, 'bad.json')
    writeFileSync(file, '{')
    expect(() => loadSettings(file)).toThrow(`${file}: not valid JSON`)
  })

  test('reads remoteUrl', () => {
    const file = join(dir, 'ok.json')
    writeFileSync(file, '{"remoteUrl": "https://box.example.ts.net/"}')
    expect(loadSettings(file)).toEqual({ remoteUrl: 'https://box.example.ts.net', port: 20000 })
  })
})

describe('dashboardPort and previewPort', () => {
  const home = mkdtempSync(join(tmpdir(), 'devboard-port-'))

  test('20000 and 20001 with no settings file', () => {
    expect(dashboardPort({ DEVBOARD_HOME: join(home, 'none') })).toBe(20000)
    expect(previewPort({ DEVBOARD_HOME: join(home, 'none') })).toBe(20001)
  })

  test('the settings port, and DEVBOARD_PORT over it', () => {
    writeFileSync(join(home, 'settings.json'), '{"port": 21000}')
    expect(dashboardPort({ DEVBOARD_HOME: home })).toBe(21000)
    expect(previewPort({ DEVBOARD_HOME: home })).toBe(21001)
    expect(dashboardPort({ DEVBOARD_HOME: home, DEVBOARD_PORT: '4310' })).toBe(4310)
  })
})

describe('remoteBase', () => {
  test('prefers remoteUrl and does not ask Tailscale', async () => {
    let asked = false
    const tailnet = async () => {
      asked = true
      return 'mac.tail.ts.net'
    }
    expect(await remoteBase({ remoteUrl: 'https://box.example.ts.net', port: 20000 }, tailnet)).toBe('https://box.example.ts.net')
    expect(asked).toBe(false)
  })

  test('falls back to the tailnet name over http, and null without either', async () => {
    expect(await remoteBase({ remoteUrl: null, port: 20000 }, async () => 'mac.tail.ts.net')).toBe('http://mac.tail.ts.net')
    expect(await remoteBase({ remoteUrl: null, port: 20000 }, async () => null)).toBeNull()
  })
})
