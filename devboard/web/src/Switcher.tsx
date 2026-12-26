// The repo name in the header. See docs/board.md.
const NAME = 'text-lg font-semibold text-zinc-200'

export function Switcher({ repo }: { repo: string }) {
  return <span className={NAME}>{repo}</span>
}
