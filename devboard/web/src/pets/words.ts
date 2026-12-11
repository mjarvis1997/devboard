// What each spot and need means, in words for the cat card and tooltips.
import type { Need, Zone } from '../../../src/pets'

export type Activity = 'nap' | 'read' | 'wait' | 'type' | 'scratch' | 'perch' | 'queue' | 'sleep' | 'groom'

export const PLACE = {
  backlog: "Napping in the teammates' bed: a teammate's issue",
  bed: 'Napping in bed: to do',
  mirror: 'Grooming at the mirror: refining',
  map: 'Reading the map: planning',
  door: 'Waiting by the door: your review (plan or work)',
  desk: 'Typing at the desk: working',
  post: 'Scratching the post: has the test DB',
  queue: 'Waiting for the post: queued for the test DB',
  tree: 'Up the cat tree: on the dev servers',
  basket: 'Asleep in the basket: done',
}

export const ACTIVITY: Record<Zone, Activity> = { backlog: 'nap', bed: 'nap', mirror: 'groom', map: 'read', door: 'wait', desk: 'type' }

export const NEED_TEXT: Record<Need, string> = {
  food: 'Hungry: a permission prompt is waiting',
  water: 'Thirsty: a question is waiting',
  hungry: 'Hungry: idle over 5 min, waiting for you',
  play: 'Wants to play: idle, waiting for you',
  pets: 'Wants pets: finished, close the session',
}
