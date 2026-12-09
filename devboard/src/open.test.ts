import { describe, expect, test } from 'bun:test'
import { OPEN_POLL_MS, OPEN_WAIT_MS, openCommand, openFlag, openUnlessPage, overSsh } from './open'

describe('overSsh', () => {
  test('any one of the SSH variables', () => {
    for (const name of ['SSH_CONNECTION', 'SSH_CLIENT', 'SSH_TTY']) {
      expect(overSsh({ [name]: 'x' })).toBe(true)
    }
  })

  test('none, or empty values', () => {
    expect(overSsh({})).toBe(false)
    expect(overSsh({ SSH_CONNECTION: '', SSH_CLIENT: '', SSH_TTY: '' })).toBe(false)
  })
})

describe('openFlag', () => {
  test('an existing value wins either way', () => {
    expect(openFlag({ DEVBOARD_OPEN: '1', SSH_CONNECTION: 'x' })).toBe('1')
    expect(openFlag({ DEVBOARD_OPEN: '0' })).toBe('0')
  })

  test('off over SSH, on otherwise', () => {
    expect(openFlag({ SSH_TTY: '/dev/ttys001' })).toBe('0')
    expect(openFlag({})).toBe('1')
    expect(openFlag({ DEVBOARD_OPEN: 'yes' })).toBe('1')
  })
})

describe('openCommand', () => {
  const url = 'http://localhost:4300'

  test('open on macOS', () => {
    expect(openCommand(url, 'darwin', () => false)).toEqual(['open', url])
  })

  test('xdg-open elsewhere, when it is on PATH', () => {
    expect(openCommand(url, 'linux', (c) => c === 'xdg-open')).toEqual(['xdg-open', url])
    expect(openCommand(url, 'linux', () => false)).toBeNull()
  })
})

describe('openUnlessPage', () => {
  // seenAt: the elapsed time from which a page counts as seen, or null for never.
  async function run(seenAt: number | null) {
    let slept = 0
    let opened = 0
    await openUnlessPage({
      pageSeen: () => seenAt !== null && slept >= seenAt,
      open: async () => {
        opened++
      },
      sleep: async (ms) => {
        slept += ms
      },
    })
    return { slept, opened }
  }

  test('opens once when no page is ever seen, after the whole wait', async () => {
    expect(await run(null)).toEqual({ slept: OPEN_WAIT_MS, opened: 1 })
  })

  test('does not open when a page is there at the start', async () => {
    expect(await run(0)).toEqual({ slept: 0, opened: 0 })
  })

  test('does not open when a page connects partway through', async () => {
    expect(await run(4 * OPEN_POLL_MS)).toEqual({ slept: 4 * OPEN_POLL_MS, opened: 0 })
  })

  test('a page connecting on the last poll still counts', async () => {
    expect(await run(OPEN_WAIT_MS)).toEqual({ slept: OPEN_WAIT_MS, opened: 0 })
  })
})
