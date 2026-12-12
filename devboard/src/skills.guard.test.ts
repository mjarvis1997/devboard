// The workflow skills reach issues and PRs only through devboard issue/pr (docs/devboard.md#issue-and-pr-commands), so no gh command or $GITHUB_USERNAME in them.
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const PLUGIN = new URL('../../plugin', import.meta.url).pathname
// setup and repo-setup.md set up gh itself, so they are left out.
const SKILLS = ['issue', 'refine', 'p', 'work', 'no-plan', 'serve']
const GH = /(^|[\s`(])gh (issue|pr|api|label|auth|repo|project)\b/

function ghLines(file: string, text: string): string[] {
  return text.split('\n').flatMap((line, i) => (GH.test(line) || line.includes('GITHUB_USERNAME') ? [`${file}:${i + 1}: ${line.trim()}`] : []))
}

function files(): string[] {
  const skills = SKILLS.flatMap((s) => [...new Bun.Glob('**/*.md').scanSync(join(PLUGIN, 'skills', s))].map((f) => join('skills', s, f)))
  return [...skills, 'docs/workflow.md']
}

test('the workflow skills use no gh command', () => {
  const list = files()
  expect(list.length).toBeGreaterThan(SKILLS.length)
  expect(list.flatMap((f) => ghLines(f, readFileSync(join(PLUGIN, f), 'utf8')))).toEqual([])
})

test('the check catches a gh command', () => {
  expect(ghLines('x.md', 'run `gh pr list --state open`\ngh auth status\nghost text\n$GITHUB_USERNAME')).toHaveLength(3)
})
