import { describe, expect, test } from 'bun:test'
import { ansi, headline, hint, paintFor, plain, urlLines } from './style'

describe('paintFor', () => {
  test('is off for a stream that is not a terminal', () => {
    expect(paintFor({ isTTY: false }, {})).toBe(plain)
    expect(paintFor({}, {})).toBe(plain)
  })
  test('is off at a terminal with NO_COLOR set', () => {
    expect(paintFor({ isTTY: true }, { NO_COLOR: '1' })).toBe(plain)
  })
  test('is on at a terminal with NO_COLOR unset or empty', () => {
    expect(paintFor({ isTTY: true }, {})).toBe(ansi)
    expect(paintFor({ isTTY: true }, { NO_COLOR: '' })).toBe(ansi)
  })
})

describe('board layout', () => {
  test('the headline joins its parts with a dot, bold', () => {
    expect(headline(['devboard for /r', 'as dev', 'profile "work"'], plain)).toBe('devboard for /r · as dev · profile "work"')
    expect(headline(['a', 'b'], ansi)).toBe(ansi.bold('a · b'))
  })
  test('urlLines labels local and remote in one column, remote only with a base URL', () => {
    expect(urlLines(20000, 'https://box.example.ts.net', plain)).toEqual(['  local   http://localhost:20000', '  remote  https://box.example.ts.net:20000'])
    expect(urlLines(20001, null, plain)).toEqual(['  local   http://localhost:20001'])
    expect(urlLines(1, null, ansi)).toEqual([`  ${ansi.dim('local   ')}${ansi.cyan('http://localhost:1')}`])
  })
  test('a hint is indented and dim', () => {
    expect(hint('stop it', plain)).toBe('  stop it')
    expect(hint('stop it', ansi)).toBe(`  ${ansi.dim('stop it')}`)
  })
})
