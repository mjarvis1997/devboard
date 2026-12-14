// /plan/<n>: the issue's local plan file, rendered read-only, live as its steps are ticked. What it shows: docs/devboard.md (The page).
import { useEffect, useMemo, useState } from 'react'
import { issueRef, type IssueId } from '../../src/issueId'
import type { PlanStep } from '../../src/types'
import { ago } from './Card'
import { renderPlan } from './planMarkdown'
import { CHIP, PANEL, STAGE_TONE } from './ui'
import { useBoard } from './useBoard'

type Loaded = { kind: 'loading' } | { kind: 'plan'; markdown: string; updatedAt: string; steps: PlanStep[] } | { kind: 'missing' } | { kind: 'error'; error: string }

// The plan body's markdown elements, styled for reading on a phone; Tailwind has no typography plugin here.
const PROSE = [
  'leading-relaxed text-zinc-300',
  '[&_h1]:mt-2 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-zinc-100',
  '[&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:scroll-mt-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-zinc-100',
  '[&_h3]:mt-5 [&_h3]:mb-1 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-zinc-200',
  '[&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-0.5',
  '[&_li:has(>input)]:list-none [&_li>input]:mr-1 [&_li>input]:-ml-5 [&_li>input]:accent-emerald-400',
  '[&_a]:text-sky-400 [&_a:hover]:underline',
  '[&_code]:rounded-md [&_code]:bg-zinc-800 [&_code]:px-1 [&_code]:text-[0.9em] [&_code]:text-zinc-200',
  '[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-zinc-900 [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0',
  '[&_blockquote]:border-l-2 [&_blockquote]:border-zinc-700 [&_blockquote]:pl-3 [&_blockquote]:text-zinc-400',
  '[&_table]:my-3 [&_table]:block [&_table]:overflow-x-auto [&_table]:rounded-lg [&_table]:ring-1 [&_table]:ring-zinc-800 [&_th]:border [&_th]:border-zinc-800 [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-zinc-800 [&_td]:px-2 [&_td]:py-1',
  '[&_strong]:text-zinc-100',
].join(' ')

export function Plan({ issue: n }: { issue: IssueId }) {
  const { board } = useBoard()
  const issue = board?.issues.find((i) => i.id === n)
  const [plan, setPlan] = useState<Loaded>({ kind: 'loading' })

  // Re-read when the board sees the ticks or the plan's presence change, so the page follows the work session.
  const changed = `${issue?.stepsDone}/${issue?.stepsTotal}/${issue?.hasPlan}/${issue?.stage}`
  useEffect(() => {
    let live = true
    fetch(`/api/plan/${encodeURIComponent(n)}`)
      .then(async (r) => {
        if (!live) return
        if (r.status === 404) return setPlan({ kind: 'missing' })
        if (!r.ok) return setPlan({ kind: 'error', error: `HTTP ${r.status}` })
        setPlan({ kind: 'plan', ...(await r.json()) })
      })
      .catch((e) => live && setPlan({ kind: 'error', error: e instanceof Error ? e.message : String(e) }))
    return () => {
      live = false
    }
  }, [n, changed])

  const html = useMemo(() => (plan.kind === 'plan' ? renderPlan(plan.markdown) : ''), [plan])

  // Jump to a #step-<n> in the URL once the plan has rendered.
  useEffect(() => {
    if (plan.kind === 'plan' && window.location.hash.length > 1) document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
  }, [plan.kind])

  useEffect(() => {
    document.title = `${issueRef(n)} plan · devboard`
  }, [n])

  const steps = plan.kind === 'plan' ? plan.steps : []
  const done = steps.filter((s) => s.done).length
  return (
    <div className="mx-auto max-w-3xl px-4 py-4 sm:py-6">
      <header className={`${PANEL} mb-6 text-sm`}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <a href={`/#${n}`} className="rounded-full bg-zinc-800 px-3 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700">
            ← board
          </a>
          {issue ? (
            <a href={issue.url} target="_blank" rel="noreferrer" className={`text-xs font-semibold tabular-nums hover:underline ${STAGE_TONE[issue.stage].text}`}>
              {issueRef(n)}
            </a>
          ) : (
            <span className="text-xs font-semibold text-zinc-400">{issueRef(n)}</span>
          )}
          {issue && (
            <span className={`${CHIP} ${STAGE_TONE[issue.stage].pill}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${STAGE_TONE[issue.stage].dot}`} />
              {STAGE_TONE[issue.stage].label}
            </span>
          )}
          {steps.length > 0 && (
            <span className={`${CHIP} bg-zinc-800 text-zinc-300`}>
              steps {done}/{steps.length}
            </span>
          )}
          {plan.kind === 'plan' && <span className="ml-auto text-xs text-zinc-500">updated {ago(plan.updatedAt)}</span>}
        </div>
        {issue && <h1 className="mt-2.5 text-lg leading-snug font-semibold text-zinc-50">{issue.title}</h1>}
      </header>
      {plan.kind === 'loading' && <p className="text-zinc-500">Loading…</p>}
      {plan.kind === 'error' && <p className={`${PANEL} text-red-400`}>Could not load the plan: {plan.error}</p>}
      {plan.kind === 'missing' && (
        <div className={`${PANEL} space-y-2`}>
          <p className="text-zinc-200">No plan for {issueRef(n)} on this machine.</p>
          <p className="text-zinc-400">Plans live on the machine that planned them, in its per-user plan folder, so another developer's plan does not show here.</p>
        </div>
      )}
      {plan.kind === 'plan' && <article className={PROSE} dangerouslySetInnerHTML={{ __html: html }} />}
    </div>
  )
}
