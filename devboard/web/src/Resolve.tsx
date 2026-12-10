import type { WaitingRow } from '../../src/waiting'
import { appLink } from './appLink'

const link = 'text-sky-400 hover:underline'

// How to resolve a waiting row: answer a session in the Claude app or tmux, read a ready plan on its page, or open the work PR.
export function Resolve({ row }: { row: WaitingRow }) {
  if (row.kind === 'review') {
    if (row.plan) {
      return (
        <a href={row.plan} target="_blank" rel="noreferrer" className={link}>
          plan
        </a>
      )
    }
    const pr = row.pr
    if (!pr) return null
    return (
      <a href={pr.url} target="_blank" rel="noreferrer" className={link}>
        PR #{pr.number}
      </a>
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
