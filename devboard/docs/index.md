---
okf_version: "0.2"
---

# devboard reference

These pages are written for agents: terse, grouped by task, read when a link sends you to one; each `##` section of a page stands on its own. People start at the [docs home](../../docs/index.md). This folder is an OKF v0.2 bundle ([devboard profile](../../plugin/docs/okf.md)), checked by `src/okf.test.ts`.

# Getting started

* [Install, upgrade, preview, release](install.md) - Read when installing devboard or checking its version, upgrading past a version that needs a change from you, trying an unreleased build or branch (install-local, bun run preview, UI dev mode), or releasing, or when a release run fails.
* [devboard.json, profiles, settings](configuration.md) - Read when writing a repo's devboard.json (committed or per-user) or running without one, choosing the GitHub account and token sessions run as (~/.devboard/profiles.json, its env file, repo access), setting the board's port, host, or remoteUrl (~/.devboard/settings.json), or running on a machine several users share (an HTTPS proxy, and what is skipped headless).
* [CLI, start/rc/stop, doctor](cli.md) - Read when looking up a devboard subcommand, starting the board server or adding a repo to it, or stopping it (devboard start, stop) or your own session (devboard rc, _rc), running devboard doctor or acting on one of its lines, or using the issue and PR commands the skills call, or the helpers that print config, links, plan paths, branches, and worktrees.

# Workflow state

* [Trackers, traces, plans, worktrees](trackers.md) - Read when mapping workflow moments to tracker actions (devboard track), setting up the project board, working on the tracker and code-host seams, or on what the skills leave for the board to read (issue ids, work branches, the approach marker, refined markers, plan files, session worktrees and devboard worktree add|remove).

# The board

* [The board and its pipeline](board.md) - Read when working on or explaining the board's page and plan page, a ticket's path through the board's buttons, how several devs share issues, how the server polls GitHub and derives an issue's stage, the /api/state snapshot, or the GraphQL rate-limit budget.
* [Sessions and runners](sessions.md) - Read when working on the sessions registry and session states, the hooks sessions post to the board, the Join link, how the board launches a session in tmux, the runner seam, or running sessions in Claude Code or Antigravity.
* [Server](server.md) - Read when working on the server's stations, how one server serves several repos (routing, the joined list, /_devboard), its launch, claim, assign and stop endpoints, serving a branch, or who may reach it.
* [Cat room](cat-room.md) - Read when working on the /pets cat room, its zones, needs, alerts, or sounds.

# History

* [Update log](log.md) - Changes to this documentation bundle.
