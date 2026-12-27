---
type: Reference
title: Server
description: Read when working on the server's stations, how one server serves several repos (routing, the joined list, /_devboard), its launch, claim, assign and stop endpoints, serving a branch, or who may reach it.
resource: ../src/server.ts
tags: [devboard, server, api]
---

# Server

The board's server ([`src/server.ts`](../src/server.ts)) serves every joined repo under its own prefix, reads stations on its 3 s tick, and launches, claims, stops, and serves through a small JSON API.

## Stations

- The 3 s tick reads each configured station's lock files from its `lockDir` into `stations`, `null` for a station not configured ([`devboard.json`](configuration.md#keys)). The repo's own scripts write them; the plugin's dev-stack template writes `servers.lock` ([dev-stack.md](../../plugin/templates/docs/guides/dev-stack.md)).
- `testdb.holder` and `testdb.waiters` (oldest first; dead pids dropped) and `servers.holder`, each `{ pid, issue, branch, since }`.
- A lock file with no `issue` (a run without `DEVBOARD_ISSUE`, or a ticket branch whose own `dev-stack.sh` predates the field) takes it from a `<branchPrefix><id>-*` branch name; an `issue` that isn't a valid issue id counts as none; otherwise it is a run from someone's own terminal.

## Several repos

One server on your [`port`](configuration.md#port) serves every repo you run `devboard start` in; another runs beside it only on a port given with `DEVBOARD_PORT`.

- **Repo and Board.** Each joined checkout is a `Repo` ([`src/repo.ts`](../src/repo.ts): its key, root, config, state, plans and refined folders, and its hosts, whose `gh` runs in the checkout) and a `Board` ([`src/board.ts`](../src/board.ts): its sessions registry, snapshot, listeners and polls). Server code reads only its `Repo`: at startup the server calls `forbidSingletons()`, after which `config()`, `repoRoot()` and `stateDir()` with no argument throw.
- **Routing.** A repo's board, pages and API live under `/<owner>/<repo>/` (its `repoKey`, `local/<name>` without a GitHub origin): `/<owner>/<repo>/api/…` and `/<owner>/<repo>/hooks/<event>`. An unknown prefix on `api` or `hooks` is a 404 listing the joined keys. Built assets stay at `/assets/…`. `/` redirects to the repo whose page was opened last, else the first one up; with none up it lists the `gone` and `failed` ones, and with none joined it says to run `devboard start`. The page of a repo that isn't up redirects to `/`.
- **Unprefixed hooks.** `POST /hooks/<event>`, from a session launched before hooks carried the repo, goes to the joined repo whose root holds the payload's `cwd` (worktrees included); with none, it is dropped with `ok`.
- **The joined list.** `~/.devboard/joined/<port>.json` (`{ repos: [{ key, root }], last }`, under `DEVBOARD_HOME`) remembers the repos across restarts. On start the server rejoins each: a checkout that is gone shows as `gone`, one whose config fails as `failed` with the error, and neither stops the others. A preview reads and writes none.
- **Polling.** A board with an open page (an `/api/events` stream) polls the tracker and the heatmap every 60 s, one without every 5 min; the first page to open polls at once when the last poll is older than 60 s. Sessions and locks stay on the 3 s tick for every board. Every refresh (a hook or a poll) also closes the board's [finished sessions](sessions.md#states) ([`src/finished.ts`](../src/finished.ts)), once each, retrying a failed close on the next one; a board does this only once started, so one built in a test never stops a session.

The server's own endpoints are under `/_devboard/`, which no GitHub owner can clash with:

- `GET /_devboard/info`: `{ profile, port, pid, preview }`.
- `GET /_devboard/repos`: `[{ key, name, root, state: up|failed|gone, error?, attention }]`, `attention` being the board's waiting sessions ([`src/attention.ts`](../src/attention.ts)).
- `POST /_devboard/join { root }`, from loopback only, since it names a path on the machine. It answers `{ ok, key, already }`, or a 409 when the folder is missing or not a git checkout, its config fails to load, its key is already up from another checkout (remove that first; a `gone` or `failed` one is replaced), or another joined repo uses its `sessionPrefix` (two repos sharing one would adopt each other's tmux sessions).
- `POST /_devboard/remove { key }`, from the page too: stops that board's polls and drops it from the list; its sessions keep running.

## Launching, claims, and release

`POST /api/launch { verb, issue }` (`issue` an issue id; a positive integer is still accepted) runs [`devboard-launch.sh`](sessions.md#launching-sessions) after these checks, each a 409 with the reason:

- the tmux session `<prefix>-<verb>-<issue>` already exists (or a launch of it is still starting);
- `refine`: the stage isn't `todo`;
- `review`: the stage isn't `work_review` (no open, ready work PR), the issue isn't assigned to `GITHUB_USERNAME` (reviews run only on your own issues), or a `review` session on it is live and not idle ("already reviewing"). An idle review session has posted, so it is stopped and replaced, not refused (it covers a review that went idle but that the board hasn't closed yet): the new session shows as starting before the stop, so a second click meanwhile is refused; one that already exited in tmux is just replaced; and any failure before the old session is gone (a failed stop, an unreadable profile) keeps it as it was and answers 500;
- `plan`/`work`/`refine`: the issue is assigned to someone other than `GITHUB_USERNAME`. Your own claim doesn't block, so resume and re-plan work. An unassigned open issue isn't in the lanes, so can't be launched from the board: take it with **Assign to me** in Backlog first;
- `plan` while a `work` session is live on the issue, or `work` while a `plan` session on it isn't idle: both edit the plan file, and an idle plan session has written its plan (the card hides the button too). Also `work` while a `review` session on it isn't idle, since a Re-work turns the PR under review back to draft;
- `work` when this machine has no plan file for the issue and it has no open work PR ("plan it here first"). With an open work PR, **Resume** and **Re-work** launch without the plan and go by the PR's review feedback;
- `serve` while the dev servers serve a different issue: 409 with `confirm: true`; repeat with `confirm: true` to replace it (last one wins).

**The assignee is the cross-dev claim.** Before a `refine`, `plan`, or `work` launch the server assigns the issue to `GITHUB_USERNAME` (your GitHub username, from `devboard start`), with the profile's token, so devboard never needs a personal token or `gh auth login` on the machine. It never touches the project; the skills' [tracker](trackers.md#tracker) moments do. `serve` and `review` claim nothing.

Other endpoints:

- `POST /api/assign { issue }` assigns a Backlog issue to `GITHUB_USERNAME` with the profile's token, then re-polls GitHub so it moves to To Do at once. 409 when `GITHUB_USERNAME` is unset, or the issue isn't in the current Backlog (assigned since, or closed), so a stale page can't take a claim.
- `POST /api/session { runner }` starts a [free session](sessions.md#free-sessions) with a runner named in the board's profile (`claude` without a profile); 400 for any other name. It claims nothing and skips every `/api/launch` check, so needs no `GITHUB_USERNAME`. Two at once can pick the same number; the second fails as already running.
- `POST /api/stop { verb, issue }` kills a `plan`, `work`, `refine`, or `review` session's tmux session, and `{ verb: "session", issue: <n> }` a free session's.

## Moments

`POST /api/moment { moment, issue }` is how a skill's `devboard track <moment> <issue>` tells the board, best-effort, from a session with `DEVBOARD_PORT` ([trackers.md](trackers.md#tracker)). 400 for an unknown moment or issue id; every moment but `work-ready` gets `{ ok: true }` and nothing else.

On `work-ready` the board applies its profile's `autoReview` ([Profiles](configuration.md#profiles)):

- `off` (or no profile): `{ ok: true }`. A profiles file it can't read answers with a line saying so and starts nothing.
- Otherwise it re-polls GitHub with a poll starting after the moment arrived (waiting out one already in flight, which may predate the ready), so the PR's ready state is current, then runs the `review` launch checks above (your own issue, in `work_review`, no review working). With `once`, a work PR already in `<state folder>/devboard-reviews.json` is skipped.
- On a start it records `{ issue, pr, at }` there and launches the review in the background, since the launch waits for the harness; a failed launch removes the record, so `once` tries again on the next ready.
- It answers `{ ok: true, line }`, saying what it started or why not (`#56 review started (autoReview once)`, or the refusal), which `track` prints. While the rate limit pauses GitHub, the stage may still read `working`, so it is skipped with that reason; **Review** on the card still works.

## Serving

A serve is one thing with one stop.

- **Serve** launches `<prefix>-serve-<id>`, running the [`serve`](../../plugin/skills/serve/SKILL.md) skill: it checks the branch out in a `serve-<id>` worktree and starts the dev servers. The session then shows **serving #n** and stays up for follow-ups (restart the backend, read a log) while you test.
- The served app has a tailnet URL only with Tailscale running; localhost works without it.
- **Stop serving** (on the served card, in the Dev servers station, and on the serve session; `POST /api/serve-stop`, or `/api/stop` with `verb: "serve"`) is done by devboard directly, without a Claude session:
  1. kills every `<prefix>-serve-*` session;
  2. runs the station's `down` command (such as `bin/dev/dev-stack.sh down`);
  3. removes the served checkout recorded in `servers.lock`'s `root` with `git worktree remove --force --force`, only when it is under `serveWorktreePrefix` or the old default `.claude/worktrees/serve-`.
- Without the servers station, `serve` launches and Stop serving are refused (409).
- Serving a different issue (after the confirm) first stops the current serve the same way.
- `/devboard:serve stop` in a terminal session still works.

## Who can reach it

- The server only answers loopback and Tailscale addresses (`100.64.0.0/10`, `fd7a:115c:a1e0::/48`), since by default it listens on `0.0.0.0`.
- With `host` `127.0.0.1` behind a forwarder, every request is loopback, so the forwarder decides ([host](configuration.md#host)).
- POSTs must be `Content-Type: application/json`, so another site's page can't trigger a launch; with `curl`, pass `-H 'Content-Type: application/json'`.
