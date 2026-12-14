// Link props that open a session in its app. The Claude desktop app handles claude://claude.ai/<path>, and on a phone
// the app claims the https link itself; a claude:// link opens no tab. Any other app's link opens in a new tab.
export function appLink(url: string, mobile: boolean = /iPhone|iPad|Android/.test(navigator.userAgent)): { href: string; target?: string; rel?: string } {
  if (!mobile && url.startsWith('https://claude.ai/')) return { href: url.replace(/^https:\/\//, 'claude://') }
  return { href: url, target: '_blank', rel: 'noreferrer' }
}
