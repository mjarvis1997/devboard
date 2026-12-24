import { describe, expect, test } from 'bun:test'
import { defaultRunnerOf, movedProfiles, parseProfiles, pickProfile, profilesFile, requireProfile, profileRunners, runnerByName, runnerForStage, takeProfileFlag } from './profiles'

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
      { default: 'personal', profiles: { personal: { envFile: 'personal.env', secrets: 'op', runners: { claude: { type: 'claude', args: ['--model', 'm'] } } }, work: { envFile: '~/w.env' }, abs: { envFile: '/a.env' }, bare: {} } },
      FILE,
      '/h',
    )
    expect(p.default).toBe('personal')
    expect(p.profiles.personal).toEqual({ name: 'personal', envFile: '/h/.devboard/personal.env', secrets: 'op', runners: { claude: { type: 'claude', args: ['--model', 'm'] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const })
    expect(p.profiles.work).toEqual({ name: 'work', envFile: '/h/w.env', secrets: 'none', runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {}, autoReview: 'off' as const })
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

  test('an old claudeArgs is an error with its replacement', () => {
    expect(() => parseProfiles({ profiles: { a: { claudeArgs: ['--model', 'm'] } } }, FILE)).toThrow(
      'profiles.a.claudeArgs is no longer read: replace it with "runners": { "claude": { "type": "claude", "args": ["--model","m"] } }',
    )
  })

  test('runners: a default and a stage map', () => {
    const p = parseProfiles(
      { profiles: { a: { runners: { claude: { type: 'claude', args: ['--model', 'm'] }, quick: { type: 'claude', args: ['--effort', 'low'] } }, defaultRunner: 'claude', stages: { serve: 'quick' } } } },
      FILE,
    ).profiles.a
    expect(p.stages).toEqual({ serve: 'quick' })
    expect(defaultRunnerOf(p)).toEqual({ name: 'claude', type: 'claude', args: ['--model', 'm'] })
    expect(runnerForStage(p, 'serve')).toEqual({ name: 'quick', type: 'claude', args: ['--effort', 'low'] })
    expect(runnerForStage(p, 'work')).toEqual({ name: 'claude', type: 'claude', args: ['--model', 'm'] })
    expect(runnerForStage(null, 'plan')).toEqual({ name: 'claude', type: 'claude', args: [] })
  })

  test('runners by name, for a free session', () => {
    const p = parseProfiles({ profiles: { a: { runners: { claude: { type: 'claude' }, agy: { type: 'antigravity', args: ['--x'] } }, defaultRunner: 'agy' } } }, FILE).profiles.a
    expect(runnerByName(p, 'claude')).toEqual({ name: 'claude', type: 'claude', args: [] })
    expect(runnerByName(p, 'agy')).toEqual({ name: 'agy', type: 'antigravity', args: ['--x'] })
    expect(runnerByName(p, 'nope')).toBeNull()
    expect(runnerByName(p, 'toString')).toBeNull()
    expect(runnerByName(null, 'claude')).toEqual({ name: 'claude', type: 'claude', args: [] })
    expect(runnerByName(null, 'agy')).toBeNull()
    expect(profileRunners(p)).toEqual({ names: ['claude', 'agy'], default: 'agy' })
    expect(profileRunners(null)).toEqual({ names: ['claude'], default: 'claude' })
  })

  test('an antigravity runner as the default and for a stage', () => {
    const p = parseProfiles({ profiles: { a: { runners: { claude: { type: 'claude' }, agy: { type: 'antigravity', args: ['--mode', 'accept-edits'] } }, defaultRunner: 'agy', stages: { refine: 'agy', work: 'claude' } } } }, FILE).profiles.a
    expect(defaultRunnerOf(p)).toEqual({ name: 'agy', type: 'antigravity', args: ['--mode', 'accept-edits'] })
    expect(runnerForStage(p, 'refine').type).toBe('antigravity')
    expect(runnerForStage(p, 'work').type).toBe('claude')
  })

  test('a review stage on another runner, and autoReview', () => {
    const p = parseProfiles({ profiles: { a: { runners: { claude: { type: 'claude' }, agy: { type: 'antigravity' } }, defaultRunner: 'claude', stages: { review: 'agy' }, autoReview: 'once' } } }, FILE).profiles.a
    expect(runnerForStage(p, 'review').type).toBe('antigravity')
    expect(p.autoReview).toBe('once')
    expect(parseProfiles({ profiles: { a: { autoReview: 'always' } } }, FILE).profiles.a.autoReview).toBe('always')
    expect(parseProfiles({ profiles: { a: {} } }, FILE).profiles.a.autoReview).toBe('off')
    expect(() => parseProfiles({ profiles: { a: { autoReview: true } } }, FILE)).toThrow('profiles.a.autoReview must be one of "off", "once", "always"')
    expect(() => parseProfiles({ profiles: { a: { autoreview: 'once' } } }, FILE)).toThrow('unknown key profiles.a.autoreview')
  })

  test('the only runner is the default without defaultRunner', () => {
    expect(parseProfiles({ profiles: { a: { runners: { mine: { type: 'claude' } } } } }, FILE).profiles.a.defaultRunner).toBe('mine')
  })

  test('rejects an unknown runner type, a missing or unknown default, and an unknown stage or runner in stages', () => {
    const two = { x: { type: 'claude' }, y: { type: 'claude' } }
    expect(() => parseProfiles({ profiles: { a: { runners: { x: { type: 'codex' } } } } }, FILE)).toThrow('profiles.a.runners.x.type must be one of claude, antigravity')
    expect(() => parseProfiles({ profiles: { a: { runners: { x: { type: 'claude', model: 'm' } } } } }, FILE)).toThrow('unknown key profiles.a.runners.x.model')
    expect(() => parseProfiles({ profiles: { a: { runners: {} } } }, FILE)).toThrow('at least one runner')
    expect(() => parseProfiles({ profiles: { a: { runners: two } } }, FILE)).toThrow('defaultRunner is needed')
    expect(() => parseProfiles({ profiles: { a: { runners: two, defaultRunner: 'z' } } }, FILE)).toThrow('defaultRunner must name one of the runners')
    expect(() => parseProfiles({ profiles: { a: { runners: two, defaultRunner: 'x', stages: { scout: 'y' } } } }, FILE)).toThrow('unknown stage profiles.a.stages.scout')
    expect(() => parseProfiles({ profiles: { a: { runners: two, defaultRunner: 'x', stages: { plan: 'z' } } } }, FILE)).toThrow('profiles.a.stages.plan must name one of the runners')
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
