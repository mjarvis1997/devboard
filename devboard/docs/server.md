---
type: Reference
title: Server
description: Read when working on the server's stations, its registry of running boards, its launch, claim, assign and stop endpoints, serving a branch, or who may reach it.
resource: ../src/server.ts
tags: [devboard, server, api]
---

# Server

The board's server ([`src/server.ts`](../src/server.ts)) reads stations and other boards on its 3 s tick, and launches, claims, stops and serves through a small JSON API.

## Stations

- The same 3 s tick reads each configured station's lock files from its `lockDir` into `stations`, `null` for a station that is not configured. The repo's own scripts write them; the plugin's dev-stack template writes `servers.lock` ([dev-stack.md](../../plugin/templates/docs/guides/dev-stack.md)).
- `testdb.holder` and `testdb.waiters` (oldest first; dead pids dropped) and `servers.holder`, each `{ pid, issue, branch, since }`.
- When a lock file has no `issue` (a run without `DEVBOARD_ISSUE`, or a ticket branch whose own `dev-stack.sh` predates the field), it is taken from a `<branchPrefix><id>-*` branch name; an `issue` that is not a valid issue id counts as none; otherwise it is a run from someone's own terminal.
- Stations are configured in [`devboard.json`](configuration.md#keys).

## Other boards

Servers stay one per repo, and share only a registry of which are running ([`src/boards.ts`](../src/boards.ts)).

- Every repo's board uses your one [`port`](configuration.md#port), so normally one runs at a time; another runs beside it only on a port given with `DEVBOARD_PORT`.
- Each server that is not a preview writes `~/.devboard/boards/<port>.json` (`{ name, port, pid, boot, root }`, `root` being the checkout it serves, under `DEVBOARD_HOME` when set) when it starts and removes it when it exits, so each user on a shared machine sees only their own boards.
- The 3 s tick reads that directory into the snapshot's `boards`, leaving out its own port and dropping (and deleting) an entry whose pid is gone or whose `boot`, the machine's boot time, is not the current one. A board that was killed drops out too, and one from before a reboot is never listed even when its pid now belongs to another process.
- The snapshot's `repo` is the board's own name; the page's [repo switcher](board.md#the-page) lists the others.
- `start`, `rc`, and `stop` read the entry for the port to tell this checkout's board from another's; an entry from before 0.38 has no `root`, so it counts as another's.
- A board running a devboard older than 0.12.0 never registers, so it is not listed until it is restarted on a newer one.

## Launching, claims, and release

`POST /api/launch { verb, issue }` (`issue` an issue id; a positive integer is still accepted) runs [`devboard-launch.sh`](sessions.md#launching-sessions) after these checks, each a 409 with the reason:

- the tmux session `<prefix>-<verb>-<issue>` already exists (or a launch of it is still starting);
- `refine`: the issue's stage is not `todo`;
- `review`: the stage is not `work_review` (no open, ready work PR), the issue is not assigned to `GITHUB_USERNAME` (reviews run only on your own issues), or a `review` session on it is live and not idle ("already reviewing"). An idle review session has posted, so it is stopped and replaced rather than refused; the new session shows as starting before the stop, so a second click meanwhile is refused, one that already exited in tmux is just replaced, and any failure before the old session is gone (such as a stop that fails or an unreadable profile) keeps it as it was and answers 500;
- `plan`/`work`/`refine`: the issue is assigned to someone other than `GITHUB_USERNAME`. Your own claim does not block, so resume and re-plan work. An unassigned open issue is not in the lanes, so it can't be launched from the board: take it with **Assign to me** in Backlog first;
- `plan` while a `work` session is live on the issue, or `work` while a `plan` session on it is not idle: both edit the plan file, and an idle plan session has written its plan (the card hides the button too). Also `work` while a `review` session on it is not idle, since a Re-work turns the PR the review is reading back to draft;
- `work` when this machine has no plan file for the issue and it has no open work PR ("plan it here first"). With an open work PR, **Resume** and **Re-work** launch without the plan and go by the PR's review feedback;
- `serve` while the dev servers serve a different issue: 409 with `confirm: true`; repeat with `confirm: true` to replace it (serving is last-one-wins).

**The assignee is the cross-dev claim.**

- Before a `refine`, `plan`, or `work` launch the server assigns the issue to `GITHUB_USERNAME` (your GitHub username, from `devboard start`).
- The profile's token makes the assignment, so devboard never needs a personal token; a personal `gh auth login` on the machine is not required.
- It never touches the project; the skills' [tracker](trackers.md#tracker) moments do. `serve` and `review` claim nothing.

Other endpoints:

- `POST /api/assign { issue }` assigns an issue in Backlog to `GITHUB_USERNAME` with the profile's token, then re-polls GitHub so it moves to To Do at once. 409 when `GITHUB_USERNAME` is unset, or when the issue is not in the board's current Backlog (assigned since, or closed), so a stale page can't take a claim.
- `POST /api/session { runner }` starts a [free session](sessions.md#free-sessions) with a runner named in the board's profile (`claude` without a profile): 400 for any other name. It claims nothing and skips every `/api/launch` check, so `GITHUB_USERNAME` is not needed. Two at once can pick the same number; the second then fails as already running.
- `POST /api/stop { verb, issue }` kills a `plan`, `work`, `refine`, or `review` session's tmux session, and `{ verb: "session", issue: <n> }` a free session's.

## Moments

`POST /api/moment { moment, issue }` is how a skill's `devboard track <moment> <issue>` tells the board, best-effort, from a session with `DEVBOARD_PORT` ([trackers.md](trackers.md#tracker)). 400 for an unknown moment or issue id; every moment but `work-ready` gets `{ ok: true }` and nothing else.

On `work-ready`, the board applies its profile's `autoReview` ([Profiles](configuration.md#profiles)):

- `off` (or no profile): `{ ok: true }`. A profiles file it can't read answers with a line saying so and starts nothing.
- Otherwise it re-polls GitHub with a poll that starts after the moment arrived (waiting out one already in flight, which may predate the ready), so the PR's ready state is current, then runs the `review` launch checks above (your own issue, in `work_review`, no review already working). With `once`, a work PR already in `<state folder>/devboard-reviews.json` is skipped.
- On a start it records `{ issue, pr, at }` there and launches the review in the background, since the launch waits for the harness; a launch that fails takes the record back out, so `once` tries again on the next ready.
- It answers `{ ok: true, line }`, the line saying what it started or why it didn't (`#56 review started (autoReview once)`, or the refusal), which `track` prints. While GitHub is paused by the rate limit, the stage may still read `working`, so it is skipped with that reason; **Review** on the card still works.

## Serving

A serve is one thing with one stop.

- **Serve** launches `<prefix>-serve-<id>`, which runs the [`serve`](../../plugin/skills/serve/SKILL.md) skill: it checks the branch out in a `serve-<id>` worktree and starts the dev servers. The session then shows as **serving #n** and stays up for follow-ups (restart the backend, look at a log) while you test.
- The served app has a tailnet URL only with Tailscale running; on localhost it works without it.
- **Stop serving** (on the served card, in the Dev servers station, and on the serve session; `POST /api/serve-stop`, or `/api/stop` with `verb: "serve"`) is done by devboard directly, without a Claude session:
  1. kills every `<prefix>-serve-*` session;
  2. runs the station's `down` command (for example `bin/dev/dev-stack.sh down`);
  3. removes the served checkout recorded in `servers.lock`'s `root` with `git worktree remove --force --force`, but only when it is under `serveWorktreePrefix` or the old default `.claude/worktrees/serve-`.
- Without the servers station, `serve` launches and Stop serving are refused (409).
- Serving a different issue (after the confirm) stops the current serve the same way first.
- `/devboard:serve stop` in a terminal session still works as before.

## Who can reach it

- The server only answers loopback and Tailscale addresses (`100.64.0.0/10`, `fd7a:115c:a1e0::/48`), since by default it listens on `0.0.0.0`.
- With `host` set to `127.0.0.1` behind a forwarder, every request is loopback, so the forwarder decides ([Settings](configuration.md#host)).
- POSTs must be `Content-Type: application/json` so another site's page cannot trigger a launch. With `curl`, pass `-H 'Content-Type: application/json'`.
