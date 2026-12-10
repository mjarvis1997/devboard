import { describe, expect, test } from 'bun:test'
import { movedProfiles, parseProfiles, pickProfile, profilesFile, requireProfile, takeProfileFlag } from './profiles'

const FILE = '/h/.devboard/profiles.json'

describe('profilesFile', () => {
  test('under ~/.devboard, or DEVBOARD_HOME when set', () => {
    expect(profilesFile({}, '/h')).toBe(FILE)
    expect(profilesFile({ DEVBOARD_HOME: '/x' }, '/h')).toBe('/x/profiles.json')
  })
})

describe('parseProfiles', () => {
  test('defaults, and envFile relative to the file, under ~/, or absolute', () => {
    const p = parseProfiles(
      { default: 'personal', profiles: { personal: { envFile: 'personal.env', secrets: 'op', claudeArgs: ['--model', 'm'] }, work: { envFile: '~/w.env' }, abs: { envFile: '/a.env' }, bare: {} } },
      FILE,
      '/h',
    )
    expect(p.default).toBe('personal')
    expect(p.profiles.personal).toEqual({ name: 'personal', envFile: '/h/.devboard/personal.env', secrets: 'op', claudeArgs: ['--model', 'm'] })
    expect(p.profiles.work).toEqual({ name: 'work', envFile: '/h/w.env', secrets: 'none', claudeArgs: [] })
    expect(p.profiles.abs.envFile).toBe('/a.env')
    expect(p.profiles.bare.envFile).toBeNull()
  })

  test('rejects unknown keys, no profiles, op without an env file, and a default that is not a profile', () => {
    expect(() => parseProfiles({ profiles: { a: {} }, extra: 1 }, FILE)).toThrow('unknown key extra')
    expect(() => parseProfiles({ profiles: { a: { envfile: 'x' } } }, FILE)).toThrow('unknown key profiles.a.envfile')
    expect(() => parseProfiles({ profiles: {} }, FILE)).toThrow('at least one profile')
    expect(() => parseProfiles({ profiles: { a: { secrets: 'op' } } }, FILE)).toThrow('secrets "op" needs envFile')
    expect(() => parseProfiles({ default: 'b', profiles: { a: {} } }, FILE)).toThrow('default must name one of the profiles')
  })
})

describe('pickProfile', () => {
  const two = parseProfiles({ profiles: { a: {}, b: {} } }, FILE)

  test('the named profile, then the default, then the only profile', () => {
    expect(pickProfile(parseProfiles({ default: 'a', profiles: { a: {}, b: {} } }, FILE), 'b').name).toBe('b')
    expect(pickProfile(parseProfiles({ default: 'a', profiles: { a: {}, b: {} } }, FILE)).name).toBe('a')
    expect(pickProfile(parseProfiles({ profiles: { only: {} } }, FILE)).name).toBe('only')
  })

  test('several profiles and no default, or an unknown name: an error listing them', () => {
    expect(() => pickProfile(two)).toThrow('no default profile; pass --profile <name> (a, b)')
    expect(() => pickProfile(two, 'c')).toThrow('no profile "c" (have: a, b)')
  })
})

describe('requireProfile', () => {
  test('picks like pickProfile; no profiles file is an error that says to create one', () => {
    expect(requireProfile(parseProfiles({ profiles: { a: {}, b: {} } }, FILE), 'b', FILE).name).toBe('b')
    expect(() => requireProfile(null, undefined, FILE, null)).toThrow(`no profiles file at ${FILE}: sessions and the board take their GitHub token from a profile`)
    expect(() => requireProfile(null, undefined, FILE, 'profiles are still in /old')).toThrow('profiles are still in /old')
  })
})

describe('takeProfileFlag', () => {
  test('takes --profile in either form and leaves the rest for claude', () => {
    expect(takeProfileFlag(['--model', 'm', '--profile', 'work', '--no-devb'])).toEqual({ profile: 'work', args: ['--model', 'm', '--no-devb'] })
    expect(takeProfileFlag(['--profile=work'])).toEqual({ profile: 'work', args: [] })
    expect(takeProfileFlag(['--model', 'm'])).toEqual({ profile: undefined, args: ['--model', 'm'] })
  })

  test('a missing name is an error', () => {
    expect(() => takeProfileFlag(['--profile'])).toThrow('--profile needs a profile name')
    expect(() => takeProfileFlag(['--profile', '--model'])).toThrow('--profile needs a profile name')
  })
})

describe('movedProfiles', () => {
  test('names the old folder and the move when profiles are still there, else null', () => {
    expect(movedProfiles({}, '/h', () => false)).toBeNull()
    expect(movedProfiles({}, '/h', (p) => p === '/h/.config/devboard/profiles.json')).toBe('profiles are still in /h/.config/devboard; devboard reads /h/.devboard now, so move them: mkdir -p /h/.devboard/plans && mv -n /h/.config/devboard/* /h/.devboard/')
  })
})
