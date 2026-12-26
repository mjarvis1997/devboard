// Color for the commands people run by hand; see docs/cli.md#output.
export type Paint = Record<'bold' | 'dim' | 'red' | 'green' | 'yellow' | 'cyan', (s: string) => string>

const id = (s: string) => s

export const plain: Paint = { bold: id, dim: id, red: id, green: id, yellow: id, cyan: id }

const sgr = (open: number, close: number) => (s: string) => `\x1b[${open}m${s}\x1b[${close}m`

export const ansi: Paint = { bold: sgr(1, 22), dim: sgr(2, 22), red: sgr(31, 39), green: sgr(32, 39), yellow: sgr(33, 39), cyan: sgr(36, 39) }

// On only at a terminal, and off for any non-empty NO_COLOR (no-color.org).
export function paintFor(stream: { isTTY?: boolean }, env: Record<string, string | undefined> = process.env): Paint {
  return stream.isTTY && !env.NO_COLOR ? ansi : plain
}

// The shared layout of start, rc, stop and preview: a bold headline, labelled URLs, dim hints.
export const headline = (parts: string[], p: Paint) => p.bold(parts.join(' · '))

// path: the repo's board below the server, /<key>/.
export function urlLines(port: number, remote: string | null, p: Paint, path = ''): string[] {
  const row = (label: string, url: string) => `  ${p.dim(label.padEnd(8))}${p.cyan(url)}`
  return [row('local', `http://localhost:${port}${path}`), ...(remote ? [row('remote', `${remote}:${port}${path}`)] : [])]
}

export const hint = (text: string, p: Paint) => `  ${p.dim(text)}`
export const warn = (text: string, p: Paint) => p.yellow(text)
export const error = (text: string, p: Paint) => p.red(text)
