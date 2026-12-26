---
type: Reference
title: Cat room
description: Read when working on the /pets cat room, its zones, needs, alerts, or sounds.
resource: ../src/pets.ts
tags: [devboard, pets, ui]
---

# Cat room (/pets)

`/pets` is a second page over the same live state, drawn as a cozy isometric lofi study room in three.js with no labels or panels: each in-flight issue is a cat at the spot for its stage, and a need bubble over a cat means its Claude session is waiting on you.

- The model (zones, needs, click targets) is the pure [`src/pets.ts`](../src/pets.ts); the page and scene are in [`web/src/pets/`](../web/src/pets/Pets.tsx), and three.js is loaded only on this page.
- A cat's state is learned from where it is. With a mouse, hovering a cat previews its card along the bottom and clicking pins it; hovering a piece of furniture names the spot, except the basket, which previews the PR heatmap. On a phone a tap opens the card.
- A cat's card shows its issue's card from the main page, the same component.

## Zones

| Stage | Zone | The cat |
| --- | --- | --- |
| Teammate's issue, any stage | Teammates' bed | naps |
| To do | Bed | naps |
| To do, refining | Mirror | grooms itself |
| Planning | Map | reads the map |
| Plan ready, Work review | Door | waits by the door (on you) |
| Working | Desk | types on the laptop |

- A To Do cat goes to the mirror while its refine session is starting, running, waiting, idle, or finished but still open, and walks back to its bed once the session ends.
- Cats are low-poly figures: one walks or hops to its new spot when its stage changes, and pops in or out when it appears or leaves.
- Teammates' open issues nap in the rose teammates' bed beside the lavender To Do bed, whatever their stage.
- A cat's coat and name come from a hash of the issue id (a GitHub issue's number itself), so a cat looks the same on every device and after a reload.

## Needs

From the issue's most urgent live session (refine, plan, work, or serve):

| Session | Need |
| --- | --- |
| permission prompt | **food** |
| question | **water** |
| idle, waiting for input, or serving a branch to try | **yarn** (play) |
| idle for over 5 minutes (so the page meows again) | **drumstick** (hungry) |
| finished, to close | **heart** (pets) |

- With no session need, a cat whose plan or work review is waiting on you is bored and shows **yarn** too.
- `starting` and `running` sessions need nothing, and a cat whose session is busy is never bored.
- In the board's status-light colours: a cat with a need shows its emoji in an amber thought bubble over an amber ring; a cat whose session is starting or running gets an emerald ring.
- A teammate's waiting cat (a review whose issue's first assignee is another dev, by the main page's ownership in `src/waiting.ts`) keeps the amber ring but has no bubble.
- Sessions are always yours, since a devboard only sees its own machine's; with your login unknown, every cat counts as yours.

## Cards

