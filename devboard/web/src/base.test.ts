import { expect, test } from 'bun:test'
import { baseOf, routeOf } from './base'

test('baseOf: the first two segments, or nothing', () => {
  expect(baseOf('/o/r/')).toBe('/o/r')
  expect(baseOf('/o/r/plan/7')).toBe('/o/r')
  expect(baseOf('/local/x')).toBe('/local/x')
  expect(baseOf('/')).toBe('')
  expect(baseOf('/o')).toBe('')
})

test('routeOf: the board, the cat room, or an issue plan, below the prefix', () => {
  expect(routeOf('/o/r/')).toEqual({ page: 'board' })
  expect(routeOf('/o/r')).toEqual({ page: 'board' })
  expect(routeOf('/o/r/pets')).toEqual({ page: 'pets' })
  expect(routeOf('/o/r/plan/42/')).toEqual({ page: 'plan', issue: '42' })
  expect(routeOf('/o/r/plan/ENG-45')).toEqual({ page: 'plan', issue: 'ENG-45' })
  expect(routeOf('/o/r/plan/')).toEqual({ page: 'board' })
})
