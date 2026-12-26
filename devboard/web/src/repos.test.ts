import { expect, test } from 'bun:test'
import { othersAttention, rowStatus, type RepoRow } from './repos'

const row = (key: string, over: Partial<RepoRow> = {}): RepoRow => ({ key, name: key.split('/')[1], root: `/c/${key}`, state: 'up', attention: 0, ...over })

test('othersAttention: every repo but the current one', () => {
  expect(othersAttention([row('o/a', { attention: 2 }), row('o/b', { attention: 1 }), row('o/c', { attention: 3 })], 'o/a')).toBe(4)
  expect(othersAttention([row('o/a', { attention: 2 })], 'o/a')).toBe(0)
})

test('rowStatus: nothing when up, gone with its root, failed with its error', () => {
  expect(rowStatus(row('o/a'))).toBeNull()
  expect(rowStatus(row('o/a', { state: 'gone' }))).toEqual({ word: 'gone', title: '/c/o/a is gone' })
  expect(rowStatus(row('o/a', { state: 'failed', error: 'bad config' }))).toEqual({ word: 'failed', title: 'bad config' })
})
