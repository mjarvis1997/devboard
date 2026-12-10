import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parsePlan, planFile, plansDir, readPlan, repoKey } from './plans'
import { APPROACH_MARKER } from './traces'

describe('repoKey', () => {
  test('every GitHub remote form gives <owner>/<repo>', () => {
    for (const url of [
      'https://github.com/o/r',
      'https://github.com/o/r.git',
      'https://x-access-token@github.com/o/r.git',
      'git@github.com:o/r.git',
      'git@github.com:o/r',
      'ssh://git@github.com/o/r.git',
    ]) {
      expect(repoKey(url, '/x/checkout')).toBe('o/r')
    }
  })
  test('no origin, or not GitHub: local/<checkout name>', () => {
    expect(repoKey(null, '/x/checkout')).toBe('local/checkout')
    expect(repoKey('https://gitlab.com/o/r.git', '/x/checkout')).toBe('local/checkout')
  })
})

describe('plansDir', () => {
  const origin = () => 'git@github.com:o/r.git'
  test('under XDG_DATA_HOME when set, else ~/.local/share', () => {
    expect(plansDir('/x/c', { XDG_DATA_HOME: '/data' }, '/home/me', origin)).toBe('/data/devboard/plans/o/r')
    expect(plansDir('/x/c', {}, '/home/me', origin)).toBe('/home/me/.local/share/devboard/plans/o/r')
    expect(plansDir('/x/c', { XDG_DATA_HOME: '' }, '/home/me', () => null)).toBe('/home/me/.local/share/devboard/plans/local/c')
  })
  test('planFile names issue-<n>.md', () => {
    expect(planFile('/d', 7)).toBe('/d/issue-7.md')
  })
})

const PLAN = `# A plan

## Context

- [x] not a step: outside ## Steps

## Steps

- [✅] [1. Plan store](#step-1)
- [x] [2. Stages](#step-2)
- [X] 3. Page
- [ ] [4. Skills, docs](#step-4)

## Step 1: Plan store

- [ ] a task, not a step
`

describe('parsePlan', () => {
  test('CRLF line endings read the same', () => {
    expect(parsePlan(PLAN.replace(/\n/g, '\r\n'))).toEqual(parsePlan(PLAN))
  })

  test('reads the checklist under ## Steps only, with link text and no number as the title', () => {
    expect(parsePlan(PLAN)).toEqual({
      steps: [
        { title: 'Plan store', done: true },
        { title: 'Stages', done: true },
        { title: 'Page', done: true },
        { title: 'Skills, docs', done: false },
      ],
      approachChoice: false,
    })
  })
  test('the approach marker anywhere sets approachChoice; no Steps heading, no steps', () => {
    expect(parsePlan(`# p\n\n## Decisions\n\n${APPROACH_MARKER}: A or B.\n`)).toEqual({ steps: [], approachChoice: true })
  })
})

describe('readPlan', () => {
  let dir = ''
  afterEach(() => rmSync(dir, { recursive: true, force: true }))
  test('null when missing; else the markdown, mtime, and summary', () => {
    dir = mkdtempSync(join(tmpdir(), 'plans-'))
    expect(readPlan(dir, 3)).toBeNull()
    writeFileSync(planFile(dir, 3), PLAN)
    const p = readPlan(dir, 3)!
    expect(p.markdown).toBe(PLAN)
    expect(Number.isNaN(Date.parse(p.updatedAt))).toBe(false)
    expect(p.summary.steps).toHaveLength(4)
  })
})
