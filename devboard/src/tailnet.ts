// This machine's Tailscale MagicDNS name, for the URLs devboard prints; null without Tailscale.
import { existsSync } from 'node:fs'

const TAILSCALE_APP = '/Applications/Tailscale.app/Contents/MacOS/Tailscale'

export async function tailnetHost(): Promise<string | null> {
  const bin = Bun.which('tailscale') ?? (existsSync(TAILSCALE_APP) ? TAILSCALE_APP : null)
  if (!bin) return null
  try {
    const out = await new Response(Bun.spawn([bin, 'status', '--json'], { stdout: 'pipe', stderr: 'ignore' }).stdout).text()
    return (JSON.parse(out).Self?.DNSName as string | undefined)?.replace(/\.$/, '') || null
  } catch {
    return null
  }
}
