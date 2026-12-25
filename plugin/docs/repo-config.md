---
type: Reference
title: Repo config
description: What the skills need from a repo's devboard.json - issues and code, tracker, sessionPrefix, branchPrefix, committed or per-user, the defaults without one, the servers station, and the board's states.
resource: ../../devboard/src/config.ts
tags: [setup, config]
---

# Repo config

What the skills need from the repo's `devboard.json`. Every key: devboard's [Configuration](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/configuration.md). The `workflow` object: [Workflow settings](workflow-settings.md).

## Without a config

The skills work in a repo with no `devboard.json` when its `origin` is on GitHub: GitHub defaults, no project board ([Running without a config](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/configuration.md#running-without-a-config)). Setup adds the board and its tracker moments, the workflow settings, and the dev servers.

## Keys the skills rely on

| Key | What |
| --- | --- |
| `issues`, `code` | Required. The tracker and code host: `"issues": { "kind": "github", "project": "<board title>" }` and `"code": { "kind": "github" }`; `project` is the GitHub project the tracker's `move` actions write to |
| `tracker` | Maps [moments](conventions.md#moments) to actions on the board and issue; without it the skills write nothing to the board. `/devboard:setup` builds it from the board's states ([Tracker](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/trackers.md#tracker)) |
| `sessionPrefix` | Unique among the machine's repos (for example `app` and `shop`), so tmux sessions don't collide |
| `branchPrefix` | Default `claude/`: the prefix of every branch the skills push. The board finds work PRs by it, so a team sharing a board commits it or agrees on one value; differing per-user configs can't see each other's work PRs |
| `stations.servers` | `up`, `down`, `appPort`, for `/devboard:serve`; without it serve replies the repo has nothing to serve. `up` and `down` usually run `dev-stack.sh` ([Setup output](setup-output.md)) |

- No port: the board's port is a per-user [setting](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/settings.md) in `~/.devboard/settings.json` (default 20000), the same for every repo, so one board runs at a time.
- Nothing about tokens or accounts ([Launching](conventions.md#account-and-main)).
- The app's own ports, compose project, and lock dir must be unique per repo too.
- The frontend dev server must listen on all interfaces and accept `.ts.net` hosts (Vite: `server.host: true`, `allowedHosts: ['.ts.net']`), so a served branch opens from a phone. Setup doesn't edit the frontend's config; its report states this when the repo has servers.

## Committed or per-user

| File | Use when |
| --- | --- |
| Per-user, `~/.devboard/repos/<owner>/<repo>/devboard.json` | Only you use devboard on the repo: nothing is committed, and every clone and worktree reads it |
| Committed, `devboard.json` at the repo root | The team shares devboard and one config |

- When both exist the committed one wins.
- `devboard init --project <board title>` writes the per-user file (`--committed` the other) with every key at its default; `devboard config set <key> <value>` changes one; `devboard config` prints the file in use and the whole config. `/devboard:setup` uses these and asks which file you want.

## The board

- devboard needs no states of its own ([Project board](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/trackers.md#project-board)).
- A human creates the board and its states (the owner, for a user-owned repo) and, if someone else runs setup or the sessions (such as the machine account), gives them at least the **Write** role on it.
- `/devboard:setup` sets `issues.project` to the board's exact title and maps each moment to an existing state or none; it links, creates, and renames nothing on the board.
