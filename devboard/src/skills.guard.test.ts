// Guards on the skills' wording: they reach issues and PRs only through devboard (docs/cli.md#issue-and-pr-commands), and they are
// harness-neutral (plugin/docs/lifecycle.md), so a Claude Code tool appears only as an example and links to the plugin's docs are relative.
import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const PLUGIN = new URL('../../plugin', import.meta.url).pathname
const SKILLS = ['issue', 'refine', 'design', 'p', 'work', 'no-plan', 'serve', 'setup', 'dev-help']
const GH = /(^|[\s`(])gh (issue|pr|api|label|auth|repo|project)\b/

const SETS_UP_ENV = ['skills/setup/', 'docs/repo-setup.md']

function ghLines(file: string, text: string): string[] {
  const env = !SETS_UP_ENV.some((p) => file.startsWith(p))
  return text.split('\n').flatMap((line, i) => (GH.test(line) || (env && line.includes('GITHUB_USERNAME')) ? [`${file}:${i + 1}: ${line.trim()}`] : []))
}

function skillFiles(): string[] {
  return SKILLS.flatMap((s) => [...new Bun.Glob('**/*.md').scanSync(join(PLUGIN, 'skills', s))].map((f) => join('skills', s, f)))
}

function files(): string[] {
  const docs = [...new Bun.Glob('*.md').scanSync(join(PLUGIN, 'docs'))].filter((f) => !['index.md', 'log.md', 'okf.md'].includes(f))
  return [...skillFiles(), ...docs.map((f) => join('docs', f))]
}

test('the skills and plugin docs use no gh command', () => {
  const list = files()
  expect(list.length).toBeGreaterThan(SKILLS.length)
  expect(list.flatMap((f) => ghLines(f, readFileSync(join(PLUGIN, f), 'utf8')))).toEqual([])
})

test('the check catches a gh command', () => {
  expect(ghLines('x.md', 'run `gh pr list --state open`\ngh auth status\nghost text\n$GITHUB_USERNAME')).toHaveLength(3)
})

// Repo settings live only in devboard.json's workflow (plugin/docs/repo-setup.md#3-the-workflow-settings), never a CLAUDE.md section.
const NO_TICKET_WORKFLOW = ['skills', 'docs', 'templates']

function ticketWorkflowLines(file: string, text: string): string[] {
  return text.split('\n').flatMap((line, i) => (line.includes('Ticket workflow') ? [`${file}:${i + 1}: ${line.trim()}`] : []))
}

test('the plugin names no Ticket workflow section', () => {
  const list = NO_TICKET_WORKFLOW.flatMap((d) => [...new Bun.Glob('**/*').scanSync(join(PLUGIN, d))].map((f) => join(d, f))).filter((f) => !f.endsWith('log.md'))
  expect(list.length).toBeGreaterThan(SKILLS.length)
  expect(list.flatMap((f) => ticketWorkflowLines(f, readFileSync(join(PLUGIN, f), 'utf8')))).toEqual([])
})

test('the check catches a Ticket workflow section', () => {
  expect(ticketWorkflowLines('x.md', '## Ticket workflow\nticket workflow\nthe **Ticket workflow** section')).toHaveLength(2)
})

test('every skill folder is guarded', () => {
  const folders = [...new Bun.Glob('*/SKILL.md').scanSync(join(PLUGIN, 'skills'))].map((f) => dirname(f))
  expect(folders.sort()).toEqual([...SKILLS].sort())
})

// Only Claude Code fills in ${CLAUDE_PLUGIN_ROOT}, and session worktrees live in .devboard/worktrees/ for every harness.
const CLAUDE_ONLY = ['${CLAUDE_PLUGIN_ROOT}', '.claude/worktrees']
// Claude Code's tools, named only as the example for that harness.
const CLAUDE_TOOL = /\b(AskUserQuestion|EnterWorktree|ExitWorktree)\b/

function claudeLines(file: string, text: string): string[] {
  return text.split('\n').flatMap((line, i) =>
    CLAUDE_ONLY.some((s) => line.includes(s)) || (CLAUDE_TOOL.test(line) && !line.includes('Claude Code')) ? [`${file}:${i + 1}: ${line.trim()}`] : [],
  )
}

test('the skills name a Claude Code tool only as an example, and no Claude-only path', () => {
  expect(skillFiles().flatMap((f) => claudeLines(f, readFileSync(join(PLUGIN, f), 'utf8')))).toEqual([])
})

test('the check catches a Claude-only tool or path', () => {
  const text = 'Ask with `AskUserQuestion`.\nIn Claude Code, `AskUserQuestion`.\nsee [x](${CLAUDE_PLUGIN_ROOT}/docs/x.md)\nunder `.claude/worktrees/`\nEnter it with EnterWorktree'
  expect(claudeLines('x.md', text)).toHaveLength(4)
})

const RELATIVE_LINK = /\]\((\.\.?\/[^)#\s]*)(?:#[^)\s]*)?\)/g

// Relative links in a skill whose file or folder doesn't exist beside it.
function brokenLinks(file: string, text: string, exists: (path: string) => boolean): string[] {
  return [...text.matchAll(RELATIVE_LINK)].flatMap((m) => (exists(join(dirname(join(PLUGIN, file)), m[1])) ? [] : [`${file}: ${m[1]}`]))
}

test('every relative link in a skill resolves', () => {
  const list = skillFiles()
  const links = list.flatMap((f) => [...readFileSync(join(PLUGIN, f), 'utf8').matchAll(RELATIVE_LINK)])
  expect(links.length).toBeGreaterThan(SKILLS.length)
  expect(list.flatMap((f) => brokenLinks(f, readFileSync(join(PLUGIN, f), 'utf8'), existsSync))).toEqual([])
})

test('the check catches a broken relative link', () => {
  const text = '[ok](../../docs/limits.md) [bad](../../docs/nope.md) [also bad](./gone.md#x) [abs](https://x/y.md) [anchor](#here)'
  expect(brokenLinks('skills/work/ticket.md', text, existsSync)).toEqual(['skills/work/ticket.md: ../../docs/nope.md', 'skills/work/ticket.md: ./gone.md'])
})
