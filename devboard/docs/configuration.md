---
type: Reference
title: devboard.json, profiles, settings
description: Read when writing a repo's devboard.json (committed or per-user) or running without one, choosing the GitHub account and token sessions run as (~/.devboard/profiles.json, its env file, repo access), setting the board's port, host, or remoteUrl (~/.devboard/settings.json), or running on a machine several users share (an HTTPS proxy, and what is skipped headless).
resource: ../src/config.ts
tags: [devboard, configuration, profiles, settings, auth]
---

# devboard.json, profiles, settings

What a repo shares lives in its `devboard.json`; what is yours (the account, runners, port) lives in `~/.devboard`.

## devboard.json

Each repo devboard serves has one `devboard.json`, read from the root `git rev-parse --show-toplevel` finds ([`src/config.ts`](../src/config.ts)).

### Where it lives

- **Committed**: `devboard.json` at the repo root, for a team sharing one config.
- **Per-user**: `~/.devboard/repos/<owner>/<repo>/devboard.json`, keyed by the origin like [plans](trackers.md#plans) (`local/<checkout name>` without a GitHub origin), so every clone and worktree reads the same file and nothing is committed.
- The committed file wins when it exists; the two are never merged.
- `devboard init --project <board title>` writes the per-user file with every key at its default (`--committed`: the committed one). It prints `Wrote <path>` and a hint, never overwrites, and refuses the per-user file while a committed one exists.
- With neither file the skills' commands still run ([Running without a config](#running-without-a-config)).

### Validation

- Defaults stay in code: a missing key gets its default, so a release adding a key doesn't break an older file. [`devboard doctor`](cli.md#doctor) lists the keys a file doesn't state.
- An invalid file stops devboard with an error naming the file and bad key, never falling back to defaults. Unknown keys are errors too, so a typo doesn't silently become a default.
- `issues` (the tracker: issues, the board, its moves, comments, assignees) and `code` (the code host: PRs, accounts, repo settings) are required objects with a `kind`; `github` is the only kind of either for now, and the GitHub tracker also needs `project`, the board's title. Leaving either out is an error that shows what to add.
- Old keys are errors that say what to do ([Upgrading](install.md#upgrading)): top-level `project` (move it into `issues`), `claudeArgs` (use `"runnerArgs": { "claude": <the same array> }`), and `port` (moved to [settings](#settings) in 0.38; the error says how to keep the number).
- [`devboard.example.json`](../devboard.example.json) is a full example.

### Keys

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
  // null or omitted: every key unset (plugin/docs/repo-config.md#workflow-settings)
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

- `branchPrefix` is how the board tells work PRs from other PRs, so everyone sharing a board must use the same one, since a teammate's board can't find work PRs made under a different prefix: commit it, or agree on one value in each per-user file.
- `${VAR}` in a `lockDir` expands from the environment (`TMPDIR` defaults to `/tmp`).
- The page shows only configured stations, without the Stations panel when there are none; the cat room keeps the scratching post and cat tree as empty furniture.
- `tracker`: [trackers.md](trackers.md#tracker). `stations`: [server.md](server.md#stations). `workflow`: [Workflow settings](../../plugin/docs/repo-config.md#workflow-settings).
- In these docs `<prefix>` is the configured `sessionPrefix`; paths and commands not under devboard are examples.

### Running without a config

With no `devboard.json` in either place, the commands the skills call still work, so a session in a repo never set up (`rc` starts one with no board) can plan and work issues:

- `plan dir`, `plan path`, `branch`, `worktree`, and `approach-marker` need only the repo root, whatever the origin.
- With a GitHub `origin`, `config`, `auth`, `me`, `issue …`, `pr …`, `status`, and `doctor` run on `devboard init`'s defaults (GitHub issues and code, every other key at its default, no project board), printing nothing extra. With no board, `status <issue>` prints an empty line and `status <issue> <status>` fails, as on any tracker that can't move issues. `devboard config` prints `Config: GitHub defaults, no devboard.json`.
- `track` prints `no board set up for this repo; nothing tracked (devboard init sets one up)` and exits 0.
- With a non-GitHub `origin`, or none, the config, tracker, and code commands fail with one message: no `devboard.json`, origin isn't a GitHub repo, run `devboard init`. `branch` still uses `claude/`.
- The board and its commands (`start`, `stop`, `preview`, `serving`, `link`, and `rc`'s board) need a config either way and fail with the `devboard init` error.

[`devboard doctor`](cli.md#doctor) shows the missing setup.

## Profiles

A profile is a token and runners of your own, kept outside any repo, that sessions and boards run as ([`src/profiles.ts`](../src/profiles.ts)): which GitHub account acts in a repo is each developer's choice, not the repo's.

### ~/.devboard

- `~/.devboard` is devboard's one per-user folder ([`src/home.ts`](../src/home.ts)): `profiles.json` and env files, your [plans](trackers.md#plans), each repo's [sessions](sessions.md) registry, the board server's [joined repos](server.md#several-repos) per port, per-user `devboard.json` files, and [settings](#settings). `DEVBOARD_HOME` names another folder for all of them.
- Before 0.16 profiles were in `~/.config/devboard/` and plans in `~/.local/share/devboard/plans/`. devboard no longer reads either; [`devboard doctor`](cli.md#doctor) and `devboard rc` print the command that moves them.

### profiles.json

```jsonc
{
  // used when no profile is asked for; optional with a single profile
  "default": "personal",
  "profiles": {
    "personal": {
      // absolute, under ~/, or relative to this file; default none
      "envFile": "personal.env",
      // "op": resolve envFile with `op run`; "none" (default): load it as plain values
      "secrets": "op",
      // name → runner; type is a runner type (claude or antigravity), args are passed to it; default { "claude": { "type": "claude" } }
      "runners": {
        "claude": { "type": "claude", "args": ["--model", "claude-opus-5-5"] },
        "quick": { "type": "claude", "args": ["--effort", "low"] }
      },
      // the runner rc and unmapped stages use; optional with a single runner
      "defaultRunner": "claude",
      // plan, work, serve, refine, review → a runner name, for the board's launches; default {}
      "stages": { "serve": "quick", "review": "quick" },
      // "once" or "always": the board starts a review when the work skill marks your PR ready; default "off"
      "autoReview": "once"
    },
    "work": { "envFile": "work.env", "secrets": "op" }
  }
}
```

- `secrets: "none"` (default): the env file holds the token, readable only by you (`chmod 600`), with nothing else to install. 1Password is optional: with `"op"` the file holds `op://` references its CLI resolves at launch, keeping the token off disk.
- `autoReview` starts a [review](board.md) when the work skill's `devboard track work-ready` reaches the board (only from a session with `DEVBOARD_PORT`, so a board must be running): `once` on a work PR's first ready, so a Re-work of that PR isn't reviewed again though a new work PR is; `always` after every ready; `off` never. Only on your own issues, under the `stages.review` runner. A PR marked ready by hand on GitHub starts nothing: use the card's **Review**. The board keeps the reviews it started in its state folder as `devboard-reviews.json` ([server.md](server.md#moments)).
- Errors: unknown keys, an unknown runner type, a `defaultRunner` or `stages` value naming no runner, an unknown stage, an `autoReview` other than `off`, `once`, `always`. An old `claudeArgs` is an error printing its replacement, `"runners": { "claude": { "type": "claude", "args": <the same array> } }`.
- Which profile: `--profile <name>` (`rc` only), else `DEVBOARD_PROFILE`, else `default`, else the only one. With several and none chosen, devboard lists them and exits. There is no per-repo mapping: pass `--profile` in that repo.
- A profile with no `envFile` only pins runners: sessions act as your own `gh` login and SSH key. Board launches still need a `GH_TOKEN`, so it suits `rc` only.

```bash
# the default profile, for the session and the board
_rc

# another profile for both, with a one-off claude arg
_rc --profile work --effort high

# the board alone, as another profile
DEVBOARD_PROFILE=work devboard start
```

Without a `devboard.json`, `rc` still starts a session as the profile, with no board ([rc](cli.md#rc)).

### The env file

It holds the token and routes git through it:

```bash
# the token itself; with secrets: "op", its reference instead: op://<vault>/<item>/<field>
GH_TOKEN=<token>

# Route git over HTTPS so it uses GH_TOKEN, not the personal SSH key.
GIT_CONFIG_COUNT=3
GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf
GIT_CONFIG_VALUE_0=git@github.com:
GIT_CONFIG_KEY_1=credential.helper
GIT_CONFIG_VALUE_1=
GIT_CONFIG_KEY_2=credential.helper
GIT_CONFIG_VALUE_2=!gh auth git-credential
```

- Keep the `GIT_CONFIG_*` lines: without them `git` uses your SSH key, which reaches and can push to every repo you can.
- With only those lines you are committer and author. For a machine account's token, add the account as committer, so commits are attributed to it while the author stays your git identity:

```bash
GIT_COMMITTER_NAME=<login>
# the id is printed by: gh api users/<login> --jq .id
GIT_COMMITTER_EMAIL=<id>+<login>@users.noreply.github.com
```

### Repo access

Before a session starts, `rc` asks the code host (GitHub) whether the profile's `GH_TOKEN` reaches the repo behind `origin` ([`src/github/access.ts`](../src/github/access.ts)), reading an `op://` token with `op read`. Silent when it does; otherwise:

- a pending collaborator invitation for this repo (only this one, ever) is accepted, and `rc` says so;
- with none, it prints the repo's collaborator settings link, where an admin invites the account; run `rc` again and it accepts;
- for a fine-grained token, it says to add the repo to the token;
- a token GitHub rejects is reported as expired or revoked.

After any message `rc` waits for Enter at a terminal, since Claude Code clears the screen; Ctrl-C cancels the launch. The session starts either way. Skipped outside a checkout, without a GitHub `origin` or a `GH_TOKEN` in the env file, and when GitHub can't be reached.

### A profile's token

It depends on who owns the profile's repos:

- **Your own repos, or an organization's you belong to**: a fine-grained personal access token, made as yourself under Settings → Developer settings → Fine-grained tokens.
  - **Resource owner**: the organization, or you. The token reaches only its owner's repos, which keeps profiles apart; an organization may have to allow or approve it.
  - **Repository access**: all the owner's repos, or the ones you pick.
  - **Repository permissions**, read-only session: `Contents`, `Issues`, `Pull requests`, and `Actions`, each **Read-only** (`Metadata` is added). Raise `Contents` and `Pull requests` to **Read and write** to push branches and open PRs.
- **Repos shared with other people's accounts**: a machine account's classic token with `repo` scope, since a fine-grained token can't reach a repo you only collaborate on. The account reaches only repos it is invited to ([Repo access](#repo-access)) and can push to them: classic tokens have no read-only form. Add its committer identity to the env file, as above. The ticket workflow also needs `project` scope, to move issues on the board, and `workflow`, to push changes to `.github/workflows/`.

A classic token of your own doesn't fit: its `repo` scope reads and writes every private repo you reach, in every organization. Any of these tokens limits what a session does on GitHub, not on disk: it can still read any checkout on the machine.

## Settings

`~/.devboard/settings.json` holds per-user settings ([`src/settings.ts`](../src/settings.ts)); optional, defaults without it.

```jsonc
{
  // the scheme and host other devices reach this machine at; default none
  "remoteUrl": "https://box.example.ts.net",
  // the board's port, 1 to 65534; previews run on the next one; default 20000
  "port": 20000,
  // where the board and previews listen: "0.0.0.0" (every address, the default) or "127.0.0.1"
  "host": "0.0.0.0"
}
```

An unknown key, invalid JSON, a `remoteUrl` with a port or path, or a `port` not a whole number from 1 to 65534 is an error naming the file, in every command that reads it.

### port

- The board server's port, shared by every repo on it: `start`, `rc`, `stop`, `link`, `doctor`, the server, and the [session hook](sessions.md#session-hooks) read it. [Previews](install.md#previewing-a-branch) run on `port + 1`. `DEVBOARD_PORT` overrides it, which runs a separate server with its own list of repos, such as one for another profile.
- Per user, not per repo, because it only has to differ between a machine's users: each picks their own, and a machine allowing only some ports can pick one of those.
- One server serves every repo you `start` ([Several repos](server.md#several-repos)); `start` and `rc` refuse a port held by a server of another profile or by something else.

### host

- `127.0.0.1` when the board sits behind a forwarder holding the same port on the tailnet address, such as `tailscale serve --https=<port> http://127.0.0.1:<port>`.
- On Linux a board on `0.0.0.0` can't bind beside one: the server stops with `port <port> is in use on 0.0.0.0` and names this setting. macOS lets both bind, so a Mac rarely needs it.
- Behind a forwarder every request comes from `127.0.0.1`, so the forwarder and tailnet policy decide who opens the board, not the server's address check ([server.md](server.md#who-can-reach-it)).
- Only these two values, since the session hooks always post to `127.0.0.1`.

### remoteUrl

- The address in links devboard prints for other devices: the `remote` line from `start`, `preview`, and `rc`; `remote=` from `link` and `serving`.
- A scheme (`http` or `https`) and host, no port or path; a trailing `/` is fine. devboard appends each board's or dev server's port: `devboard link 7` prints `remote=https://box.example.ts.net:20000/<owner>/<repo>/#7`.
- Set, it replaces the tailnet URL, with or without Tailscale. Unset, `remote` is the tailnet URL over plain http, absent without Tailscale.
- The proxy is yours: devboard assumes it listens on each board's and dev server's port and forwards to that port on localhost, such as `tailscale serve --bg --https=20000 http://localhost:20000` for a board on 20000.
- The page's own links (the [repo switcher](board.md) and the served app's link) use the host the page was opened on.

## Shared machine

On a Linux machine several people share and reach over SSH and HTTPS, devboard runs in each user's account. In order:

1. **Install**: each user [installs](install.md#install) devboard and adds the shell helpers to their rc file. Each account has its own [`~/.devboard`](#devboard), so users never see each other's state. Sign Claude Code in once per account; Remote Control (the board's **Join** link) needs it.
2. **Port and host**: each user sets a [`port`](#port) their account may use and no other user's board holds, and [`host`](#host) behind a forwarder.
3. **HTTPS**: a proxy on the same port forwarding to localhost (`tailscale serve --bg --https=<port> http://127.0.0.1:<port>`), and [`remoteUrl`](#remoteurl) (such as `https://<machine>.<tailnet>.ts.net`). The board has no login: the proxy and network policy decide who opens it ([server.md](server.md#who-can-reach-it)).
4. **Headless**: `caffeinate` is used only where it exists, so Linux skips it ([start](cli.md#start)); the browser isn't opened when `start` or `rc` ran over SSH; the board server keeps running in tmux session `devboard` after SSH closes, until `devboard stop`.
5. **Check**: [`devboard doctor`](cli.md#doctor) shows the port and its source, the preview port, the host, and what holds the port: the board server, with its profile and how many repos it serves, or something else. Plans live in the account that wrote them, so plan and work an issue from the same account ([Plans](trackers.md#plans)).
