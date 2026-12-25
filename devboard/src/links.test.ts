// Every relative markdown link, and its #anchor, resolves in the three docs bundles, the skills, and the plugin's doc templates.
import { expect, test } from 'bun:test'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const REPO = resolve(new URL('../..', import.meta.url).pathname)
// Each folder, with the root its `/page.md` links resolve against.
const FOLDERS: [string, string][] = [
  ['docs', 'docs'],
  ['devboard/docs', 'devboard/docs'],
  ['plugin/docs', 'plugin/docs'],
  ['plugin/skills', 'plugin/skills'],
  ['plugin/templates/docs', 'plugin/templates/docs'],
]

// Code fences and inline code are examples, not links or headings.
function prose(text: string): string {
  return text.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')
}

// GitHub's heading ids: markdown and punctuation dropped, lowercase, spaces to dashes, -1, -2… on repeats.
function anchors(text: string): Set<string> {
  const seen = new Map<string, number>()
  const ids = new Set<string>()
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/```[\s\S]*?```/g, '')
  for (const m of body.matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const plain = m[1].replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    const base = plain.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    ids.add(n ? `${base}-${n}` : base)
  }
  return ids
}

function brokenLinks(file: string, text: string, root: string, read: (path: string) => string | null): string[] {
  const out: string[] = []
  for (const m of prose(text).matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1]
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue
    const [path, anchor] = target.split('#')
    const label = `${relative(REPO, file)}: ${target}`
    const dest = !path ? file : path.startsWith('/') ? join(root, decodeURIComponent(path)) : resolve(dirname(file), decodeURIComponent(path))
    const destText = read(dest)
    if (destText === null) {
      out.push(`${label} (no such file)`)
      continue
    }
    if (anchor && dest.endsWith('.md') && !anchors(destText).has(anchor)) out.push(`${label} (no such heading)`)
  }
  return out
}

// File text, "" for a folder, null when missing.
function read(path: string): string | null {
  if (!existsSync(path)) return null
  return statSync(path).isDirectory() ? '' : readFileSync(path, 'utf8')
}

function files(): [string, string][] {
  return FOLDERS.flatMap(([dir, root]) => [...new Bun.Glob('**/*.md').scanSync(join(REPO, dir))].map((f): [string, string] => [join(REPO, dir, f), join(REPO, root)]))
}

test('every relative link and anchor in the docs and skills resolves', () => {
  const list = files()
  expect(list.length).toBeGreaterThan(50)
  expect(list.flatMap(([f, root]) => brokenLinks(f, readFileSync(f, 'utf8'), root, read))).toEqual([])
})

test('the check catches a dead file and a dead anchor', () => {
  const file = join(REPO, 'plugin/skills/work/SKILL.md')
  const text = '[ok](../../docs/conventions.md#editing-files) [file](../../docs/nope.md) [anchor](../../docs/conventions.md#nope) [self](#nope) [log](/conventions.md) [abs](https://x/y.md#z) `[code](gone.md)`'
  expect(brokenLinks(file, text, join(REPO, 'plugin/docs'), read)).toEqual([
    'plugin/skills/work/SKILL.md: ../../docs/nope.md (no such file)',
    'plugin/skills/work/SKILL.md: ../../docs/conventions.md#nope (no such heading)',
    'plugin/skills/work/SKILL.md: #nope (no such heading)',
  ])
})

test('anchors follow GitHub heading ids', () => {
  const ids = anchors('# Top\n## `auto` mode cannot edit .claude\n## sed -i under a read block\n## [Link](x.md) here\n## Top\n```\n## not\n```\n')
  expect([...ids]).toEqual(['top', 'auto-mode-cannot-edit-claude', 'sed--i-under-a-read-block', 'link-here', 'top-1'])
})
