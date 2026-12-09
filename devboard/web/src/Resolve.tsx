import type { WaitingRow } from '../../src/waiting'
import { appLink } from './appLink'

const link = 'text-sky-400 hover:underline'

// How to resolve a waiting row: answer a session in the Claude app or tmux, or open the review's plan overview and PR.
export function Resolve({ row }: { row: WaitingRow }) {
  if (row.kind === 'review') {
    const pr = row.pr
    if (!pr) return null
    return (
      <span className="flex gap-3">
        {pr.overviewUrl && (
          <a href={pr.overviewUrl} target="_blank" rel="noreferrer" className={link}>
            plan
          </a>
        )}
        <a href={pr.url} target="_blank" rel="noreferrer" className={link}>
          PR #{pr.number}
        </a>
      </span>
    )
  }
  const s = row.session
  return (
    <span>
      answer in the{' '}
      {s.remoteUrl ? (
        <a {...appLink(s.remoteUrl)} className={link}>
          Claude app
        </a>
      ) : (
        'Claude app (Code)'
      )}
      , or <code className="text-zinc-300">tmux attach -t {s.name}</code>
    </span>
  )
}
