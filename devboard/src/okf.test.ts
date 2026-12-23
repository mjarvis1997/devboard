// The OKF checker the plugin copies into each repo (plugin/templates/okf/okf.ts), and devboard's own three bundles.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { checkBundle, readmeTree, renderTree, TREE_END, TREE_START } from '../../plugin/templates/okf/okf'

const REPO = new URL('../..', import.meta.url).pathname

const GOOD: Record<string, string> = {
  'index.md': '---\nokf_version: "0.2"\n---\n\n# Docs\n\n* [Guides](guides/) - How to.\n* [Log](log.md) - Changes.\n',
  'log.md': '# Log\n\n## 2026-10-26\n* **Update**: [start](/guides/start.md).\n\n## 2026-10-01\n* **Initialization**: Created.\n',
  'guides/index.md': '# Guides\n\n* [Start](start.md) - Getting `started`.\n',
  'guides/start.md': '---\ntype: Guide\ntitle: Start\ndescription: Getting `started`.\nresource: ../../code.ts\nsources:\n  - id: spec\n    resource: https://example.com\n---\n\n# Start\n\nSee [the log](/log.md) and [here](#start)[^spec]. Not a link: `[x](nope.md)`.\n\n[^spec]: The spec.\n',
}

function bundle(over: Record<string, string | null> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'okf-'))
  writeFileSync(join(dir, 'code.ts'), '')
  const files = { ...GOOD, ...over }
  for (const [p, text] of Object.entries(files)) {
    if (text === null) continue
    mkdirSync(dirname(join(dir, 'docs', p)), { recursive: true })
    writeFileSync(join(dir, 'docs', p), text)
  }
  return join(dir, 'docs')
}

describe('checkBundle', () => {
  test('a conforming bundle has no problems', () => {
    expect(checkBundle(bundle())).toEqual([])
  })

  test('each rule reports the page and what is wrong', () => {
    const page = GOOD['guides/start.md']
    const cases: [Record<string, string | null>, string][] = [
      [{ 'guides/start.md': page.replace('type: Guide\n', '') }, 'guides/start.md: frontmatter needs a non-empty type'],
      [{ 'guides/start.md': page.replace('description: Getting `started`.\n', '') }, 'guides/start.md: frontmatter needs a description'],
      [{ 'guides/start.md': page.replace('---\ntype', 'type') }, 'guides/start.md: no frontmatter'],
      [{ 'guides/start.md': page.replace('../../code.ts', '../../gone.ts') }, 'guides/start.md: resource ../../gone.ts does not exist'],
      [{ 'guides/start.md': page.replace('(/log.md)', '(/nope.md)') }, 'guides/start.md: broken link /nope.md'],
      [{ 'guides/start.md': page.replace('id: spec', 'id: other') }, 'guides/start.md: footnote [^spec] has no matching sources id'],
      [{ 'log.md': '# Log\n\n## October 2026\n' }, 'log.md: log heading "## October 2026" is not YYYY-MM-DD'],
      [{ 'log.md': '# Log\n\n## 2026-10-01\n\n## 2026-10-26\n' }, 'log.md: log dates must be newest first'],
      [{ 'guides/index.md': '---\ntype: x\n---\n# Guides\n\n* [Start](start.md) - s.\n' }, 'guides/index.md: index.md must not have frontmatter'],
      [{ 'index.md': GOOD['index.md'].replace('okf_version: "0.2"', 'title: x') }, 'index.md: the root index.md frontmatter may only hold okf_version'],
      [{ 'guides/index.md': '# Guides\n' }, 'guides/start.md: not listed in guides/index.md'],
      [{ 'index.md': '---\nokf_version: "0.2"\n---\n# Docs\n* [Log](log.md) - c.\n' }, 'guides/index.md: not listed in index.md'],
      [{ 'guides/index.md': null }, 'guides/: no index.md'],
      [{ 'guides/index.md': '# Guides\n\n* [Start](start.md) - Get going.\n' }, 'guides/index.md: the entry for guides/start.md must repeat its description: "Getting `started`."'],
    ]
    for (const [over, problem] of cases) expect(checkBundle(bundle(over))).toContain(problem)
  })
})

describe('README tree', () => {
  test('follows index order and descriptions, aligned, without the log', () => {
    expect(renderTree(bundle())).toBe(['```', 'docs/', '└─ guides/      # How to.', '   └─ start.md  # Getting `started`.', '```'].join('\n'))
  })

  test('a README opts in with the markers; a stale block is reported and rewritten', () => {
    const docs = bundle()
    const readme = join(dirname(docs), 'README.md')
    expect(readmeTree(readme, docs)).toBeNull()
    writeFileSync(readme, `# App\n\n${TREE_START}\nold\n${TREE_END}\n\nMore.\n`)
    const stale = readmeTree(readme, docs)!
    expect(stale.current).toBe(false)
    expect(stale.text).toBe(`# App\n\n${TREE_START}\n${renderTree(docs)}\n${TREE_END}\n\nMore.\n`)
    writeFileSync(readme, stale.text)
    expect(readmeTree(readme, docs)!.current).toBe(true)
  })
})

describe("devboard's own docs", () => {
  for (const dir of ['docs', 'plugin/docs', 'devboard/docs']) {
    test(`${dir} is a conforming bundle`, () => {
      expect(checkBundle(join(REPO, dir))).toEqual([])
    })
  }

  test("the README's docs tree is current (bun plugin/templates/okf/okf.ts tree docs)", () => {
    expect(readmeTree(join(REPO, 'README.md'), join(REPO, 'docs'))?.current).toBe(true)
  })
})
