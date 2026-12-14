import { describe, expect, test } from 'bun:test'
import { appLink } from './appLink'

describe('appLink', () => {
  test('a claude.ai link opens the desktop app on a computer, and the https link on a phone', () => {
    expect(appLink('https://claude.ai/code/session_1', false)).toEqual({ href: 'claude://claude.ai/code/session_1' })
    expect(appLink('https://claude.ai/code/session_1', true)).toEqual({ href: 'https://claude.ai/code/session_1', target: '_blank', rel: 'noreferrer' })
  })

  test("another app's link always opens in a new tab", () => {
    const url = 'https://antigravity.google.com/r/e344e2bf-706b-4163-bc62-ba129396c061-v2'
    expect(appLink(url, false)).toEqual({ href: url, target: '_blank', rel: 'noreferrer' })
    expect(appLink(url, true)).toEqual({ href: url, target: '_blank', rel: 'noreferrer' })
  })
})
