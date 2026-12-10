import { describe, expect, test } from 'bun:test'
import { headingId, renderPlan } from './planMarkdown'

describe('renderPlan', () => {
  test('raw HTML is shown as text, block and inline', () => {
    const html = renderPlan('# P\n\n<script>alert(1)</script>\n\nhi <img src=x onerror=alert(1)> there\n')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  test('step headings are anchored step-<n>, others slugged', () => {
    const html = renderPlan('## Step 2: Stages and server\n\n## Steps\n\n### Goal\n')
    expect(html).toContain('<h2 id="step-2">Step 2: Stages and server</h2>')
    expect(html).toContain('<h2 id="steps">Steps</h2>')
    expect(html).toContain('<h3 id="goal">Goal</h3>')
    expect(headingId('Step 10: X')).toBe('step-10')
  })

  test('✅, x, and blank ticks are disabled checkboxes', () => {
    const html = renderPlan('## Steps\n\n- [✅] [1. One](#step-1)\n- [x] 2. Two\n- [ ] 3. Three\n')
    expect(html.match(/<input type="checkbox" disabled checked>/g)).toHaveLength(2)
    expect(html.match(/<input type="checkbox" disabled>/g)).toHaveLength(1)
    expect(html).toContain('<a href="#step-1">1. One</a>')
  })

  test('outside links open in a new tab; javascript: links lose their href', () => {
    const html = renderPlan('[issue](https://github.com/o/r/issues/1) [bad](javascript:alert(1))\n')
    expect(html).toContain('<a href="https://github.com/o/r/issues/1" target="_blank" rel="noreferrer">issue</a>')
    expect(html).not.toContain('javascript:')
    expect(html).toContain('bad')
  })

  test('a scheme hidden behind whitespace or control characters is still refused', () => {
    for (const href of ['<\tjavascript:alert(1)>', '<java\tscript:alert(1)>', '<\u0001javascript:alert(1)>', 'data:text/html,x', 'vbscript:x']) {
      const html = renderPlan(`[bad](${href})\n`)
      expect(html).not.toContain('<a')
    }
  })

  test('relative links stay in the tab; a path that leaves the site opens in a new one', () => {
    expect(renderPlan('[card](/#5) [step](#step-2) [doc](docs/a.md)\n')).not.toContain('target=')
    expect(renderPlan('[out](/\\evil.com)\n')).toContain('target="_blank" rel="noreferrer"')
    expect(renderPlan('[out](//evil.com/x)\n')).toContain('target="_blank" rel="noreferrer"')
  })
})
