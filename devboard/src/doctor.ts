// `devboard doctor`: read-only checks that this laptop and repo are set up for the ticket workflow, each
// with the fix. Run by /devboard:setup at the end and by a dev on a new laptop. See docs/devboard.md#doctor.
import { planStatusOptions, type BoardOption } from './board'
import { configKeys, dashboardPort, type Config } from './config'
import { enabledIn, OLD_PLUGIN, repoEntries } from './plugin'
import { moveCommand, type LeftBehind } from './home'
import type { Profile } from './profiles'
import { parseEnvFile } from './rc'


export type Result = { name: string; status: 'ok' | 'fail' | 'skip'; detail?: string; fix?: string }

// What doctor touches outside the process, stubbed in tests.
export interface DoctorDeps {
  root: string
  env: Record<string, string | undefined>
  has: (cmd: string) => boolean
  // Runs a command in the root; never throws.
  run: (cmd: string[]) => Promise<{ code: number; stdout: string }>
  // A file by path relative to the root, or absolute; null when missing.
  read: (path: string) => string | null
  // A file under ~/.claude, or null when missing.
  readUser: (path: string) => string | null
  // The profile sessions here run as, with its env file's text (null when it has none or it is missing).
  profile: { profile: Profile; text: string | null } | { error: string }
  listening: (port: number) => Promise<boolean>
  // The per-user devboard folder, and the pre-0.16 folders still on disk.
  home: { dir: string; old: LeftBehind }
  // The bundled plugin's folder, or null when the package has none.
  pluginDir: string | null
  // The config file devboard read, its JSON as written, and whether it is the committed one.
  configFile: { path: string; raw: Record<string, unknown>; committed: boolean }
}

const ok = (name: string, detail?: string): Result => ({ name, status: 'ok', detail })
const fail = (name: string, detail: string, fix: string): Result => ({ name, status: 'fail', detail, fix })
const skip = (name: string, detail: string): Result => ({ name, status: 'skip', detail })

function json<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

function tools(d: DoctorDeps): Result[] {
  const wanted: [string, string][] = [
    ['git', 'install git'],
    ['gh', 'brew install gh'],
    ['tmux', 'brew install tmux (devboard launches sessions in tmux)'],
    ['claude', 'install Claude Code: https://claude.com/claude-code'],
  ]
  if ('profile' in d.profile && d.profile.profile.secrets === 'op') wanted.push(['op', 'brew install --cask 1password-cli, then turn on 1Password → Settings → Developer → Integrate with 1Password CLI'])
  return wanted.map(([cmd, fix]) => (d.has(cmd) ? ok(`${cmd} on PATH`) : fail(`${cmd} on PATH`, 'not found', fix)))
}

async function laptop(d: DoctorDeps): Promise<Result[]> {
  const out = [d.env.GITHUB_USERNAME ? ok('GITHUB_USERNAME', d.env.GITHUB_USERNAME) : fail('GITHUB_USERNAME', 'unset', 'export GITHUB_USERNAME=<your GitHub login> in ~/.zshrc (the devboard claim)')]
  if (d.has('claude')) {
    const auth = await d.run(['claude', 'auth', 'status'])
    out.push(/"loggedIn":\s*true/.test(auth.stdout) ? ok('Claude Code logged in') : fail('Claude Code logged in', 'not logged in', 'run claude once and log in with your claude.ai account (Remote Control needs it)'))
  }
  return out
}

async function board(c: Config, d: DoctorDeps): Promise<Result> {
  const port = dashboardPort(c, d.env)
  return ok('devboard port', `${port} (${(await d.listening(port)) ? 'a devboard is serving' : 'free'}); keep it unique per repo`)
}

function home(d: DoctorDeps): Result {
  const { dir, old } = d.home
  const move = moveCommand(dir, old)
  if (!move) return ok('devboard home', dir)
  return fail('devboard home', `files still in ${[old.config, old.plans].filter(Boolean).join(' and ')}`, move)
}

