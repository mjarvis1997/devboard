---
type: Reference
title: Repo config and workflow settings
description: What the skills need from a repo's devboard.json - its keys, committed or per-user, the board, and the workflow settings.
resource: ../../devboard/src/config.ts
tags: [setup, config]
---

# Repo config and workflow settings

Every key is in devboard's [Configuration](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/configuration.md). Without a config the skills work on GitHub defaults when `origin` is on GitHub, with no project board ([Running without a config](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/configuration.md#running-without-a-config)).

## Keys the skills rely on

| Key | What |
| --- | --- |
| `issues`, `code` | Required: `"issues": { "kind": "github", "project": "<board title>" }` and `"code": { "kind": "github" }`; `project` is where `move` actions write |
| `tracker` | Maps [moments](conventions.md#moments) to actions on the board and issue; without it the skills write nothing to the board ([Tracker](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/trackers.md#tracker)) |
| `sessionPrefix` | Unique among the machine's repos (for example `app` and `shop`), so tmux sessions don't collide; the board server refuses a second repo with the same one |
| `branchPrefix` | Default `claude/`, the prefix of every branch the skills push; the board finds work PRs by it, so a team agrees on one |
| `stations.servers` | `up`, `down`, `appPort`, for `/devboard:serve`, usually running [`dev-stack.sh`](setup.md#scripts); without it serve says the repo has nothing to serve |

- There is no port: the board's port is a per-user [setting](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/configuration.md#settings) (default 20000), and one board server on it serves every repo the user starts. Nor anything about tokens or [accounts](conventions.md#account-and-main).
- The app's own ports, compose project and lock dir must be unique per repo too.
- The frontend dev server must listen on all interfaces and accept `.ts.net` hosts (Vite: `server.host: true`, `allowedHosts: ['.ts.net']`) so a served branch opens from a phone; setup's report says so rather than editing it.

## Committed or per-user

| File | Use when |
| --- | --- |
| Per-user, `~/.devboard/repos/<owner>/<repo>/devboard.json` | Only you use devboard on the repo: nothing is committed, and every clone and worktree reads it |
| Committed, `devboard.json` at the repo root | The team shares devboard and one config; it wins when both exist |

`devboard init --project <board title>` writes the per-user file (`--committed` the other) with every key at its default, `devboard config set <key> <value>` changes one, and `devboard config` prints the config and its file.

## The board

devboard needs no states of its own ([Project board](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/trackers.md#project-board)). A human creates the board and its states and gives anyone else who runs setup or sessions, such as the machine account, at least the **Write** role. Setup sets `issues.project` to its exact title and maps each moment to an existing state or none, changing nothing on the board.

## Workflow settings

The skills run `devboard config workflow` once and use the `workflow` object's keys, named in bold as in the first column. Every key is an optional string, unset when `""` or missing; the last column says what the skills do then. Keep values to the facts, linking the repo's docs, and set one with `devboard config set workflow.<key> "<value>"`.

| Key | `workflow` key | What it holds | When missing |
| --- | --- | --- | --- |
| **Worktree setup** | `worktreeSetup` | Commands to run at a fresh worktree's root: installing dependencies, copying gitignored env files, starting a test database. Usually [`worktree-setup.sh`](setup.md#scripts); keep them plain commands or a script ([Shell commands](conventions.md#shell-commands-in-a-worktree)), so finding the main checkout belongs in the script. | Nothing is run. |
| **Verify** | `verify` | How to check a change: commands per area or a local skill, and rules such as a lock around a shared test database. | The skills ask the user once. |
| **Commit areas** | `commitAreas` | The `<area>` list for commit subjects and how to derive it from the staged paths. | Subjects drop the area. |
| **Commit format** | `commitFormat` | The rule for a commit subject, in words. | The [Commit messages](conventions.md#commit-messages) default. |
| **Try it** | `tryIt` | Commands to run a branch on your machine, for the work PR's final comment. | The **Try it** section names only `/devboard:serve`. |
| **Docs** | `docs` | Where the docs map lives, normally the [OKF](okf.md) bundle's `docs/index.md`. | `docs/index.md` if it exists, else a README and a `docs/` folder. |
| **Scale** | `scale` | Team and user size, which sets how hard issue and refine bias toward small. | A small team; bias toward the smallest change. |
| **Serve notes** | `serveNotes` | For `/devboard:serve`: pages to link, how to find a record id, and warnings such as a schema pushed to a shared database. | Link the app's root unless the page is obvious from the change. |

```json
"workflow": {
  "worktreeSetup": "bin/dev/worktree-setup.sh; it fails when the main checkout has no .env, so stop and report then.",
  "verify": "bun run test and bun run typecheck in the package the change touches. After a schema change, run bun run db:generate, and say in the PR body that the reviewer's backend applies it to the shared dev database on its next start.",
  "commitAreas": "docs/dev/claude-ticket-workflow.md#commit-messages",
  "commitFormat": "`#<issue>: (<area>) <blurb>`; outside a ticket drop `#<issue>: `; drop `(<area>) ` when there are no commit areas.",
  "tryIt": "_check claude/<issue>-<slug>, then bun run dev; add bun install after a dependency change.",
  "docs": "the OKF bundle, docs/index.md",
  "scale": "about 20 users and 2 developers; bias hard toward the smallest change.",
  "serveNotes": "pages are under /items and /items/$itemId; for a route that needs an id, use one already known from the conversation, the PR, or the user, else link the list page and say how to reach it; never query the dev database for ids."
}
```
