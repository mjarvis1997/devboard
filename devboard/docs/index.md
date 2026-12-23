---
okf_version: "0.2"
---

# devboard reference

These pages are written for agents: terse, one topic each, read when a link sends you to one. People start at the [docs home](../../docs/index.md). This folder is an OKF v0.2 bundle ([devboard profile](../../plugin/docs/okf.md)), checked by `src/okf.test.ts`.

# Getting started

* [Install](install.md) - Read when installing devboard, checking its version, or installing an unreleased build from a clone.
* [Upgrading](upgrading.md) - Read when upgrading devboard across a version that needs a change to your config, profiles, or scripts.
* [Releasing](releasing.md) - Read when releasing devboard, or when a release run fails.

# Running

* [Starting and stopping](starting.md) - Read when starting the board (devboard start), starting your own session (devboard rc, _rc), or stopping the board (devboard stop).
* [Profiles](profiles.md) - Read when choosing which GitHub account sessions and boards run as, writing ~/.devboard/profiles.json or a profile's env file, or picking a profile's token.
* [Settings](settings.md) - Read when setting the board's port, its listening address, or the URL other devices reach this machine at (~/.devboard/settings.json).
* [Running on a shared machine](shared-machine.md) - Read when running devboard on a Linux machine that several users share and reach from other devices: each user's install, port, host and remoteUrl, an HTTPS proxy, and what is skipped headless.
* [Configuration](configuration.md) - Read when writing or changing a repo's devboard.json (committed or per-user), or running devboard in a repo that has none.
* [Trackers and code hosts](trackers.md) - Read when mapping workflow moments to tracker actions (devboard track), setting up the project board, or working on the tracker and code-host seams.
* [doctor](doctor.md) - Read when running devboard doctor or acting on one of its lines.
* [CLI](cli.md) - Read when looking up a devboard subcommand, the issue and PR commands the skills use, or the helpers that print config, links, plan paths, branches, and worktrees.
* [Previewing a branch](preview.md) - Read when trying a devboard change before it is released (bun run preview), or running the board's UI in dev mode.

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
