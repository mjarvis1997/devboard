// Link props that open a session in the Claude app: the desktop app handles claude://claude.ai/<path>,
// and on a phone the app claims the https link itself. A claude:// link opens no tab.
export function appLink(url: string): { href: string; target?: string; rel?: string } {
  if (/iPhone|iPad|Android/.test(navigator.userAgent)) return { href: url, target: '_blank', rel: 'noreferrer' }
  return { href: url.replace(/^https:\/\//, 'claude://') }
}
