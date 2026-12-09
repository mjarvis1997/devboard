import { describe, expect, test } from 'bun:test'
import { SHELL_INIT } from './shell'

describe('SHELL_INIT', () => {
  test('defines the helpers and parses in bash and zsh', () => {
    for (const fn of ['_rc', '_devboard', '_reset', '_check']) expect(SHELL_INIT).toContain(`${fn}()`)
    expect(SHELL_INIT).toContain('remote=${upstream%%/*}')
    for (const sh of ['bash', 'zsh'].filter((s) => Bun.which(s))) {
      const r = Bun.spawnSync([sh, '-n', '-c', SHELL_INIT], { stderr: 'pipe' })
      expect(r.stderr.toString()).toBe('')
      expect(r.exitCode).toBe(0)
    }
  })
})