// The profile's env: a token, and git over HTTPS with only gh as the credential helper.
function profileEnv(d: DoctorDeps): Result[] {
  if ('error' in d.profile) return [fail('profile', d.profile.error, d.home.old.config ? 'run the devboard home fix above' : 'add a profile to ~/.devboard/profiles.json (docs/devboard.md#profiles)')]
  const { profile, text } = d.profile
  const out: Result[] = [ok('profile', profile.name)]
  if (!profile.envFile) return [...out, skip('profile env file', 'the profile has no envFile; sessions run as you')]
  if (text === null) return [...out, fail('profile env file', `${profile.envFile} missing`, 'write it as docs/devboard.md#profiles shows')]
  const env = parseEnvFile(text)
  out.push(ok('profile env file', profile.envFile))
  out.push(env.GH_TOKEN ? ok('env file: GH_TOKEN') : fail('env file: GH_TOKEN', 'not set', 'add GH_TOKEN=op://<vault>/<item>/<field> (the token reference)'))
  // An op://<vault>/<item>/<field> left unfilled: op run rejects the whole file at launch.
  const placeholders = Object.keys(env).filter((k) => /^op:\/\/.*[<>]/.test(env[k] ?? ''))
  if (placeholders.length) {
    out.push(fail('env file: secret references', `${placeholders.join(', ')} still a template placeholder`, 'replace it with the real reference (1Password → the item → field ▾ → Copy Secret Reference)'))
  }
  const n = Number(env.GIT_CONFIG_COUNT ?? 0)
  const helpers = Array.from({ length: n }, (_, i) => i).filter((i) => env[`GIT_CONFIG_KEY_${i}`] === 'credential.helper').map((i) => env[`GIT_CONFIG_VALUE_${i}`] ?? '')
  const reset = helpers.length >= 2 && helpers[0] === '' && helpers.at(-1) === '!gh auth git-credential'
  out.push(reset
    ? ok('env file: credential helpers')
    : fail('env file: credential helpers', 'a global credential helper can win over GH_TOKEN', 'set credential.helper to "" then "!gh auth git-credential" in GIT_CONFIG_* (docs/devboard.md#profiles)'))
  return out
}

// The committer the env file sets, if any, must be the account its token belongs to.
function committer(d: DoctorDeps, login: string): Result[] {
  const email = 'profile' in d.profile && d.profile.text !== null ? parseEnvFile(d.profile.text).GIT_COMMITTER_EMAIL : undefined
  if (email === undefined) return []
  return [email.endsWith(`+${login}@users.noreply.github.com`)
    ? ok('env file: committer identity', email)
    : fail('env file: committer identity', `GIT_COMMITTER_EMAIL is "${email}", but the token is ${login}'s`, `use <id>+${login}@users.noreply.github.com (id from gh api users/${login} --jq .id), or remove GIT_COMMITTER_* to commit as you`)]
}

// The plugin comes with the package and is loaded per session. See plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard.
function plugin(d: DoctorDeps): Result[] {
  const entries = repoEntries(d.read('.claude/settings.json'))
  return [
    d.pluginDir
      ? ok('plugin bundled', d.pluginDir)
      : fail('plugin bundled', 'the devboard package has no plugin folder', 'reinstall devboard'),
    entries.length
      ? fail('no plugin entries in the repo', entries.join(', '), 're-run /devboard:setup, or delete them from .claude/settings.json (the plugin comes with devboard now)')
      : ok('no plugin entries in the repo'),
    enabledIn(d.readUser('settings.json'))
      ? fail('no installed copy', `${OLD_PLUGIN} is still installed, so sessions load two plugins and send every hook event twice`, `claude plugin uninstall ${OLD_PLUGIN}`)
      : ok('no installed copy'),
  ]
}

