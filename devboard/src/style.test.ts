import { describe, expect, test } from 'bun:test'
import { ansi, paintFor, plain } from './style'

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
