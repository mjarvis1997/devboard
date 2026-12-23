import { describe, expect, test } from 'bun:test'
import { defaultConfig, parseConfig } from './config'
import { doctor, formatResults, notStated, summary, type DoctorDeps } from './doctor'
import { ansi } from './style'
import { hostsFor } from './hosts'

const ENV = `GH_TOKEN=op://v/i/token
GIT_CONFIG_COUNT=3
GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf
GIT_CONFIG_VALUE_0=git@github.com:
GIT_CONFIG_KEY_1=credential.helper
GIT_CONFIG_VALUE_1=
GIT_CONFIG_KEY_2=credential.helper
GIT_CONFIG_VALUE_2=!gh auth git-credential
GIT_COMMITTER_EMAIL=42+bot@users.noreply.github.com
`
const FILES: Record<string, string> = {
  'docs/index.md': '---\nokf_version: "0.2"\n---\n# Docs\n',
  'bin/dev/dev-stack.sh': '#!/bin/sh',
}
const USER_FILES: Record<string, string> = {
  'settings.json': JSON.stringify({ enabledPlugins: { 'other@x': true } }),
}
const FIELDS = [{}, { name: 'Status', options: ['To Do', 'In Progress', 'In Review'].map((name) => ({ name })) }]
const graphql = (nodes: unknown[]) => JSON.stringify({ data: { node: { viewerCanUpdate: true, fields: { nodes } } } })
const GH: Record<string, string> = {
  '--version': 'gh version 2.60.1 (2024-10-30)\nhttps://github.com/cli/cli/releases/tag/v2.60.1\n',
  'api user': 'bot\n',
  'repo view': JSON.stringify({ owner: { login: 'o' }, name: 'r', viewerPermission: 'WRITE', deleteBranchOnMerge: true }),
  'api repos/o/r/rules/branches/main': JSON.stringify([{ type: 'pull_request', parameters: { required_approving_review_count: 1 } }]),
  'api repos/o/r/rules/branches/devboard-doctor-probe': JSON.stringify([{ type: 'update' }]),
  'project list': JSON.stringify({ projects: [{ title: 'Board', number: 3, id: 'P' }] }),
  'api graphql': graphql(FIELDS),
}

const PROFILE = { name: 'work', envFile: '/h/work.env', secrets: 'op' as const, runners: { claude: { type: 'claude', args: [] } }, defaultRunner: 'claude', stages: {} }

function deps(over: { files?: Record<string, string | null>; user?: Record<string, string | null>; gh?: Record<string, string | null>; env?: Record<string, string>; profile?: DoctorDeps['profile']; pluginDir?: string | null; old?: DoctorDeps['home']['old']; raw?: Record<string, unknown>; committed?: boolean; ignored?: boolean; listening?: boolean; owner?: string } = {}): DoctorDeps {
  const files = { ...FILES, ...over.files }
  const user = { ...USER_FILES, ...over.user }
  const gh = { ...GH, ...over.gh }
  return {
    root: '/r',
    profile: over.profile ?? { profile: PROFILE, text: ENV },
    env: { GITHUB_USERNAME: 'me', ...over.env },
    has: () => true,
    read: (p) => files[p] ?? null,
    readUser: (p) => user[p] ?? null,
    listening: async () => over.listening ?? false,
    port: { port: 20000, from: '/h/.devboard/settings.json', host: '0.0.0.0' },
    owner: () => (over.owner ? { name: 'x', port: 20000, pid: 1, root: over.owner } : null),
    home: { dir: '/h/.devboard', old: over.old ?? { config: null, plans: null } },
    pluginDir: over.pluginDir === undefined ? '/pkg/plugin' : over.pluginDir,
    configFile: { path: '/r/devboard.json', raw: over.raw ?? defaultConfig('Board'), committed: over.committed ?? true },
    hosts: hostsFor,
    run: async (cmd) => {
      if (cmd[0] === 'git') return { code: over.ignored === false ? 1 : 0, stdout: '' }
      if (cmd[0] === 'claude') return { code: 0, stdout: '{ "loggedIn": true }' }
      const reply = gh[cmd.slice(1, 3).join(' ')]
      return reply == null ? { code: 1, stdout: '' } : { code: 0, stdout: reply }
    },
  }
}

const c = parseConfig({ issues: { kind: 'github', project: 'Board' }, code: { kind: 'github' }, stations: { servers: { lockDir: '/l', up: 'bin/dev/dev-stack.sh up', down: 'bin/dev/dev-stack.sh down' } } })
const failing = async (d: DoctorDeps) => (await doctor(c, d)).filter((r) => r.status === 'fail').map((r) => r.name)

