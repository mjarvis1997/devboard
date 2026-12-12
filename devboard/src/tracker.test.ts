import { describe, expect, test } from 'bun:test'
import { ConfigError } from './config'
import { KINDS } from './kinds'
import { parseTracker, runMoment, type TrackerDeps } from './tracker'

describe('parseTracker', () => {
  test('missing is empty; move.field defaults to Status', () => {
    expect(parseTracker(undefined)).toEqual({})
    expect(parseTracker({ 'plan-started': [{ move: { option: 'In Progress' } }, { assign: 'me' }], 'work-ready': [{ comment: 'Ready for review.' }] })).toEqual({
      'plan-started': [{ move: { field: 'Status', option: 'In Progress' } }, { assign: 'me' }],
      'work-ready': [{ comment: 'Ready for review.' }],
    })
  })

  test('errors name the place', () => {
    const bad: [unknown, string][] = [
      [[], 'tracker must be an object'],
      [{ done: [] }, 'tracker has unknown moment done'],
      [{ filed: {} }, 'tracker.filed must be an array'],
      [{ filed: [{ label: 'x' }] }, 'tracker.filed[0] has unknown action label'],
      [{ filed: [{ comment: 'a', assign: 'b' }] }, 'tracker.filed[0] must be an object with one of'],
      [{ filed: [{ move: { option: 'A', project: 'p' } }] }, 'tracker.filed[0].move has unknown key project'],
      [{ filed: [{ move: { field: 'Status' } }] }, 'tracker.filed[0].move.option must be a non-empty string'],
      [{ filed: [{ move: { field: '', option: 'A' } }] }, 'tracker.filed[0].move.field must be'],
      [{ refined: [{ assign: 'me' }, { comment: '' }] }, 'tracker.refined[1].comment must be'],
    ]
    for (const [raw, message] of bad) {
      expect(() => parseTracker(raw)).toThrow(ConfigError)
      expect(() => parseTracker(raw)).toThrow(message)
    }
  })

  test("an action the tracker kind doesn't support is an error naming the moment and the kind", () => {
    const raw = { 'plan-started': [{ comment: 'x' }, { move: { option: 'In Progress' } }] }
    expect(() => parseTracker(raw, 'devboard.json', 'test', ['comment'])).toThrow('devboard.json: tracker.plan-started[1]: move is not supported by the test tracker')
    expect(parseTracker({ filed: [{ comment: 'x' }] }, 'devboard.json', 'test', ['comment'])).toEqual({ filed: [{ comment: 'x' }] })
  })

  test('CLI-only actions are never moment actions, even when the kind supports them', () => {
    for (const key of ['create', 'edit', 'close', 'labels']) {
      expect(() => parseTracker({ filed: [{ [key]: 'x' }] }, 'devboard.json', 'github', KINDS.issues.github.actions)).toThrow(`tracker.filed[0] has unknown action ${key}`)
    }
  })
})

describe('runMoment', () => {
  function deps(username?: string) {
    const calls: string[] = []
    const d: TrackerDeps = {
      move: async (n, field, option) => {
        if (option === 'Gone') throw new Error('no such option')
        calls.push(`move ${n} ${field} ${option}`)
      },
      comment: async (n, body) => { calls.push(`comment ${n} ${body}`) },
      assign: async (n, login) => { calls.push(`assign ${n} ${login}`) },
      username,
    }
    return { d, calls }
  }

  test('runs in order, and a failure does not stop the next action', async () => {
    const { d, calls } = deps('dev')
    const r = await runMoment('plan-started', '18', [{ move: { field: 'Status', option: 'Gone' } }, { move: { field: 'Status', option: 'In Progress' } }, { comment: 'hi' }, { assign: 'other' }], d)
    expect(r).toEqual([
      { ok: false, line: '#18 plan-started: Status → Gone failed: no such option' },
      { ok: true, line: '#18 plan-started: Status → In Progress' },
      { ok: true, line: '#18 plan-started: commented' },
      { ok: true, line: '#18 plan-started: assigned other' },
    ])
    expect(calls).toEqual(['move 18 Status In Progress', 'comment 18 hi', 'assign 18 other'])
  })

  test('me is $GITHUB_USERNAME, and an error when it is unset', async () => {
    const a = deps('mj')
    expect(await runMoment('work-started', '3', [{ assign: 'me' }], a.d)).toEqual([{ ok: true, line: '#3 work-started: assigned mj' }])
    const b = deps()
    const [r] = await runMoment('work-started', '3', [{ assign: 'me' }], b.d)
    expect(r.ok).toBe(false)
    expect(r.line).toContain('GITHUB_USERNAME')
    expect(b.calls).toEqual([])
  })
})
