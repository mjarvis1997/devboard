import { describe, expect, test } from 'bun:test'
import { devboardHome } from './home'

describe('devboardHome', () => {
  test('~/.devboard, or DEVBOARD_HOME when set', () => {
    expect(devboardHome({}, '/h')).toBe('/h/.devboard')
    expect(devboardHome({ DEVBOARD_HOME: '' }, '/h')).toBe('/h/.devboard')
    expect(devboardHome({ DEVBOARD_HOME: '/x' }, '/h')).toBe('/x')
  })
})
