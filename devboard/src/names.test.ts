import { expect, test } from 'bun:test'
import { parseSessionName, sessionName } from './names'

test('names round-trip under any prefix, and other names are not ours', () => {
  expect(sessionName('dev', 'plan', 42)).toBe('dev-plan-42')
  expect(parseSessionName('dev', 'dev-plan-42')).toEqual({ verb: 'plan', issue: 42 })
  expect(parseSessionName('dev', 'dev-promote-1')).toEqual({ verb: null, issue: null })
  expect(parseSessionName('dev', 'af-plan-42')).toEqual({ verb: null, issue: null })
  expect(parseSessionName('dev', 'dev-deploy-1')).toEqual({ verb: null, issue: null })
})
