// No tracked file outside plans/ and the doc logs says the project's old name or names a private repo or registry.
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('../..', import.meta.url).pathname
// Split so this file does not match itself.
const OLD_NAME = ['fac', 'tory'].join('')
const FORBIDDEN = [OLD_NAME, ['audio', 'filer'], ['store', 'front'], ['@mjarvis', '1997/'], ['npm.pkg.', 'github.com']].map((p) => (typeof p === 'string' ? p : p.join('')))
// An unrelated template repo whose name contains the old one.
const ALLOWED_WORDS = [`web-db-${OLD_NAME}`]
// The code and tests that find the old install to remove it, the setup skill's migration of old names,
// and this repo's own board title.
const ALLOWED_FILES = ['devboard/src/plugin.ts', 'devboard/src/plugin.test.ts', 'devboard/src/doctor.test.ts', 'plugin/skills/setup/SKILL.md', 'devboard.json']

const skipped = (file: string) => file.startsWith('plans/') || file === 'log.md' || file.endsWith('/log.md') || ALLOWED_FILES.includes(file)

function tracked(): string[] {
  const r = Bun.spawnSync(['git', 'ls-files'], { cwd: ROOT })
  if (r.exitCode !== 0) throw new Error('git ls-files failed')
  return r.stdout.toString().split('\n').filter(Boolean)
}

test('no tracked file uses a forbidden name', () => {
  const hits: string[] = []
  for (const file of tracked().filter((f) => !skipped(f))) {
    let text = readFileSync(join(ROOT, file), 'utf8').toLowerCase()
    for (const word of ALLOWED_WORDS) text = text.replaceAll(word, '')
    for (const name of FORBIDDEN) {
      if (text.includes(name)) hits.push(`${file}: ${name}`)
    }
  }
  expect(hits).toEqual([])
})
