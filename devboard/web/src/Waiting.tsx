// Waiting rows under their owner's heading, shared by the board's strip and the cat room's whiteboard list.
import { issueRef } from '../../src/issueId'
import type { Snapshot } from '../../src/types'
import { groupByOwner, ownerAvatars, type WaitingRow } from '../../src/waiting'
import { Resolve } from './Resolve'

export function WaitingGroups({ board, rows }: { board: Snapshot; rows: WaitingRow[] }) {
  const avatars = ownerAvatars(board)
  return groupByOwner(rows, board.login).map(({ owner, rows }) => (
    <div key={owner ?? ''} className="mt-2">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-amber-300">
        {owner ? (
          <>
            <img src={avatars.get(owner) ?? `https://github.com/${owner}.png?size=40`} alt="" className="h-5 w-5 rounded-full" />
            {owner}
          </>
        ) : (
          <span className="text-zinc-400">unclaimed</span>
        )}
      </h3>
      <ul className="divide-y divide-amber-900/60">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-wrap items-baseline gap-x-2 py-1.5 text-sm">
            <span className="font-semibold text-amber-200">{r.issue !== null ? issueRef(r.issue) : 'session'}</span>
            {r.title && <span className="text-zinc-300">{r.title}</span>}
            <span className="font-medium text-amber-400">{r.why}</span>
            <Resolve row={r} />
          </li>
        ))}
      </ul>
    </div>
  ))
}
