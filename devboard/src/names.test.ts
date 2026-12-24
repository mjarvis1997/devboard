import { expect, test } from 'bun:test'
import { freeSessionName, nextFreeNumber, parseFreeSession, parseSessionName, sessionName } from './names'

test('names round-trip under any prefix, and other names are not ours', () => {
  expect(sessionName('dev', 'plan', '42')).toBe('dev-plan-42')
  expect(parseSessionName('dev', 'dev-plan-42')).toEqual({ verb: 'plan', issue: '42' })
  expect(sessionName('db', 'plan', 'ENG-45')).toBe('db-plan-ENG-45')
  expect(parseSessionName('db', 'db-plan-ENG-45')).toEqual({ verb: 'plan', issue: 'ENG-45' })
  expect(parseSessionName('db', 'db-plan-042')).toEqual({ verb: null, issue: null })
  expect(parseSessionName('dev', 'dev-review-42')).toEqual({ verb: 'review', issue: '42' })
  expect(parseSessionName('dev', 'dev-promote-1')).toEqual({ verb: null, issue: null })
  expect(parseSessionName('dev', 'af-plan-42')).toEqual({ verb: null, issue: null })
  expect(parseSessionName('dev', 'dev-deploy-1')).toEqual({ verb: null, issue: null })
})

test('a free session is <prefix>-session-<n>, with no issue', () => {
  expect(freeSessionName('dev', '3')).toBe('dev-session-3')
  expect(parseFreeSession('dev', 'dev-session-3')).toBe('3')
  expect(parseFreeSession('dev', 'dev-session-03')).toBeNull()
  expect(parseFreeSession('dev', 'dev-plan-3')).toBeNull()
  expect(parseFreeSession('dev', 'af-session-3')).toBeNull()
  expect(parseSessionName('dev', 'dev-session-3')).toEqual({ verb: 'session', issue: null })
})

test('the next free number skips every name taken', () => {
  expect(nextFreeNumber('dev', [])).toBe('1')
  expect(nextFreeNumber('dev', ['dev-session-1', 'dev-session-3', 'dev-plan-2'])).toBe('2')
  expect(nextFreeNumber('dev', ['dev-session-1', 'dev-session-2'])).toBe('3')
})
