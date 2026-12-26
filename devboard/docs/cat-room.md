---
type: Reference
title: Cat room
description: Read when working on the /pets cat room, its zones, needs, alerts, or sounds.
resource: ../src/pets.ts
tags: [devboard, pets, ui]
---

# Cat room (/pets)

`/pets` is a second page over the same live state, a cozy isometric lofi study room in three.js with no labels or panels: each in-flight issue is a cat at the spot for its stage, and a need bubble over a cat means its Claude session waits on you.

- The model (zones, needs, click targets) is the pure [`src/pets.ts`](../src/pets.ts); the page and scene are in [`web/src/pets/`](../web/src/pets/Pets.tsx), and three.js loads only on this page.
- A cat's state is learned from where it is. Hovering furniture names the spot, except the basket, which previews the PR heatmap. Cards: [Cards](#cards).

## Zones

| Stage | Zone | The cat |
| --- | --- | --- |
| Teammate's issue, any stage | Teammates' bed | naps |
| To do | Bed | naps |
| To do, refining | Mirror | grooms itself |
| Planning | Map | reads the map |
| Plan ready, Work review | Door | waits by the door (on you) |
| Working | Desk | types on the laptop |

- A To Do cat goes to the mirror while its refine session is starting, running, waiting, idle, or finished but open, and walks back to bed once the session ends.
- Cats are low-poly figures that walk or hop to a new spot when the stage changes, and pop in or out when they appear or leave.
- Teammates' open issues nap in the rose teammates' bed beside the lavender To Do bed, whatever their stage.
- A cat's coat and name come from a hash of the issue id (a GitHub issue's number itself), so it looks the same on every device and after a reload.

## Needs

From the issue's most urgent live session (refine, plan, work, or serve):

| Session | Need |
| --- | --- |
| permission prompt | **food** |
| question | **water** |
| idle, waiting for input, or serving a branch to try | **yarn** (play) |
| idle for over 5 minutes (so the page meows again) | **drumstick** (hungry) |
| finished, to close | **heart** (pets) |

- With no session need, a cat whose plan or work review waits on you is bored and shows **yarn** too. `starting` and `running` sessions need nothing, and a cat whose session is busy is never bored.
- In the board's status-light colours: a need shows its emoji in an amber thought bubble over an amber ring; a starting or running session gets an emerald ring.
- A teammate's waiting cat (a review whose issue's first assignee is another dev, by the main page's ownership in `src/waiting.ts`) keeps the amber ring without a bubble.
- Sessions are always yours, since a devboard sees only its own machine's; with your login unknown, every cat counts as yours.

## Cards

- With a mouse, hovering a cat previews its card along the bottom, where the pinned card goes, and clicking pins it. While a card is pinned (or the whiteboard list is open), hovering another cat or server shows that one's card until the pointer leaves, and the selection ring follows the card on screen. On a phone a tap opens the card, with no preview.
- The card (a bottom sheet on a phone) shows the cat's name, where it is and what that means, a status line in the board's session colours (yellow with its need when it waits on you, green with the verb while a session starts or runs; a server's hover tooltip shows the same dot), then the main page's card for its issue (`web/src/Card.tsx`, the same component, so labels, avatar, badges, step bar, `plan` · `work #n` links, live session lines, buttons, confirm prompts, and inline errors match).
- **Join** leads its buttons for the session that produced its need (else any live session with a Remote Control URL). A plan-review cat with no session URL targets the board's plan page when this machine has the plan, such as from its notification. A generic cat has none.
- Clicking elsewhere or Escape closes the card.

## Furniture

- **Scratching post** (test DB): the holder scratches it and the queue sits beside it in order.
- **Cat tree** (dev servers): the serving issue's cat perches on top, and clicking the tree opens the served app on `:3000`.
- A cat at a station is drawn there, not in its zone; a lock taken outside a ticket session is a plain grey cat whose card says "Someone's terminal".
- **Basket**: the recently completed issues sleep in it, at most 12. Its cats can't be hovered or clicked one by one; basket and pile act as one spot. Hovering previews the main page's **Activity** heatmap near the top of the room, clear of the basket; clicking pins it like a cat's card.
- **Waiting-on-you whiteboard**: beside the door hangs the board's **Waiting on you** list (the same rows, from [`src/waiting.ts`](../src/waiting.ts)), handwritten with `#n`, the reason, and the title under each owner's avatar and username, grouped and ordered like the main page (you first, other devs alphabetically, unclaimed last), six rows at most with a "+n more".
  - An avatar that can't load (such as the `github.com/<login>.png` fallback, which may fail CORS) is drawn as the owner's initial.
  - An amber light over it pulses and washes the wall while anything waits, dark otherwise.
  - Clicking it opens the full list, grouped by owner, with the main page's links to resolve each row.
- **Session servers**: each Claude session is a big server along the left wall, live ones first (a row on the floor, then a row stacked on top, eight at most).
  - Light strips, floor glow, and screen face use the status-light colours: green and steaming while starting or running, yellow when waiting or idle (it needs you), dark once ended.
  - The screen names its verb and issue; hovering previews its session card and clicking pins it, like a cat's: the session's name, issue, state in the same colours with its last event, and, like a row of the main page's Sessions list, **Join** (greyed out, with the reason in its tooltip, while a live session has no Remote Control URL yet; a [branch preview](install.md#previewing-a-branch) never gets one, since its hooks go to your own board) and **Stop** (**Close** once its skill is done; **Stop serving** for a serve).
  - Clicking a server also rings its issue's cat.

## Alerts

- When one of your cats (not a teammate's) gains a new need while the page is open, it meows loudly (synthesised with Web Audio, the radio dipped a moment so it is heard) and, on `localhost`, shows a browser notification that opens the cat's target. Loading or reloading never alerts.
- Sound and notifications are on by default, but browsers lock audio until you interact: the first click or keypress unlocks audio and asks for notification permission; until then the header's speaker icon pulses amber.
- Notifications need a secure context, so over the tailnet's plain http only the meow plays (the icon's tooltip says so).
- Mute is remembered in `localStorage`.

## Zoom and pan

The mouse wheel (or a trackpad pinch) zooms toward the cursor and a drag pans; on a phone, pinch to zoom and drag to pan. Zoom runs from 1× (the whole room) to 3×, starts at 1.3×, and the last zoom is remembered in `localStorage`.

## Ambience

- The window's sky follows the local clock, the wall clock shows the real time, and a lava lamp glows on the bookshelf.
- **Radio**: the record player, or the now-playing chip, tunes a free lofi hip-hop internet radio station, moving to the next in [`src/radio.ts`](../src/radio.ts) if one is down; the chip shows song and artist. Browsers can't read a stream's titles, so the page polls `GET /api/radio/<station>` every 20 s while playing, and the server reads the stream's ICY metadata (cached 15 s, known stations only).
- Under the radio plays a faint city generated with Web Audio (no audio files): street rumble, the odd passing car, and rain now and then. Off on load because browsers block autoplay; the header's sound button mutes it with the meow.
- **Spot sounds**, decided by `soundingSpots` in [`src/pets.ts`](../src/pets.ts): typing at the desk, a purr at the mirror, paper rustles and pencil strokes at the map, and claws on sisal at the scratching post, each while a cat there has a session starting or running (at the post only the holder counts, never the queue), plus a low hum at the cat tree whenever a cat perches there, i.e. while the dev servers are up.
  - A spot plays once however many cats are there; the beds, door, and basket stay silent; the mat is only a rug now that no stage sits there.
- All are synthesised with Web Audio, wait for audio to unlock, and follow the mute button.
