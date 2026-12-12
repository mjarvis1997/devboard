// Alerts for cats that gained a need: one meow per batch, and a browser notification per cat on localhost.
import { issueRef } from '../../../src/issueId'
import type { Cat, Need, Target } from '../../../src/pets'
import { appLink } from '../appLink'
import { meow } from './meow'

const NEED_WORDS: Record<Need, string> = {
  food: 'is hungry: a permission prompt is waiting',
  water: 'is thirsty: a question is waiting',
  hungry: 'is hungry: idle over 5 min, waiting for your input',
  play: 'wants to play: waiting for your input',
  pets: 'wants pets: finished, close it',
}

// Notifications need a secure context, which over the tailnet's plain http means localhost only.
export const canNotify = () => window.isSecureContext && 'Notification' in window

export function openTarget(target: Target): void {
  const link = target.kind === 'session' ? appLink(target.url) : { href: target.url, target: '_blank' }
  if (link.target) window.open(link.href, link.target, 'noreferrer')
  else window.location.href = link.href
}

export function alertNeeds(cats: Cat[]): void {
  if (cats.length === 0) return
  meow()
  if (!canNotify() || Notification.permission !== 'granted') return
  for (const cat of cats) {
    if (!cat.need) continue
    const n = new Notification(`${cat.look.name} ${issueRef(cat.issue)}`, {
      body: [`${cat.look.name} ${NEED_WORDS[cat.need]}`, cat.title].filter(Boolean).join('\n'),
      tag: String(cat.issue),
    })
    n.onclick = () => {
      window.focus()
      if (cat.target) openTarget(cat.target)
      n.close()
    }
  }
}
