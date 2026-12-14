// Waiting rows under their owner's heading, shared by the board's strip and the cat room's whiteboard list.
import { issueRef } from '../../src/issueId'
import type { Snapshot } from '../../src/types'
import { groupByOwner, ownerAvatars, type WaitingRow } from '../../src/waiting'
import { Resolve } from './Resolve'

// `columns={1}` for a narrow container such as the cat room's whiteboard dialog.
export function WaitingGroups({ board, rows, columns = 2 }: { board: Snapshot; rows: WaitingRow[]; columns?: 1 | 2 }) {
  const avatars = ownerAvatars(board)
  return groupByOwner(rows, board.login).map(({ owner, rows }) => (
    <div key={owner ?? ''} className="mt-3">
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-amber-300">
        {owner ? (
          <>
            <img src={avatars.get(owner) ?? `https://github.com/${owner}.png?size=40`} alt="" className="h-5 w-5 rounded-full" />
            {owner}
          </>
        ) : (
          <span className="text-zinc-400">unclaimed</span>
        )}
      </h3>
      <ul className={`grid grid-cols-1 gap-2.5 ${columns === 2 ? 'sm:grid-cols-2' : ''}`}>
        {rows.map((r) => (
          <li key={r.key} className="min-w-0 rounded-lg bg-amber-400/8 px-3 py-2.5">
            <p className="text-[11px] font-semibold tracking-wide text-amber-400 uppercase">
              {r.issue !== null ? issueRef(r.issue) : 'session'} · {r.why}
            </p>
            {r.title && <p className="mt-0.5 text-sm leading-snug break-words text-zinc-50">{r.title}</p>}
            <div className="mt-1.5 text-xs text-zinc-400">
              <Resolve row={r} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  ))
}