describe('doctor gh version', () => {
  const line = async (version: string | null) => (await doctor(c, deps({ gh: { '--version': version } }))).find((r) => r.name === 'gh version')

  test('fails below 2.48, with the fix', async () => {
    expect(await line('gh version 2.46.0 (2024-03-01)\n')).toMatchObject({ status: 'fail', detail: '2.46.0, below 2.48', fix: 'upgrade gh to 2.48 or later (brew upgrade gh)' })
  })

  test.each(['2.48.0', '2.60.1', '3.0.0'])('passes on %p', async (v) => {
    expect(await line(`gh version ${v} (2025-01-01)\n`)).toMatchObject({ status: 'ok', detail: v })
  })

  test('skips when gh --version cannot be read', async () => {
    expect((await line(null))?.status).toBe('skip')
  })
})

describe('doctor', () => {
  test('the worktrees ignore fix names the file that matches the config', async () => {
    const fix = async (committed: boolean) => (await doctor(c, deps({ committed, ignored: false }))).find((r) => r.name === '.devboard/worktrees/ ignored')?.fix
    expect(await fix(true)).toBe('add .devboard/worktrees/ to .gitignore')
    expect(await fix(false)).toBe('add .devboard/worktrees/ to .git/info/exclude')
  })

  test('a config still stating the old serve worktree prefix gets an info line', async () => {
    const withPrefix = (serveWorktreePrefix?: string) => parseConfig({ issues: { kind: 'github', project: 'Board' }, code: { kind: 'github' }, stations: { servers: { lockDir: '/l', up: 'bin/dev/dev-stack.sh up', down: 'bin/dev/dev-stack.sh down', ...(serveWorktreePrefix ? { serveWorktreePrefix } : {}) } } })
    const line = async (prefix?: string) => (await doctor(withPrefix(prefix), deps())).find((r) => r.name === 'serve worktree prefix')
    expect(await line('.claude/worktrees/serve-')).toMatchObject({ status: 'info', hint: 'devboard config set stations.servers.serveWorktreePrefix .devboard/worktrees/serve-' })
    expect(await line()).toBeUndefined()
    expect(await line('wt/serve-')).toBeUndefined()
  })

  test('a missing OKF bundle is an optional info line, for either config location', async () => {
    for (const committed of [true, false]) {
      const d = deps({ committed, files: { 'docs/index.md': null } })
      expect((await doctor(c, d)).find((r) => r.name === 'OKF docs bundle')).toMatchObject({ status: 'info', group: 'optional', hint: 'set up docs/ as an OKF bundle (plugin docs/okf.md)' })
      expect(await failing(d)).toEqual([])
    }
  })

  test('a main branch without an approving-review rule is an optional info line', async () => {
    const d = deps({ gh: { 'api repos/o/r/rules/branches/main': '[]' } })
    expect((await doctor(c, d)).find((r) => r.name === 'main ruleset')).toMatchObject({ status: 'info', group: 'optional' })
    expect(await failing(d)).toEqual([])
  })

  test('the bot-branches ruleset and delete-branch-on-merge are optional lines', async () => {
    const line = async (name: string, gh: Record<string, string | null>) => {
      const d = deps({ gh })
      expect(await failing(d)).toEqual([])
      return (await doctor(c, d)).find((r) => r.name === name)
    }
    expect(await line('bot-branches ruleset', {})).toMatchObject({ status: 'ok', group: 'optional', detail: 'only claude/* branches writable' })
    expect(await line('bot-branches ruleset', { 'api repos/o/r/rules/branches/devboard-doctor-probe': '[]' })).toMatchObject({ status: 'info', group: 'optional' })
    expect(await line('bot-branches ruleset', { 'api repos/o/r/rules/branches/devboard-doctor-probe': null })).toMatchObject({ status: 'info', group: 'optional' })
    expect(await line('delete branch on merge', {})).toMatchObject({ status: 'ok', group: 'optional' })
    const repo = (extra: object) => ({ 'repo view': JSON.stringify({ owner: { login: 'o' }, name: 'r', viewerPermission: 'WRITE', ...extra }) })
    expect(await line('delete branch on merge', repo({ deleteBranchOnMerge: false }))).toMatchObject({ status: 'info', detail: 'off', hint: 'a repo admin turns on Automatically delete head branches (repo-setup.md#5-github-repo-settings)' })
    expect(await line('delete branch on merge', repo({}))).toMatchObject({ status: 'info', detail: 'could not read the setting' })
  })

  test('the board holds every move target the tracker names', async () => {
    const lines = async (tracker: unknown, gh: Record<string, string> = {}) => {
      const config = parseConfig({ issues: { kind: 'github', project: 'Board' }, code: { kind: 'github' }, tracker })
      return (await doctor(config, deps({ gh }))).filter((r) => r.name === 'project board' || r.name.startsWith('tracker move'))
    }
    expect((await lines({})).map((r) => r.name)).toEqual(['project board'])
    const tracker = { 'work-started': [{ move: { option: 'In Progress' } }], 'work-ready': [{ move: { option: 'In Review' } }, { comment: 'Ready.' }] }
    expect(await lines(tracker)).toMatchObject([{ name: 'project board', status: 'ok' }, { name: 'tracker moves', status: 'ok', detail: '2 targets found' }])
    expect(await lines({ ...tracker, 'work-ready': [{ move: { option: 'Nope' } }] })).toMatchObject([
      { name: 'project board', status: 'ok' },
      { name: 'tracker move', status: 'fail', detail: 'no "Nope" option on Status (work-ready)', fix: 'add "Nope" to the board\'s Status field, or change tracker.work-ready' },
    ])
    expect((await lines({ filed: [{ move: { field: 'Stage', option: 'New' } }] }))[1]).toMatchObject({ status: 'fail', detail: 'no Stage field on the board (filed)' })
  })

  test('no servers station and no test DB give two info lines and no failure', async () => {
    const results = await doctor(parseConfig({ issues: { kind: 'github', project: 'Board' }, code: { kind: 'github' } }), deps())
    expect(results.filter((r) => r.name === 'dev servers' || r.name === 'test DB')).toMatchObject([
      { name: 'dev servers', status: 'info', group: 'optional' },
      { name: 'test DB', status: 'info', group: 'optional' },
    ])
    expect(results.filter((r) => r.status === 'fail')).toEqual([])
  })

  test('required results come before optional ones', async () => {
    const groups = (await doctor(c, deps())).map((r) => r.group)
    expect(groups.indexOf('optional')).toBeGreaterThan(0)
    expect(groups.slice(groups.indexOf('optional')).every((g) => g === 'optional')).toBe(true)
  })

  test('server scripts may be absolute paths outside the checkout', async () => {
    const abs = parseConfig({ issues: { kind: 'github', project: 'Board' }, code: { kind: 'github' }, stations: { servers: { lockDir: '/l', up: '/h/.devboard/repos/o/r/bin/dev-stack.sh up', down: '/h/.devboard/repos/o/r/bin/dev-stack.sh down' } } })
    expect((await doctor(abs, deps({ files: { '/h/.devboard/repos/o/r/bin/dev-stack.sh': '#!/bin/sh' } }))).filter((r) => r.status === 'fail')).toEqual([])
    expect((await doctor(abs, deps())).filter((r) => r.status === 'fail').map((r) => r.name)).toEqual(['servers: /h/.devboard/repos/o/r/bin/dev-stack.sh'])
  })

  test('a worktree setup script is checked only when the setting starts with a path', async () => {
    const withSetup = (worktreeSetup: string) => parseConfig({ ...defaultConfig('Board'), workflow: { ...(defaultConfig('Board').workflow as object), worktreeSetup } })
    const results = async (setup: string, files: Record<string, string> = {}) => (await doctor(withSetup(setup), deps({ files }))).filter((r) => r.name.startsWith('worktree setup'))
    expect(await results('bin/dev/worktree-setup.sh', { 'bin/dev/worktree-setup.sh': '#!/bin/sh' })).toEqual([{ name: 'worktree setup: bin/dev/worktree-setup.sh', status: 'ok', group: 'required', detail: undefined }])
    expect(await results('/h/bin/worktree-setup.sh; then bun install', { '/h/bin/worktree-setup.sh': '#!/bin/sh' })).toMatchObject([{ name: 'worktree setup: /h/bin/worktree-setup.sh', status: 'ok' }])
    expect(await results('/h/bin/worktree-setup.sh')).toMatchObject([{ status: 'fail', detail: 'missing' }])
    expect(await results("bun install at the worktree's root.")).toEqual([])
  })

  test('a fully set-up repo passes every check', async () => {
    expect(await failing(deps())).toEqual([])
  })

  test('each known gap fails with its own check', async () => {
    const old = ENV.replace('GIT_CONFIG_COUNT=3', 'GIT_CONFIG_COUNT=2').replace('GIT_CONFIG_VALUE_1=\n', 'GIT_CONFIG_VALUE_1=!gh auth git-credential\n')
    expect(await failing(deps({ profile: { profile: PROFILE, text: old } }))).toEqual(['env file: credential helpers'])
    const template = ENV.replace('op://v/i/token', 'op://<vault>/<item>/<field>')
    expect(await failing(deps({ profile: { profile: PROFILE, text: template } }))).toEqual(['env file: secret references'])
    expect(await failing(deps({ profile: { profile: PROFILE, text: null } }))).toEqual(['profile env file'])
    expect(await failing(deps({ profile: { error: 'no profiles file at /h/profiles.json' } }))).toEqual(['profile'])
    expect(await failing(deps({ gh: { 'project list': JSON.stringify({ projects: [] }) } }))).toEqual(['project board'])
    expect(await failing(deps({ files: { '.claude/settings.json': JSON.stringify({ enabledPlugins: { 'factory@ragtag': true } }) } }))).toEqual(['no plugin entries in the repo'])
    expect(await failing(deps({ files: { '.claude/settings.json': JSON.stringify({ extraKnownMarketplaces: { ragtag: {} } }) } }))).toEqual(['no plugin entries in the repo'])
    expect(await failing(deps({ pluginDir: null }))).toEqual(['plugin bundled'])
  })

  test('an installed copy of the plugin fails, with the uninstall command', async () => {
    const results = await doctor(c, deps({ user: { 'settings.json': JSON.stringify({ enabledPlugins: { 'factory@ragtag': true } }) } }))
    expect(results.filter((r) => r.status === 'fail')).toMatchObject([{ name: 'no installed copy', fix: 'claude plugin uninstall factory@ragtag' }])
    expect(await failing(deps({ user: { 'settings.json': null } }))).toEqual([])
  })

  test("the committer must be the token's account, when the env file sets one", async () => {
    expect(await failing(deps({ gh: { 'api user': 'someone\n' } }))).toEqual(['env file: committer identity'])
    const mine = ENV.replace(/GIT_COMMITTER_EMAIL=.*\n/, '')
    expect(await failing(deps({ gh: { 'api user': 'someone\n' }, profile: { profile: PROFILE, text: mine } }))).toEqual([])
  })

  test('files left in the pre-0.16 folders fail with the command that moves them', async () => {
    const results = await doctor(c, deps({ old: { config: '/h/.config/devboard', plans: null } }))
    expect(results.find((r) => r.name === 'devboard home')).toEqual({ name: 'devboard home', status: 'fail', group: 'required', detail: 'files still in /h/.config/devboard', fix: 'mkdir -p /h/.devboard/plans && mv -n /h/.config/devboard/* /h/.devboard/' })
    expect(await failing(deps({ old: { config: null, plans: '/h/.local/share/devboard/plans' } }))).toEqual(['devboard home'])
  })

  test('a profile without an env file runs as you: its checks are skipped', async () => {
    const results = await doctor(c, deps({ profile: { profile: { ...PROFILE, envFile: null, secrets: 'none' }, text: null } }))
    expect(results.filter((r) => r.status === 'fail')).toEqual([])
    expect(results.find((r) => r.name === 'profile env file')).toMatchObject({ status: 'skip' })
  })

  test('a GH_TOKEN GitHub rejects fails, instead of skipping the GitHub checks', async () => {
    expect(await failing(deps({ gh: { 'api user': null }, env: { GH_TOKEN: 't' } }))).toEqual(['gh identity'])
  })

  test('without gh auth the GitHub checks are skipped, not failed', async () => {
    const results = await doctor(c, deps({ gh: { 'api user': null } }))
    expect(results.filter((r) => r.status === 'fail')).toEqual([])
    expect(results.filter((r) => r.group === 'required').at(-1)).toMatchObject({ name: 'GitHub checks', status: 'skip' })
    expect(results.filter((r) => r.group === 'optional').map((r) => r.name)).toEqual(['servers: bin/dev/dev-stack.sh', 'test DB', 'OKF docs bundle'])
    expect((await doctor(c, deps())).filter((r) => r.group === 'optional').map((r) => r.name)).toEqual(['servers: bin/dev/dev-stack.sh', 'test DB', 'OKF docs bundle', 'main ruleset', 'bot-branches ruleset', 'delete branch on merge'])
  })

  test('the port line names its source and the preview port; another checkout on it is info', async () => {
    const port = async (over: Parameters<typeof deps>[0]) => (await doctor(c, deps(over))).filter((r) => r.name.startsWith('devboard port'))
    expect(await port({})).toEqual([{ name: 'devboard port', status: 'ok', group: 'required', detail: '20000 from /h/.devboard/settings.json, previews on 20001, on 0.0.0.0 (free)' }])
    expect((await port({ listening: true, owner: '/r' })).map((r) => r.detail)).toEqual(['20000 from /h/.devboard/settings.json, previews on 20001, on 0.0.0.0 (a devboard is serving)'])
    expect((await port({ listening: true, owner: '/code/other' }))[1]).toMatchObject({ name: 'devboard port in use', status: 'info', detail: 'by the board for /code/other' })
  })

  test('the config line names the file, and the keys it does not state', async () => {
    expect((await doctor(c, deps())).find((r) => r.name === 'config')).toEqual({ name: 'config', status: 'ok', group: 'required', detail: '/r/devboard.json' })
    const { sessionPrefix, ...noPrefix } = defaultConfig('Board')
    expect((await doctor(c, deps({ raw: noPrefix }))).find((r) => r.name === 'config')?.detail).toBe('/r/devboard.json — not stated: sessionPrefix')
  })

  test('with no config, the config line fails naming the GitHub defaults, and the board check skips', async () => {
    const defaults = { ...c, issues: { kind: 'github' as const } }
    const results = await doctor(defaults, { ...deps({ ignored: false }), configFile: null })
    expect(results.find((r) => r.name === 'config')).toEqual({ name: 'config', status: 'fail', group: 'required', detail: 'none; running on GitHub defaults (no project board)', fix: 'devboard init' })
    expect(results.find((r) => r.name === 'project board')?.status).toBe('skip')
    expect(results.find((r) => r.name === '.devboard/worktrees/ ignored')?.fix).toBe('add .devboard/worktrees/ to .git/info/exclude')
  })

  test('notStated: an absent workflow is listed once, and stations that are off list no keys', () => {
    const { workflow, ...noWorkflow } = defaultConfig('Board')
    expect(notStated(noWorkflow)).toEqual(['workflow'])
    expect(notStated({ ...noWorkflow, workflow: null })).toEqual(['workflow'])
    expect(notStated({ ...defaultConfig('Board'), workflow: { verify: 'x' } })).toEqual(['workflow.worktreeSetup', 'workflow.commitAreas', 'workflow.commitFormat', 'workflow.tryIt', 'workflow.docs', 'workflow.scale', 'workflow.serveNotes'])
    expect(notStated({ issues: { kind: 'github', project: 'Board' }, code: { kind: 'github' }, stations: { servers: null } })).toEqual(['sessionPrefix', 'branchPrefix', 'runnerArgs', 'stations.testDb', 'tracker', 'workflow'])
    expect(notStated({ ...defaultConfig('Board'), stations: { testDb: null, servers: { lockDir: '/l', down: 'd' } } })).toEqual(['stations.servers.up', 'stations.servers.appPort', 'stations.servers.serveWorktreePrefix'])
  })

  test('formatResults marks each line under its group heading, indents the fix and hint, and ends with the count', () => {
    expect(formatResults([{ name: 'a', status: 'ok', group: 'required' }, { name: 'b', status: 'fail', group: 'required', detail: 'd', fix: 'f' }])).toEqual(['Required', '✓ a', '✗ b — d', '    fix: f', '', '1 problem, 1 ok'])
    expect(formatResults([{ name: 'a', status: 'ok', group: 'required' }, { name: 'c', status: 'info', group: 'optional', detail: 'd', hint: 'h' }])).toEqual(['Required', '✓ a', 'Optional', '· c — d', '    to add: h', '', '0 problems, 1 ok, 1 to add'])
  })
  test('summary counts problems, ok, and only the skipped and to-add there are', () => {
    const r = (status: 'ok' | 'fail' | 'skip' | 'info') => ({ name: 'x', status, group: 'required' as const })
    expect(summary([r('fail'), r('fail'), r('ok'), r('skip')])).toBe('2 problems, 1 ok, 1 skipped')
  })
  test('formatResults colors a failing line red and its fix yellow', () => {
    const lines = formatResults([{ name: 'b', status: 'fail', group: 'required', fix: 'f' }], ansi)
    expect(lines[1]).toBe(`${ansi.red('✗')} ${ansi.red('b')}`)
    expect(lines[2]).toBe(`    ${ansi.bold(ansi.yellow('fix: f'))}`)
    expect(lines.at(-1)).toBe(ansi.red('1 problem, 0 ok'))
  })
})
