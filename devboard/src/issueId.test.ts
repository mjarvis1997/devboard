import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { isIssueId, issueHash, issueRef } from './issueId'

describe('isIssueId', () => {
  test.each(['38', '1', 'ENG-45', 'proj_x-7', 'eng-1'])('accepts %p', (s) => {
    expect(isIssueId(s)).toBe(true)
  })

  test.each(['', '0', '038', '-1', 'ENG', 'ENG-', 'a.b-1', 'ENG-45:x', 'ENG/1-2', '1/2', '_x-1', '1-2'])('rejects %p', (s) => {
    expect(isIssueId(s)).toBe(false)
  })

  test('rejects non-strings', () => {
    expect(isIssueId(38)).toBe(false)
    expect(isIssueId(null)).toBe(false)
  })
})

test('issueRef', () => {
  expect(issueRef('38')).toBe('#38')
  expect(issueRef('ENG-45')).toBe('ENG-45')
})

test('issueHash', () => {
  expect(issueHash('38')).toBe(38)
  expect(issueHash('ENG-45')).toBe(issueHash('ENG-45'))
  expect(issueHash('ENG-45')).not.toBe(issueHash('ENG-46'))
  expect(Number.isInteger(issueHash('ENG-45'))).toBe(true)
})

test('the launch script checks the same shape', () => {
  const script = readFileSync(new URL('../bin/devboard-launch.sh', import.meta.url), 'utf8')
  const shell = new RegExp(/\[\[ \$2 =~ (\S+) \]\]/.exec(script)![1])
  for (const s of ['38', 'ENG-45', 'proj_x-7', '0', '038', 'ENG', 'a.b-1', 'ENG-45:x', '1/2']) expect(shell.test(s)).toBe(isIssueId(s))
})
