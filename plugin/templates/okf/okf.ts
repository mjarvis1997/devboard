// Checks a docs folder against the devboard profile of OKF v0.2 (plugin docs/okf.md): the spec's
// conformance rules plus links that resolve, titles and descriptions, and every page listed in its folder's index with its description.
// Copied into each repo by /devboard:setup; the canonical copy is devboard's plugin/templates/okf/okf.ts.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const FRONTMATTER = /^---\n([\s\S]*?)\n?---\n/
const RESERVED = ['index.md', 'log.md']

function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return markdownFiles(p)
    return name.endsWith('.md') ? [p] : []
  })
}

function frontmatter(text: string): { data: unknown; error?: string } | null {
  const m = FRONTMATTER.exec(text)
  if (!m) return null
  try {
    return { data: Bun.YAML.parse(m[1]) }
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e) }
  }
}

// Code fences and inline code are examples, not links or citations.
function prose(text: string): string {
  return text.replace(FRONTMATTER, '').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')
}

function links(text: string): string[] {
  return [...prose(text).matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1])
}

const external = (target: string) => /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')

// A `/` path is relative to the bundle root; anything else to the page's folder.
function resolvePath(root: string, page: string, target: string): string {
  const path = decodeURIComponent(target.split('#')[0])
  return path.startsWith('/') ? join(root, path) : resolve(dirname(page), path)
}

export function checkBundle(root: string): string[] {
  const problems: string[] = []
  if (!existsSync(join(root, 'index.md'))) return [`${root}: no index.md`]
  const pages = markdownFiles(root)
  for (const page of pages) {
    const rel = relative(root, page)
    const name = rel.split('/').at(-1)!
    const text = readFileSync(page, 'utf8')
    const fm = frontmatter(text)
    const say = (msg: string) => problems.push(`${rel}: ${msg}`)

    if (RESERVED.includes(name)) {
      const rootIndex = rel === 'index.md'
      if (fm && !(rootIndex && isObj(fm.data) && Object.keys(fm.data).join() === 'okf_version')) {
        say(rootIndex ? 'the root index.md frontmatter may only hold okf_version' : `${name} must not have frontmatter`)
      }
      if (rootIndex && !(fm && isObj(fm.data) && typeof fm.data.okf_version === 'string')) say('the root index.md must declare okf_version: "0.2"')
      if (name === 'log.md') {
        const dates = [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim())
        for (const d of dates) if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) say(`log heading "## ${d}" is not YYYY-MM-DD`)
        if (dates.some((d, i) => i > 0 && d > dates[i - 1])) say('log dates must be newest first')
      }
    } else if (!fm) {
      say('no frontmatter')
    } else if (fm.error || !isObj(fm.data)) {
      say(`frontmatter is not a YAML mapping${fm.error ? ` (${fm.error})` : ''}`)
    } else {
      const data = fm.data
      if (typeof data.type !== 'string' || !data.type.trim()) say('frontmatter needs a non-empty type')
      for (const key of ['title', 'description']) if (typeof data[key] !== 'string' || !(data[key] as string).trim()) say(`frontmatter needs a ${key}`)
      if (typeof data.resource === 'string' && !external(data.resource) && !existsSync(resolvePath(root, page, data.resource))) say(`resource ${data.resource} does not exist`)
      const ids = new Set<string>()
      for (const s of Array.isArray(data.sources) ? data.sources : []) {
        if (!isObj(s) || typeof s.resource !== 'string') {
          say('every sources entry needs a resource')
          continue
        }
        if (typeof s.id === 'string') ids.add(s.id)
      }
      for (const [, label] of prose(text).matchAll(/\[\^([^\]]+)\](?!:)/g)) if (!ids.has(label)) say(`footnote [^${label}] has no matching sources id`)
    }

    for (const target of links(text)) {
      if (external(target)) continue
      if (!existsSync(resolvePath(root, page, target))) say(`broken link ${target}`)
    }
  }

  // Every page is listed in its folder's index.md, and every subfolder in its parent's.
  for (const page of pages) {
    const name = page.split('/').at(-1)!
    if (name === 'log.md' || page === join(root, 'index.md')) continue
    const isIndex = name === 'index.md'
    const listedIn = isIndex ? join(dirname(dirname(page)), 'index.md') : join(dirname(page), 'index.md')
    if (!existsSync(listedIn)) {
      problems.push(`${relative(root, dirname(page))}/: no index.md`)
      continue
    }
    const listing = readFileSync(listedIn, 'utf8')
    const listed = links(listing).filter((t) => !external(t)).map((t) => resolvePath(root, listedIn, t).replace(/\/(index\.md)?$/, ''))
    const want = isIndex ? dirname(page) : page
    if (!listed.includes(want)) problems.push(`${relative(root, page)}: not listed in ${relative(root, listedIn)}`)
    // The page's frontmatter description is the one source; an index entry repeats it word for word, so they can't drift.
    const description = isIndex ? null : (frontmatter(readFileSync(page, 'utf8'))?.data as Record<string, unknown> | null)?.description
    if (typeof description !== 'string') continue
    for (const [, target, said] of listing.replace(/```[\s\S]*?```/g, '').matchAll(/^\s*[*-] \[[^\]]*\]\(([^)\s]+)\)\s+-\s+(.+)$/gm)) {
      if (external(target) || resolvePath(root, listedIn, target) !== page) continue
      if (said.trim() !== description.trim()) problems.push(`${relative(root, listedIn)}: the entry for ${relative(root, page)} must repeat its description: "${description.trim()}"`)
    }
  }
  return [...new Set(problems)]
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