- With a mouse, hovering a cat previews its card in the same spot the pinned card uses, and clicking pins it. While a card is pinned (or the whiteboard list is open), hovering another cat or server shows that one's card until the pointer leaves, and the selection ring follows whichever card is on screen. On a phone a tap opens the card, with no preview.
- The card (a sheet along the bottom on a phone) shows the cat's name, where it is and what that means, a status line in the board's session colours (yellow with its need when it waits on you, green with the verb while a session is starting or running; a server's hover tooltip shows the same dot), then the board's card for its issue (`web/src/Card.tsx`, the same component as the main page, so its labels, avatar, badges, step bar, `plan` · `work #n` links, live session lines, and buttons match, with the same confirm prompts and inline errors).
- **Join** leads its buttons for the session that produced its need (else any live session with a Remote Control URL). A plan-review cat with no session URL targets the board's plan page when this machine has the plan, for example from its notification. A generic cat has none.
- Clicking elsewhere or Escape closes the card.

## Furniture

- **Scratching post** (test DB): the holder scratches it and the queue sits beside it in order.
- **Cat tree** (dev servers): the serving issue's cat perches on top, and clicking the tree opens the served app on `:3000`.
- A cat at a station is drawn there instead of in its zone; a lock taken outside a ticket session is a plain grey cat whose card says "Someone's terminal".
- **Basket**: the recently completed issues sleep in it, at most 12. Its cats can't be hovered or clicked one by one; the basket and the pile on it act as one spot. Hovering it previews the main page's **Activity** heatmap near the top of the room, clear of the basket, and clicking pins it like a cat's card.
- **Waiting-on-you whiteboard**: beside the door hangs the board's **Waiting on you** list (the same rows, from [`src/waiting.ts`](../src/waiting.ts)), handwritten with `#n`, the reason, and the title under each owner's avatar and username, grouped and ordered like the main page (you first, other devs alphabetically, unclaimed last), six rows at most with a "+n more".
  - An avatar that can't load (for example the `github.com/<login>.png` fallback, which may fail CORS) is drawn as the owner's initial.
  - An amber light over it pulses and washes the wall while anything is waiting, and is dark when nothing is.
  - Clicking the whiteboard opens the full list, grouped by owner like the main page, with the same links to resolve each row.
- **Session servers**: each Claude session is a big server along the left wall, live ones first (a row on the floor, then a row stacked on top, eight at most).
  - Its light strips, floor glow, and screen face are in the board's status-light colours: green and steaming while it is starting or running, yellow when it is waiting or idle (it needs you), dark once ended.
  - The screen names its verb and issue; hovering previews its session card and clicking pins it, like a cat's: the session's name, its issue, its state in the same colours with its last event, and, like a row of the main page's Sessions list, **Join** (greyed out, with the reason in its tooltip, while a live session has no Remote Control URL yet; a [branch preview](install.md#previewing-a-branch) never gets one, since its hooks go to your own board) and **Stop** (**Close** once its skill is done; **Stop serving** for a serve).
  - Clicking a server also rings its issue's cat.

## Alerts

- When one of your cats (not a teammate's) gains a new need while the page is open, the page meows loudly (synthesised with Web Audio, with the radio dipped for a moment so it is heard) and, on `localhost`, shows a browser notification that opens the cat's target. Loading or reloading the page never alerts.
- Sound and notifications are on by default, but browsers keep audio locked until you interact: the first click or keypress anywhere on the page unlocks audio and asks for notification permission; until then the speaker icon in the header pulses amber.
- Notifications need a secure context, so over the tailnet's plain http only the meow plays (the icon's tooltip says so).
- The mute state is remembered in the browser's `localStorage`.

## Zoom and pan

- The mouse wheel (or a trackpad pinch) zooms toward the cursor and a drag pans; on a phone, pinch with two fingers to zoom and drag to pan.
- Zoom runs from 1× (the whole room) to 3× and starts at 1.3×; the last zoom is remembered in the browser's `localStorage`.

## Ambience

- The window's sky follows the local clock, the wall clock shows the real time, and a lava lamp glows on top of the bookshelf.
- **Radio**: the record player, or the now-playing chip, tunes in a free lofi hip-hop internet radio station, moving to the next station in [`src/radio.ts`](../src/radio.ts) if one is down, and the chip shows the song and artist. Browsers can't read a stream's titles, so the page polls `GET /api/radio/<station>` every 20 s while it plays, and the server reads the stream's ICY metadata (cached 15 s, known stations only).
- Under the radio plays a faint city generated with Web Audio (no audio files): street rumble, the odd passing car, and rain now and then. It is off on load because browsers block autoplay, and the header's sound button mutes it along with the meow.
- **Spot sounds**, decided by `soundingSpots` in [`src/pets.ts`](../src/pets.ts): keyboard typing at the desk, a purr at the mirror, paper rustles and pencil strokes at the map, and claws on sisal at the scratching post, each while a cat there has a session starting or running (at the post only the holder counts, never the queue), plus a low hum at the cat tree whenever a cat perches there, i.e. while the dev servers are up.
  - A spot plays once however many cats are there; the beds, door, and basket stay silent; the mat is only a rug now that no stage sits there.
- All are synthesised with Web Audio, wait for audio to be unlocked, and follow the mute button.
