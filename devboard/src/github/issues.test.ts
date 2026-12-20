import { describe, expect, test } from 'bun:test'
import { HostError } from '../hosts'
import { GitHubClient } from './gh'
import { GitHubIssueTracker } from './issues'

// Records gh calls; `replies` answers by the first two arguments.
function tracker(replies: Record<string, string> = {}, project: string | null = 'Board') {
  const calls: string[][] = []
  const client = new GitHubClient(async (args) => {
    calls.push(args)
    return replies[args.slice(0, 2).join(' ')] ?? ''
  })
  return { t: new GitHubIssueTracker({ kind: 'github', ...(project ? { project } : {}) }, client), calls }
}

describe('GitHubIssueTracker', () => {
  test('supports every action', () => {
    expect([...tracker().t.actions]).toEqual(['move', 'comment', 'assign', 'create', 'edit', 'close', 'labels'])
  })

  test('with no project board: no move, no state, and doctor skips the board', async () => {
    const { t, calls } = tracker({}, null)
    expect(t.actions.has('move')).toBe(false)
    expect(await t.state('7')).toBeNull()
    expect(t.move('7', { field: 'Status', option: 'Done' })).rejects.toMatchObject({ reason: 'unsupported' })
    const ctx = { env: {}, run: async () => ({ code: 0, stdout: '' }), branchPrefix: 'claude/', committer: () => [], notAuthenticated: '', moves: [] }
    expect(await t.doctor(ctx, { login: 'dev', repo: 'o/r' })).toEqual([{ name: 'project board', status: 'skip', detail: 'none set up (issues.project); devboard init sets one' }])
    expect(calls).toEqual([])
  })

  test('create parses the number from the URL gh prints', async () => {
    const { t, calls } = tracker({ 'issue create': 'Creating issue in o/r\n\nhttps://github.com/o/r/issues/12\n' })
    expect(await t.create({ title: 'T', body: 'B' })).toEqual({ id: '12', url: 'https://github.com/o/r/issues/12' })
    expect(calls).toEqual([['issue', 'create', '--title', 'T', '--body', 'B']])
  })

  test('close maps the reason to gh\'s wording', async () => {
    const { t, calls } = tracker()
    await t.close('7', 'completed')
    await t.close('7', 'not-planned')
    expect(calls.map((c) => c.at(-1))).toEqual(['completed', 'not planned'])
  })

  test('comment and assign', async () => {
    const { t, calls } = tracker()
    await t.comment('7', 'Ready.')
    await t.assign('7', 'dev')
    expect(calls).toEqual([['issue', 'comment', '7', '--body', 'Ready.'], ['issue', 'edit', '7', '--add-assignee', 'dev']])
  })

  test('move adds the issue to the board and sets the option', async () => {
    const { t, calls } = tracker({
      'repo view': 'o\n',
      'project list': JSON.stringify({ projects: [{ title: 'Board', number: 3, id: 'P' }] }),
      'project field-list': JSON.stringify({ fields: [{ id: 'F', name: 'Status', options: [{ id: 'O', name: 'To Do' }] }] }),
      'issue view': 'https://github.com/o/r/issues/7\n',
      'project item-add': JSON.stringify({ id: 'I' }),
    })
    await t.move('7', { field: 'Status', option: 'To Do' })
    expect(calls.slice(-2)).toEqual([
      ['project', 'item-add', '3', '--owner', 'o', '--url', 'https://github.com/o/r/issues/7', '--format', 'json'],
      ['project', 'item-edit', '--id', 'I', '--project-id', 'P', '--field-id', 'F', '--single-select-option-id', 'O'],
    ])
  })

  test('states lists each single-select field and its options', async () => {
    const { t } = tracker({
      'repo view': 'o\n',
      'project list': JSON.stringify({ projects: [{ title: 'Board', number: 3, id: 'P' }] }),
      'project field-list': JSON.stringify({
        fields: [
          { id: 'T', name: 'Title' },
          { id: 'F', name: 'Status', options: [{ id: 'A', name: 'Todo' }, { id: 'B', name: 'Done' }] },
          { id: 'G', name: 'Size', options: [{ id: 'S', name: 'S' }] },
        ],
      }),
    })
    expect(await t.states()).toEqual({ Status: ['Todo', 'Done'], Size: ['S'] })
  })

  test('a missing board is a not-found HostError', async () => {
    const { t } = tracker({ 'repo view': 'o\n', 'project list': JSON.stringify({ projects: [] }) })
    for (const call of [t.move('7', { field: 'Status', option: 'To Do' }), t.states()]) {
      const e = await call.catch((e) => e)
      expect(e).toBeInstanceOf(HostError)
      expect(e.reason).toBe('not-found')
    }
  })

  test('state reads the configured board', async () => {
    const projectItems = [{ title: 'other', status: { name: 'Done' } }, { title: 'Board', status: { name: 'In Review' } }]
    expect(await tracker({ 'issue view': JSON.stringify({ projectItems }) }).t.state('7')).toBe('In Review')
    expect(await tracker({ 'issue view': JSON.stringify({ projectItems: [] }) }).t.state('7')).toBeNull()
  })
})