// --- README tree --------------------------------------------------------------
// An annotated tree of the bundle, generated from the indexes (their order, and each page's description), for a
// README that wants the whole map at a glance. Opt in by putting TREE_START and TREE_END in the README;
// docs.test.ts fails when the block is stale, and `bun test/okf.ts tree` rewrites it.

export const TREE_START = '<!-- okf-tree: generated from docs/; run `bun test/okf.ts tree` to update -->'
export const TREE_END = '<!-- /okf-tree -->'
const ENTRY = /^\s*[*-] \[[^\]]*\]\(([^)\s]+)\)(?:\s+-\s+(.+))?$/gm

function treeLines(root: string, dir: string, prefix: string): [string, string][] {
  const index = join(dir, 'index.md')
  if (!existsSync(index)) return []
  const seen = new Set<string>()
  const children: { path: string; name: string; description: string }[] = []
  for (const [, target, description] of readFileSync(index, 'utf8').replace(/```[\s\S]*?```/g, '').matchAll(ENTRY)) {
    if (external(target)) continue
    const path = resolvePath(root, index, target).replace(/\/(index\.md)?$/, '')
    const name = relative(dir, path)
    // Only this folder's own pages and subfolders, each once; the log is history, not map.
    if (!name || name.includes('/') || name.startsWith('..') || name === 'log.md' || seen.has(path) || !existsSync(path)) continue
    seen.add(path)
    children.push({ path, name, description: (description ?? '').trim() })
  }
  return children.flatMap((c, i) => {
    const last = i === children.length - 1
    const folder = statSync(c.path).isDirectory()
    const line: [string, string] = [`${prefix}${last ? '└─' : '├─'} ${c.name}${folder ? '/' : ''}`, c.description]
    return folder ? [line, ...treeLines(root, c.path, prefix + (last ? '   ' : '│  '))] : [line]
  })
}

export function renderTree(root: string): string {
  const lines = treeLines(root, root, '')
  const width = Math.max(...lines.map(([left]) => left.length)) + 2
  const body = lines.map(([left, d]) => (d ? `${left.padEnd(width)}# ${d}` : left))
  return ['```', `${root.split('/').at(-1)}/`, ...body, '```'].join('\n')
}

// The README's tree block: null when the README doesn't opt in, else whether it is current, and the README as it
// should be.
export function readmeTree(readme: string, root: string): { current: boolean; text: string } | null {
  if (!existsSync(readme)) return null
  const text = readFileSync(readme, 'utf8')
  const start = text.indexOf(TREE_START)
  const end = text.indexOf(TREE_END)
  if (start === -1 || end < start) return null
  const want = `${text.slice(0, start)}${TREE_START}\n${renderTree(root)}\n${TREE_END}${text.slice(end + TREE_END.length)}`
  return { current: want === text, text: want }
}

if (import.meta.main && process.argv[2] === 'tree') {
  const root = resolve(process.argv[3] ?? join(import.meta.dir, '../docs'))
  const readme = join(dirname(root), 'README.md')
  const tree = readmeTree(readme, root)
  if (!tree) {
    console.error(`${readme} has no ${TREE_START} … ${TREE_END} block`)
    process.exit(1)
  }
  if (!tree.current) writeFileSync(readme, tree.text)
  console.log(tree.current ? 'README tree is current' : `updated the tree in ${readme}`)
}
