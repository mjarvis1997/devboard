---
type: Reference
title: Configuration
description: Read when writing or changing a repo's devboard.json (committed or per-user), or running devboard in a repo that has none.
resource: ../src/config.ts
tags: [devboard, configuration]
---

# Configuration

Each repo devboard serves has one `devboard.json`, committed or per-user, read from the repo root that `git rev-parse --show-toplevel` finds from where devboard is started ([`src/config.ts`](../src/config.ts)).

## Where it lives

- **Committed**: `devboard.json` at the repo root, for a team that shares one config.
- **Per-user**: `~/.devboard/repos/<owner>/<repo>/devboard.json` (under `$DEVBOARD_HOME` when set), keyed by the origin like [plans](plans.md) (`local/<checkout name>` without a GitHub origin), so every clone and worktree of the repo reads the same file. For a repo where only you use devboard: nothing is committed.
- The committed file wins when it exists, and the per-user file is then ignored; the two are never merged.
- `devboard init --project <board title>` writes the per-user file with every key spelled out at its default (`--committed` writes the committed one instead). It prints `Wrote <path>` and a hint, refuses to overwrite a file, and refuses the per-user file while a committed one exists.
- With neither file, the skills' commands still run ([Running without a config](#running-without-a-config)).

## Validation

- Defaults stay in code: a file that leaves a key out gets its default, and a release that adds a key doesn't break an older file. [`devboard doctor`](doctor.md) lists the keys a file doesn't state.
- An invalid file stops devboard with an error naming the file and the bad key, and never falls back to defaults. Unknown keys are errors too, so a typo does not silently fall back to a default.
- `issues` and `code` are required: the issue tracker (issues, the board, its moves, comments, and assignees) and the code host (PRs, accounts, and repo settings). Each is an object with a `kind`; `github` is the only kind of either for now, and the GitHub tracker also needs `project`, the board's title. A file without either is an error that shows what to add.
- Old keys are errors that say what to do ([upgrading.md](upgrading.md)): a top-level `project` (move it into `issues`), `claudeArgs` (replace with `"runnerArgs": { "claude": <the same array> }`), and `port` (moved to your [settings](settings.md) in 0.38; the error says to remove it and how to keep the number).
- [`devboard.example.json`](../devboard.example.json) is a full example.

## Keys

```jsonc
{
  // the issue tracker; required. project: the GitHub project the tracker's move actions set fields on; the board doesn't read it
  "issues": { "kind": "github", "project": "my-app" },
  // the code host: PRs, accounts, and repo settings; required
  "code": { "kind": "github" },
  // tmux session names: <prefix>-<verb>-<issue>; default "dev"
  "sessionPrefix": "app",
  // work branches are <branchPrefix><id>-<slug>, the prefix used as written; letters, digits, ., _, -, and /; default "claude/"
  "branchPrefix": "claude/",
  // runner type → args passed to every runner of that type, before the profile runner's own; default {}
  "runnerArgs": { "claude": ["--model", "claude-opus-5-5", "--effort", "medium"] },
  "stations": {
    // null or omitted: no test-DB station
    "testDb": { "lockDir": "${TMPDIR}/my-app-dev-stack" },
    // null or omitted: no dev-servers station, no Serve or Stop serving
    "servers": {
      "lockDir": "${TMPDIR}/my-app-dev-stack",
      // not used by devboard: the command the serve skill brings the stack up with
      "up": "bin/dev/dev-stack.sh up --app",
      // run with sh -c in the root by Stop serving
      "down": "bin/dev/dev-stack.sh down",
      // the served app, linked from the station; default 3000
      "appPort": 3000,
      // Stop serving only removes worktrees under this (or the old default, .claude/worktrees/serve-); default shown
      "serveWorktreePrefix": ".devboard/worktrees/serve-"
    }
  },
  // what `devboard track` does at each workflow moment; omitted: nothing
  "tracker": {
    "plan-started": [{ "move": { "field": "Status", "option": "In Progress" } }, { "assign": "me" }],
    "work-ready": [{ "comment": "Ready for review." }]
  },
  // the repo's ticket-workflow settings the skills read (devboard config workflow); each is a string, "" is not set;
  // null or omitted: every key unset (plugin/docs/repo-setup.md#3-the-workflow-settings)
  "workflow": {
    // commands a session runs at a new worktree's root
    "worktreeSetup": "bun install",
    // the checks a step must pass, per the paths it touches
    "verify": "bun test and bun run typecheck",
    // the <area> part of a commit subject, or a link to the doc that lists them
    "commitAreas": "app, api, dev",
    // the rule for a commit subject; default shown
    "commitFormat": "`#<issue>: (<area>) <blurb>`; outside a ticket drop `#<issue>: `; drop `(<area>) ` when there are no commit areas.",
    // how to try a branch on your machine
    "tryIt": "bin/dev/dev-stack.sh up --app, then open http://localhost:3000",
    // where the repo's docs are
    "docs": "docs/index.md",
    // what one ticket should be sized to
    "scale": "",
    // anything the serve skill should know
    "serveNotes": ""
  }
}
```

- `branchPrefix` is how the board tells work PRs from other PRs, so everyone sharing a board must use the same one: commit it (or agree on one value in each per-user file), since a teammate's board can't find work PRs made under a different prefix.
- `${VAR}` in a `lockDir` expands from the environment (`TMPDIR` defaults to `/tmp`).
- The page shows only configured stations and leaves the Stations panel out when there are none; the cat room keeps the scratching post and cat tree as furniture, empty.
- `tracker`: [trackers.md](trackers.md#tracker). `stations`: [server.md](server.md#stations). `workflow`: [repo-setup.md](../../plugin/docs/repo-setup.md#3-the-workflow-settings).
- In these docs, `<prefix>` is the configured `sessionPrefix`, and paths and commands not under devboard are examples.

## Running without a config

With no `devboard.json` at either location, the commands the skills call still work, so a session started in a repo that was never set up (`rc` starts one with no board) can plan and work issues:

- `plan dir`, `plan path`, `branch`, `worktree`, and `approach-marker` need only the repo root, whatever the origin.
- When `origin` is a GitHub repo, `config`, `auth`, `me`, `issue …`, `pr …`, `status`, and `doctor` run on the defaults `devboard init` writes: GitHub issues, GitHub code, every other key at its default, and no project board. They print nothing extra. With no board, `status <issue>` prints an empty line and `status <issue> <status>` fails, as on any tracker that can't move issues. `devboard config` prints `Config: GitHub defaults, no devboard.json`.
- `track` prints `no board set up for this repo; nothing tracked (devboard init sets one up)` and exits 0.
- When `origin` isn't GitHub, or there is none, the config, tracker, and code commands fail with one message: no `devboard.json`, origin isn't a GitHub repo, run `devboard init`. `branch` still uses `claude/`.
- The board and its commands (`start`, `stop`, `preview`, `serving`, `link`, and `rc`'s board) need a config either way and fail with the `devboard init` error.

[`devboard doctor`](doctor.md) is where the missing setup shows.
