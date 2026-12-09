import { describe, expect, test } from 'bun:test'
import { parseBoardOptions, planStatusOptions, type BoardOption, type StatusPlan } from './board'

const opt = (id: string, name: string, color = 'BLUE', description = ''): BoardOption => ({ id, name, color, description })

// Every input id is sent back exactly once, so no item loses its Status.
function expectIdsKept(current: BoardOption[], plan: StatusPlan) {
  const sent = plan.options.flatMap((o) => (o.id ? [o.id] : []))
  expect(sent).toEqual(current.map((o) => o.id))
}

describe('planStatusOptions', () => {
  test('the default template: renames to devboard names, keeps Done, adds nothing', () => {
    const current = [opt('a', 'Backlog', 'GREEN', 'not started'), opt('b', 'Ready'), opt('c', 'In progress'), opt('d', 'In review'), opt('e', 'Done', 'PURPLE')]
    const plan = planStatusOptions(current)
    expect(plan.changes).toBe(true)
    expect(plan.rows).toEqual([
      { from: 'Backlog', to: 'Backlog', action: 'keep' },
      { from: 'Ready', to: 'To Do', action: 'rename' },
      { from: 'In progress', to: 'In Progress', action: 'rename' },
      { from: 'In review', to: 'In Review', action: 'rename' },
      { from: 'Done', to: 'Done', action: 'keep' },
    ])
    expect(plan.options[0]).toEqual({ id: 'a', name: 'Backlog', color: 'GREEN', description: 'not started' })
    expect(plan.options[4]).toEqual({ id: 'e', name: 'Done', color: 'PURPLE', description: '' })
    expectIdsKept(current, plan)
  })

  test('already set up: no changes, options unchanged', () => {
    const current = [opt('a', 'Backlog'), opt('b', 'To Do'), opt('c', 'In Progress'), opt('d', 'In Review'), opt('e', 'Done')]
    const plan = planStatusOptions(current)
    expect(plan.changes).toBe(false)
    expect(plan.options).toEqual(current)
  })

  test('an empty or unrelated board: required names added after the kept ones', () => {
    expect(planStatusOptions([]).options.map((o) => o.name)).toEqual(['Backlog', 'To Do', 'In Progress', 'In Review'])
    const current = [opt('x', 'Icebox'), opt('y', 'Shipped')]
    const plan = planStatusOptions(current)
    expect(plan.rows.map((r) => [r.from, r.to, r.action])).toEqual([
      ['Icebox', 'Icebox', 'keep'],
      ['Shipped', 'Shipped', 'keep'],
      [null, 'Backlog', 'add'],
      [null, 'To Do', 'add'],
      [null, 'In Progress', 'add'],
      [null, 'In Review', 'add'],
    ])
    expect(plan.options[2]).toEqual({ name: 'Backlog', color: 'GRAY', description: '' })
    expectIdsKept(current, plan)
  })

  test('an exact name wins over a synonym, which is left alone', () => {
    const current = [opt('a', 'Ready'), opt('b', 'To Do'), opt('c', 'Backlog'), opt('d', 'In Progress'), opt('e', 'In Review')]
    const plan = planStatusOptions(current)
    expect(plan.changes).toBe(false)
    expect(plan.options[0]).toEqual({ id: 'a', name: 'Ready', color: 'BLUE', description: '' })
    expectIdsKept(current, plan)
  })

  test('a case-insensitive match wins over a synonym; each option is claimed once', () => {
    const current = [opt('a', 'Todo'), opt('b', 'to do'), opt('c', 'doing'), opt('d', 'IN PROGRESS')]
    const plan = planStatusOptions(current)
    expect(plan.options.map((o) => o.name)).toEqual(['Todo', 'To Do', 'doing', 'In Progress', 'Backlog', 'In Review'])
    expectIdsKept(current, plan)
  })
})

describe('parseBoardOptions', () => {
  test('a bare array; a missing description is empty', () => {
    expect(parseBoardOptions('[{"id":"a","name":"Ready","color":"BLUE"}]')).toEqual([opt('a', 'Ready')])
  })
  test('anything else is null', () => {
    for (const s of ['', 'nope', '{}', '[1]', '[{"name":"x","color":"RED"}]', '[{"id":"a","name":"x"}]', '[{"id":"a","name":"x","color":"RED","description":3}]']) {
      expect(parseBoardOptions(s)).toBeNull()
    }
  })
})