// Keys this version knows that the file doesn't state. Defaults still apply, so this is informational.
export function notStated(raw: Record<string, unknown>): string[] {
  const has = (key: string) => {
    let v: unknown = raw
    for (const part of key.split('.')) {
      if (typeof v !== 'object' || v === null || !Object.hasOwn(v, part)) return false
      v = (v as Record<string, unknown>)[part]
    }
    return true
  }
  const stations = (raw.stations ?? {}) as Record<string, unknown>
  const out: string[] = []
  for (const key of configKeys()) {
    const [top, sub, leaf] = key.split('.')
    // A station that is off has no keys to state, tracker moments are opt-in, and an absent workflow is listed once.
    if (top === 'stations' && leaf && stations[sub] == null) continue
    if (top === 'tracker' && sub) continue
    if (top === 'workflow' && raw.workflow == null) {
      if (!sub) out.push('workflow (read from CLAUDE.md)')
      continue
    }
    if (!has(key)) out.push(key)
  }
  return out
}

function configResult(d: DoctorDeps): Result {
  const missing = notStated(d.configFile.raw)
  return ok('config', `${d.configFile.path}${missing.length ? ` — not stated: ${missing.join(', ')}` : ''}`)
}

function repoFiles(d: DoctorDeps): Result[] {
  const out: Result[] = []
  const settings = json<{ hooks?: unknown }>(d.read('.claude/settings.json') ?? '')
  if (JSON.stringify(settings?.hooks ?? '').includes('devboard-hook')) {
    out.push(fail('no duplicate hooks', '.claude/settings.json registers devboard-hook itself', 'remove those hooks: the plugin registers them, so events are sent twice'))
  }
  const index = d.read('docs/index.md')
  if (index && /^---\n(?:[\s\S]*\n)?okf_version:/.test(index)) out.push(ok('OKF docs bundle', 'docs/index.md'))
  else if (!d.configFile.committed) out.push(skip('OKF docs bundle', 'optional with a per-user config'))
  else out.push(fail('OKF docs bundle', 'no docs/index.md with okf_version', 'set up docs/ as an OKF bundle (plugin docs/okf.md; /devboard:setup offers the migration)'))
  return out
}

async function ignored(d: DoctorDeps): Promise<Result> {
  const r = await d.run(['git', 'check-ignore', '-q', '.claude/worktrees/x'])
  // A per-user config keeps devboard's traces out of the checkout, so the ignore goes in the local exclude file.
  const file = d.configFile.committed ? '.gitignore' : '.git/info/exclude'
  return r.code === 0 ? ok('.claude/worktrees/ ignored') : fail('.claude/worktrees/ ignored', 'session worktrees would show as untracked', `add .claude/worktrees/ to ${file}`)
}

function serverScript(c: Config, d: DoctorDeps): Result[] {
  const s = c.stations.servers
  if (!s) return [skip('dev servers', 'no stations.servers; /devboard:serve has nothing to serve')]
  const files = new Set([s.up, s.down].filter((x): x is string => !!x).map((cmd) => cmd.split(' ')[0]))
  return [...files].map((file) => {
    if (!file.includes('/')) return ok(`servers: ${file}`)
    return d.read(file) !== null ? ok(`servers: ${file}`) : fail(`servers: ${file}`, 'missing', 'write it from the plugin template (templates/dev-stack.sh)')
  })
}

// Checked only when workflow.worktreeSetup starts with a script path; prose is left to the session.
function worktreeSetupScript(c: Config, d: DoctorDeps): Result[] {
  const file = (c.workflow?.worktreeSetup ?? '').trim().split(/\s+/)[0].replace(/[;,]$/, '')
  if (!file.includes('/')) return []
  return [d.read(file) !== null ? ok(`worktree setup: ${file}`) : fail(`worktree setup: ${file}`, 'missing', 'write it from the plugin template (templates/worktree-setup.sh)')]
}

interface BoardNode {
  viewerCanUpdate: boolean
  repositories: { nodes: { nameWithOwner: string }[] }
  field: { options: BoardOption[] } | null
}

