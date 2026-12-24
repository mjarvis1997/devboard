---
type: Reference
title: Trackers and code hosts
description: Read when mapping workflow moments to tracker actions (devboard track), setting up the project board, or working on the tracker and code-host seams.
resource: ../src/hosts.ts
tags: [devboard, tracker, github]
---

# Trackers and code hosts

devboard reaches issues only through the configured issue tracker and PRs only through the configured code host, the two seams in [`src/hosts.ts`](../src/hosts.ts).

- **Tracker**: lists open and recently closed issues and runs the [tracker](#tracker) actions it supports (`move`, `comment`, `assign`, which also claims an issue on launch and assigns it from Backlog).
- **Code host**: lists work PRs and merged PRs, reports the API budget for the page header, and runs the PR actions it supports (`create`, `ready`, `edit`, `comment`, `reply`, and `review`, a comment review with inline comments).
- Failures from either come back as one error type with a reason (`unauthenticated`, `not-found`, `unsupported`, `rate-limited` with when to retry, or `failed`); the board's backoff waits for a rate-limited one's reset.
- GitHub is the only kind of either for now ([`src/github/`](../src/github)); both run `gh` and share one GraphQL request per poll.
- The skills reach both through the [issue and PR commands](cli.md#issue-and-pr-commands).

## Tracker

The skills never set a project field by name. At each workflow moment they run `devboard track <moment> <issue>`, wherever they used to set Status, which runs the actions `tracker` maps to that moment, in order ([`src/tracker.ts`](../src/tracker.ts)). With no `tracker`, or a moment missing from it, nothing is written.

| Moment | Fired by |
| --- | --- |
| `filed` | `/devboard:issue` after creating an issue, `/refine` for split children that still need refining |
| `refined` | `/refine` when the issue is ready to plan, and for split children that are ready |
| `plan-started`, `plan-ready` | `/p` at its claim, and once the plan file is written (a re-plan fires both) |
| `work-started`, `work-ready` | `/work` at its claim, and after the PR is marked ready |

`refined` also records the issue as refined on this machine ([traces](traces.md#the-traces)), before the mapping runs: in any repo, with or without a config, and whatever `tracker` maps to it. It prints `#18 refined: recorded on this machine`, or a failure on stderr, still exiting 0.

Each action is an object with one key:

- `move`: `{ "field": "<name>", "option": "<name>" }` sets a single-select field of the `issues.project` board, adding the issue to the board first if it is not on it. `field` defaults to `Status`; field and option names match exactly.
- `comment`: `"<text>"` comments the text on the issue, as is.
- `assign`: `"<login>"` adds an assignee; `"me"` is the dev, as `devboard me` prints it (on GitHub `$GITHUB_USERNAME`, else the machine's own `gh` login), not `gh`'s `@me`, which in a session is often the bot account.

Errors and output:

- Config errors: unknown moments, unknown action keys, empty strings, and an action the configured tracker kind can't run (`tracker.plan-started[0]: move is not supported by the <kind> tracker`).
- `devboard track` prints one line per action (`#18 plan-started: Status → In Progress`, `… assigned mjarvis1997`, `… commented`), and a failed action as `#18 plan-started: Status → In Progress failed: <reason>` on stderr before going on to the next.
- In a session with `DEVBOARD_PORT` (one the board launched, or `rc` in a set-up repo), `track` then tells that board the moment ([server.md](server.md#moments)) and prints the line it answers with, such as `#56 review started (autoReview once)`; no board, an error, or no answer within 10 s prints nothing.
- Exits 0 whenever the moment is known, so a skill never stops on a tracker error or an unreachable board; 1 for an unknown moment.

Setting up the mapping:

- `/devboard:setup` builds it from the board's own states ([`devboard issue states`](cli.md#issue-and-pr-commands)), asking which state each moment moves to, or none.
- Example, this repo: `filed` → `Backlog`, `refined` → `To Do`, `plan-started` and `work-started` → `In Progress`, `work-ready` → `In Review`, each a `move` on `Status`. `plan-ready` has no action, so the issue stays `In Progress` while its plan waits for approval: `In Review` means finished work that waits for review, as on an agile board.

## Project board

- devboard finds the board by exact title among the repo owner's projects: the title must equal `issues.project`, case included.
- The board itself never reads it: stages come from the work PR, assignment, and this machine's sessions and plan file ([pipeline.md](pipeline.md)); only the [tracker](#tracker)'s `move` actions write to it.
- devboard needs no option names of its own: you set up the board's states by hand, as on any tracker, and the mapping names whichever ones you have, matched exactly.
- The account the sessions run as needs Write on the board ([repo-config.md](../../plugin/docs/repo-config.md#the-board)).
- [Doctor](doctor.md) fails when a `move` names a field or option the board doesn't have.
- `devboard status <n> [<status>]` prints or sets an issue's Status by hand.
