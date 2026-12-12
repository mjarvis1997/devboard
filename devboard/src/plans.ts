// The per-user plan store: where a repo's plans live, an issue's plan file, and what its checklist says.
// See docs/devboard.md#plans.
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { originUrl, repoKey } from './config'
import { devboardHome } from './home'
import type { IssueId } from './issueId'
import type { PlanStep, PlanSummary } from './stage'
import { hasApproachMarker } from './traces'

export function plansDir(root: string, env: Record<string, string | undefined> = process.env, home: string = homedir(), origin: (root: string) => string | null = originUrl): string {
  return join(devboardHome(env, home), 'plans', repoKey(origin(root), root))
}

export function ensurePlansDir(root: string): string {
  const dir = plansDir(root)
  mkdirSync(dir, { recursive: true })
  return dir
}

export function planFile(dir: string, issue: IssueId): string {
  return join(dir, `issue-${issue}.md`)
}

const ENTRY = /^\s*[-*]\s+\[( |x|X|✅)\]\s+(.*)$/

// The checklist under `## Steps`, up to the next `## ` heading.
export function parsePlan(markdown: string): PlanSummary {
  const steps: PlanStep[] = []
  let inSteps = false
  for (const line of markdown.split(/\r?\n/)) {
    if (/^##\s/.test(line)) {
      inSteps = /^##\s+Steps\s*$/.test(line)
      continue
    }
    if (!inSteps) continue
    const m = ENTRY.exec(line)
    if (!m) continue
    const text = m[2].trim()
    const link = /^\[([^\]]*)\]\([^)]*\)/.exec(text)
    const title = (link ? link[1] : text).replace(/^\d+\.\s+/, '').trim()
    steps.push({ title, done: m[1] !== ' ' })
  }
  return { steps, approachChoice: hasApproachMarker(markdown) }
}

export function readPlan(dir: string, issue: IssueId): { markdown: string; updatedAt: string; summary: PlanSummary } | null {
  const file = planFile(dir, issue)
  if (!existsSync(file)) return null
  // A plan deleted between the check and the read is as good as missing.
  try {
    const markdown = readFileSync(file, 'utf8')
    return { markdown, updatedAt: statSync(file).mtime.toISOString(), summary: parsePlan(markdown) }
  } catch {
    return null
  }
}