// Everything that needs gh as the profile's account. Skipped as a group when gh isn't authenticated here.
async function github(c: Config, d: DoctorDeps): Promise<Result[]> {
  const gh = (args: string[]) => d.run(['gh', ...args])
  const who = await gh(['api', 'user', '-q', '.login'])
  if (who.code !== 0) {
    if (d.env.GH_TOKEN) return [fail('gh identity', 'GitHub rejected GH_TOKEN', 'the token is expired or revoked: make a new one and save it where the env file points')]
    const p = 'profile' in d.profile ? d.profile.profile : null
    const how = p?.envFile && p.secrets === 'op' ? `run inside _rc, or: op run --env-file=${p.envFile} -- devboard doctor` : 'run inside _rc'
    return [skip('GitHub checks', `gh is not authenticated here; ${how}`)]
  }
  const login = who.stdout.trim()
  const out: Result[] = [ok('gh identity', login), ...committer(d, login)]

  const repo = json<{ owner: { login: string }; name: string; viewerPermission: string }>((await gh(['repo', 'view', '--json', 'owner,name,viewerPermission'])).stdout)
  if (!repo) return [...out, fail('repo access', 'gh repo view failed', `invite ${login} as a collaborator with Write, and accept the invite as ${login}`)]
  const nwo = `${repo.owner.login}/${repo.name}`
  out.push(['WRITE', 'MAINTAIN', 'ADMIN'].includes(repo.viewerPermission)
    ? ok('repo access', `${repo.viewerPermission} on ${nwo}`)
    : fail('repo access', `${repo.viewerPermission} on ${nwo}`, `give ${login} Write on the repo`))

  const rules = json<{ type: string; parameters?: { required_approving_review_count?: number } }[]>((await gh(['api', `repos/${nwo}/rules/branches/main`])).stdout) ?? []
  const review = rules.find((r) => r.type === 'pull_request')
  out.push((review?.parameters?.required_approving_review_count ?? 0) >= 1
    ? ok('main ruleset', 'PR with an approving review required')
    : fail('main ruleset', 'main does not require an approving review', 'a repo admin applies templates/ruleset-main.json (repo-setup.md)'))

  const projects = json<{ projects: { title: string; number: number; id: string }[] }>((await gh(['project', 'list', '--owner', repo.owner.login, '--format', 'json', '--limit', '100'])).stdout)
  const project = projects?.projects.find((p) => p.title === c.project)
  if (!project) {
    out.push(fail('project board', `no project titled "${c.project}" visible to ${login}`, `create it under ${repo.owner.login}, give ${login} Write, then run /devboard:setup`))
    return out
  }
  const query = 'query($id: ID!) { node(id: $id) { ... on ProjectV2 { viewerCanUpdate repositories(first: 50) { nodes { nameWithOwner } } field(name: "Status") { ... on ProjectV2SingleSelectField { options { id name color description } } } } } }'
  const node = json<{ data: { node: BoardNode } }>((await gh(['api', 'graphql', '-F', `id=${project.id}`, '-f', `query=${query}`])).stdout)?.data.node
  if (!node) return [...out, fail('project board', 'could not read the board', 'check the token has the project scope')]
  out.push(node.viewerCanUpdate ? ok('project board', `"${c.project}" (#${project.number}), writable`) : fail('project board', 'not writable', `give ${login} Write on the board (Manage access)`))
  out.push(node.field && !planStatusOptions(node.field.options).changes
    ? ok('board Status options')
    : fail('board Status options', 'missing or misnamed', 'run /devboard:setup (its board step renames them, keeping every item\'s Status)'))
  out.push(node.repositories.nodes.some((r) => r.nameWithOwner === nwo)
    ? ok('board linked to repo')
    : fail('board linked to repo', `${nwo} not linked`, `gh project link ${project.number} --owner ${repo.owner.login} --repo ${nwo}`))
  return out
}

export async function doctor(c: Config, d: DoctorDeps): Promise<Result[]> {
  return [
    ...tools(d),
    ...(await laptop(d)),
    await board(c, d),
    home(d),
    ...profileEnv(d),
    ...plugin(d),
    configResult(d),
    ...repoFiles(d),
    await ignored(d),
    ...serverScript(c, d),
    ...worktreeSetupScript(c, d),
    ...(await github(c, d)),
  ]
}

export function formatResults(results: Result[]): string[] {
  const mark = { ok: '✓', fail: '✗', skip: '–' }
  return results.flatMap((r) => [`${mark[r.status]} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`, ...(r.fix ? [`    fix: ${r.fix}`] : [])])
}
