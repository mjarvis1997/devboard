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

// Same-page anchors, relative paths, and http(s)/mailto only, so a plan cannot carry a javascript: link.
function safeHref(href: string): string | null {
  return /^(https?:|mailto:|#|\/|\.)/i.test(href) || !/^[a-z][a-z0-9+.-]*:/i.test(href) ? href : null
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
      const external = !safe.startsWith('#') && !safe.startsWith('/')
      const t = title ? ` title="${escapeHtml(title)}"` : ''
      return `<a href="${escapeHtml(safe)}"${t}${external ? ' target="_blank" rel="noreferrer"' : ''}>${inner}</a>`
    },
  },
})

// `[✅]` is the workflow's tick; marked's task lists only know `[x]`.
export function renderPlan(markdown: string): string {
  return marked.parse(markdown.replace(/^(\s*[-*+]\s+)\[✅\]/gmu, '$1[x]'), { async: false })
}
