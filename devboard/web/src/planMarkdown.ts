// A plan file's markdown as HTML for the plan page: raw HTML escaped (plans quote issue text and the page is on the
// tailnet), step headings anchored as `step-<n>`, ticks as disabled checkboxes. Format: docs/devboard.md#plans.
import { Marked, type Tokens } from 'marked'

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// GitHub-style: lower-case, punctuation dropped, spaces to `-`.
export function slug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-')
}

export function headingId(text: string): string {
  const step = /^Step (\d+):/.exec(text.trim())
  return step ? `step-${step[1]}` : slug(text)
}

// http(s), mailto, and same-site links only, judged as the browser reads the href (it drops leading control
// characters and spaces, tabs and newlines anywhere, and reads `\\` as `/`), so a plan cannot carry a javascript: link.
const BASE = 'http://plan.invalid'

function safeHref(href: string): { href: string; external: boolean } | null {
  let url: URL
  try {
    url = new URL(href, BASE)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'mailto:') return null
  return { href, external: url.origin !== BASE }
}

const marked = new Marked({
  gfm: true,
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag) {
      return escapeHtml(text)
    },
    heading({ tokens, depth, text }: Tokens.Heading) {
      return `<h${depth} id="${escapeHtml(headingId(text))}">${this.parser.parseInline(tokens)}</h${depth}>\n`
    },
    checkbox({ checked }: Tokens.Checkbox) {
      return `<input type="checkbox" disabled${checked ? ' checked' : ''}> `
    },
    link({ href, title, tokens }: Tokens.Link) {
      const inner = this.parser.parseInline(tokens)
      const safe = safeHref(href)
      if (safe === null) return inner
      const t = title ? ` title="${escapeHtml(title)}"` : ''
      return `<a href="${escapeHtml(safe.href)}"${t}${safe.external ? ' target="_blank" rel="noreferrer"' : ''}>${inner}</a>`
    },
  },
})

// `[✅]` is the workflow's tick; marked's task lists only know `[x]`.
export function renderPlan(markdown: string): string {
  return marked.parse(markdown.replace(/^(\s*[-*+]\s+)\[✅\]/gmu, '$1[x]'), { async: false })
}
