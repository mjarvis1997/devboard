---
okf_version: "0.2"
---

# devboard reference

These pages are written for agents: terse, one topic each, read when a link sends you to one. People start at the [docs home](../../docs/index.md). This folder is an OKF v0.2 bundle ([devboard profile](../../plugin/docs/okf.md)), checked by `src/okf.test.ts`.

# Getting started

* [Install, upgrade, preview, release](install.md) - Read when installing or upgrading devboard, upgrading past a version that needs a change from you, trying an unreleased build or branch (install-local, bun run preview, UI dev mode), or releasing.

# Running

* [Starting and stopping](starting.md) - Read when starting the board (devboard start), starting your own session (devboard rc, _rc), or stopping the board (devboard stop).
* [devboard.json, profiles, settings](configuration.md) - Read when writing a repo's devboard.json (committed or per-user) or running without one, choosing the GitHub account and token sessions run as (~/.devboard/profiles.json, its env file, repo access), setting the board's port, host, or remoteUrl (~/.devboard/settings.json), or running on a machine several users share.
* [Trackers and code hosts](trackers.md) - Read when mapping workflow moments to tracker actions (devboard track), setting up the project board, or working on the tracker and code-host seams.
* [doctor](doctor.md) - Read when running devboard doctor or acting on one of its lines.
* [CLI](cli.md) - Read when looking up a devboard subcommand, the issue and PR commands the skills use, or the helpers that print config, links, plan paths, branches, and worktrees.

# The board

* [The board](board.md) - Read when working on or explaining the board's page and plan page, a ticket's path through the board's buttons, or how several devs share issues.
* [Cat room](cat-room.md) - Read when working on the /pets cat room, its zones, needs, alerts, or sounds.
* [Pipeline stages](pipeline.md) - Read when working on how the server polls GitHub, how an issue's stage is derived, the /api/state snapshot, or the GraphQL rate-limit budget.
* [Plans](plans.md) - Read when locating, reading, or writing a plan file, or working on how the board reads one.
* [Traces](traces.md) - Read when working on what the skills leave behind for the board to read (issue ids, work branches, the approach marker, worktrees, tracker actions) or the helpers that write them.
* [Worktrees](worktrees.md) - Read when making or removing a session's worktree (devboard worktree add|remove), or working on where sessions' worktrees live.
* [Sessions](sessions.md) - Read when working on the sessions registry and session states, the hooks sessions post to the board, the Join link, or how the board launches a session in tmux.
* [Runners](runners.md) - Read when working on the runner seam, or running sessions in Claude Code or Antigravity.
* [Server](server.md) - Read when working on the server's stations, its registry of running boards, its launch, claim, assign and stop endpoints, serving a branch, or who may reach it.

# History

* [Update log](log.md) - Changes to this documentation bundle.
