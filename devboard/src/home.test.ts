import { describe, expect, test } from 'bun:test'
import { devboardHome, leftBehind, moveCommand } from './home'

describe('devboardHome', () => {
  test('~/.devboard, or DEVBOARD_HOME when set', () => {
    expect(devboardHome({}, '/h')).toBe('/h/.devboard')
    expect(devboardHome({ DEVBOARD_HOME: '' }, '/h')).toBe('/h/.devboard')
    expect(devboardHome({ DEVBOARD_HOME: '/x' }, '/h')).toBe('/x')
  })
})

describe('leftBehind', () => {
  const on = (...paths: string[]) => (p: string) => paths.includes(p)

  test('the old config folder when it holds profiles.json, the old plans folder when it exists', () => {
    expect(leftBehind({}, '/h', on())).toEqual({ config: null, plans: null })
    expect(leftBehind({}, '/h', on('/h/.config/devboard/profiles.json'))).toEqual({ config: '/h/.config/devboard', plans: null })
    expect(leftBehind({}, '/h', on('/h/.local/share/devboard/plans'))).toEqual({ config: null, plans: '/h/.local/share/devboard/plans' })
  })

  test('follows the XDG variables the old versions read', () => {
    const env = { XDG_CONFIG_HOME: '/c', XDG_DATA_HOME: '/d' }
    expect(leftBehind(env, '/h', on('/c/devboard/profiles.json', '/d/devboard/plans'))).toEqual({ config: '/c/devboard', plans: '/d/devboard/plans' })
  })

  test('nothing when DEVBOARD_HOME is the old config folder', () => {
    expect(leftBehind({ DEVBOARD_HOME: '/h/.config/devboard' }, '/h', on('/h/.config/devboard/profiles.json'))).toEqual({ config: null, plans: null })
  })
})

describe('moveCommand', () => {
  test('one line for what is left, null for nothing', () => {
    expect(moveCommand('/h/.devboard', { config: null, plans: null })).toBeNull()
    expect(moveCommand('/h/.devboard', { config: '/c', plans: null })).toBe('mkdir -p /h/.devboard/plans && mv -n /c/* /h/.devboard/')
    expect(moveCommand('/h/.devboard', { config: null, plans: '/p' })).toBe('mkdir -p /h/.devboard/plans && cp -R /p/. /h/.devboard/plans/ && rm -r /p')
    expect(moveCommand('/h/.devboard', { config: '/c', plans: '/p' })).toBe('mkdir -p /h/.devboard/plans && mv -n /c/* /h/.devboard/ && cp -R /p/. /h/.devboard/plans/ && rm -r /p')
  })
})
