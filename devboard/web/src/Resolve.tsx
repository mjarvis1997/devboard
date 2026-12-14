import type { WaitingRow } from '../../src/waiting'
import type { Session } from '../../src/types'
import { appLink } from './appLink'
import { useSupports } from './runners'

const link = 'text-sky-300 hover:underline'

// How to resolve a waiting row: answer a session in its runner's app or tmux, read a ready plan on its page, or open the work PR.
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
  return <AnswerSession session={row.session} />
}

// A runner without an app is answered in tmux alone.
function AnswerSession({ session: s }: { session: Session }) {
  const app = useSupports(s)?.join?.app
  const attach = <code className="rounded-md bg-zinc-800 px-1 text-zinc-300">tmux attach -t {s.name}</code>
  if (!app) return <span>answer with {attach}</span>
  return (
    <span>
      answer in the{' '}
      {s.joinUrl ? (
        <a {...appLink(s.joinUrl)} className={link}>
          {app}
        </a>
      ) : (
        `${app} (Code)`
      )}
      , or {attach}
    </span>
  )
}
