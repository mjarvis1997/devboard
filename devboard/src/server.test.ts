import { describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { allowedAddress, freeTarget, isLoopback, planResponse, target } from './server'

describe('allowedAddress', () => {
  test('loopback and tailnet only', () => {
    for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '100.64.0.1', '100.101.2.3', '100.127.255.255', 'fd7a:115c:a1e0::1']) {
      expect(allowedAddress(a)).toBe(true)
    }
    for (const a of ['192.168.1.5', '10.0.0.2', '100.63.0.1', '100.128.0.1', '::ffff:192.168.1.5', 'fe80::1', undefined]) {
      expect(allowedAddress(a)).toBe(false)
    }
  })
})

describe('isLoopback', () => {
  test('this machine only, not the tailnet', () => {
    for (const a of ['127.0.0.1', '::ffff:127.0.0.1', '::1']) expect(isLoopback(a)).toBe(true)
    for (const a of ['100.64.0.1', '::ffff:100.101.2.3', '192.168.1.5', undefined]) expect(isLoopback(a)).toBe(false)
  })
})

describe('target', () => {
  test('a known verb and an issue', () => {
    expect(target('refine', 144)).toEqual({ verb: 'refine', issue: '144' })
    expect(target('refine', '144')).toEqual({ verb: 'refine', issue: '144' })
    expect(target('plan', 'ENG-45')).toEqual({ verb: 'plan', issue: 'ENG-45' })
    expect(target('review', 56)).toEqual({ verb: 'review', issue: '56' })
    expect(target('plan', 0)).toBeNull()
    expect(target('plan', '../x')).toBeNull()
    expect(target('plan', undefined)).toBeNull()
    expect(target('scout', 5)).toBeNull()
    expect(target('promote', 51)).toBeNull()
    expect(target('deploy', 1)).toBeNull()
  })
})

describe('freeTarget', () => {
  test("a stop of a free session takes its number; anything else is not one", () => {
    expect(freeTarget('session', 3)).toBe('3')
    expect(freeTarget('session', '3')).toBe('3')
    expect(freeTarget('session', '03')).toBeNull()
    expect(freeTarget('session', 'ENG-3')).toBeNull()
    expect(freeTarget('session', undefined)).toBeNull()
    expect(freeTarget('plan', 3)).toBeNull()
    expect(target('session', 3)).toBeNull()
  })
})

describe('planResponse', () => {
  test("an issue's plan, 404 without one, 400 for a bad number", () => {
    const dir = mkdtempSync(join(tmpdir(), 'plans-'))
    try {
      writeFileSync(join(dir, 'issue-7.md'), '# P\n\n## Steps\n\n- [✅] [1. One](#step-1)\n- [ ] [2. Two](#step-2)\n')
      const ok = planResponse(dir, '7')
      expect(ok.status).toBe(200)
      expect(ok.body).toMatchObject({ steps: [{ title: 'One', done: true }, { title: 'Two', done: false }] })
      expect(planResponse(dir, '8')).toEqual({ status: 404, body: { error: 'no plan for #8 on this machine' } })
      expect(planResponse(dir, 'ENG-45')).toEqual({ status: 404, body: { error: 'no plan for ENG-45 on this machine' } })
      for (const p of ['0', 'x', '1.5']) expect(planResponse(dir, p).status).toBe(400)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
