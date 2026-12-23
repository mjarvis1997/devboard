---
type: Guide
title: devboard
description: The laptop-local dashboard that shows each issue's stage and launches and monitors the plugin's sessions, and the `devboard` CLI.
resource: ../src/cli.ts
tags: [devboard]
---

# devboard

devboard's board is a laptop-local dashboard for the [ticket workflow](../../plugin/docs/workflow.md): it shows each open issue's stage, which sessions are live and what they are blocked on, and launches sessions running the plugin's skills: `/devboard:refine`, `/devboard:p`, `/devboard:work`, and `/devboard:serve`. GitHub stays the record; the board is the control plane and the monitor.

## Install

devboard is on npm as `@ragtag-dev/devboard` and runs on Bun. devboard runs on macOS and Linux, both tested in CI; Windows support is planned. Install it, and upgrade later with the same command:

```bash
bun add -g @ragtag-dev/devboard
```

This puts `devboard` and `devboard-hook` on `PATH` (Bun's global bin, `~/.bun/bin`). Add the [shell helpers](#shell) to `~/.zshrc` once, with `export GITHUB_USERNAME=<your login>`:

```bash
eval "$(devboard shell)"
```

The package carries the `devboard` plugin, which holds the skills and registers the [Session hooks](#session-hooks); the sessions devboard starts [load it](#plugin-dir), so there is nothing else to install. Then write a [profile](#profiles), which holds the GitHub token your sessions and boards run with, give each repo devboard should serve a [`devboard.json`](#configuration), committed or per-user (`devboard init --project <board title>` writes the per-user one), run [`devboard doctor`](#doctor) to see what is left, and run `devboard start` (or `_devboard`) from its root.

`devboard --version` prints the installed version, to check it against the latest release before upgrading.

### Installing from the repo

To use a merged change before its release reaches npm, run this anywhere in a clone of this repo:

```bash
# builds and packs origin/main (or the ref given) in a temporary worktree, then installs it globally
devboard install-local [<ref>]
```

It runs the clone's `scripts/install-local.sh` (also `bun run install-local` at the clone's root, for a laptop without devboard yet) and refuses outside a devboard clone. It installs the same package a release would publish, kept as a tarball in `~/.devboard/local-builds/`, and leaves the clone's checkout alone. Go back to npm with `bun add -g @ragtag-dev/devboard@latest`; a plain `bun add -g @ragtag-dev/devboard` keeps the local build.

### Releasing

Bump `version` in `devboard/package.json` in a PR and merge it. The merge is the release: the [release workflow](../../.github/workflows/release.yml) tests, typechecks, builds the page, publishes `@ragtag-dev/devboard` to npm with provenance, pushes the tag `v<version>`, and creates a GitHub Release with generated notes. The release tests on Linux only; every push to `main` also runs the tests on macOS ([test workflow](../../.github/workflows/test.yml)). Publishing uses npm [trusted publishing](https://docs.npmjs.com/trusted-publishers), so the repository holds no npm token: the package's settings on npmjs.com name this repository and `release.yml` as its trusted publisher, and renaming either means updating that entry.

A merge that touches `devboard/package.json` without a new version does nothing, because the tag already exists.

If a run fails, re-run it from the Actions tab: it skips a version that is already published and carries on to the tag. The Release is best-effort and never fails the run; if it is missing, create it with `gh release create v<version> --verify-tag --generate-notes`.

### Upgrading

- **0.28**: every `devboard.json` must declare its tracker and code host, and `project` moves into the tracker: replace `"project": "<board title>"` with `"issues": { "kind": "github", "project": "<board title>" }` and add `"code": { "kind": "github" }` ([Configuration](#configuration)). Until then devboard stops with an error that shows the change.
- **0.31**: `claudeArgs` is gone. In `devboard.json`, replace `"claudeArgs": [...]` with `"runnerArgs": { "claude": [...] }` ([Configuration](#configuration)); in a profile in `~/.devboard/profiles.json`, with `"runners": { "claude": { "type": "claude", "args": [...] } }` ([Profiles](#profiles)). Until then devboard stops with an error that shows the change.
- **0.36**: the sessions registry and the registry of running boards moved from the temp folder to `~/.devboard` ([Sessions](#sessions), [Other boards](#other-boards)). The old files are ignored, sessions still in tmux show as `running` until their next hook, and a board still running an older devboard doesn't show in the repo switcher until it is restarted.
- **0.37**: the URL for other devices that `devboard link`, `serving`, `start`, `preview`, and `rc` print is now `remote` (`remote=` / `remote:`), not `tailnet`; a script that reads `tailnet=` must read `remote=`. It holds the tailnet URL as before, or the [`remoteUrl` setting](#settings) when that is set.
- **0.38**: the board port moved out of `devboard.json` into your [settings](#settings). Remove `port` from every `devboard.json`, committed and per-user, and to keep that number set `"port"` in `~/.devboard/settings.json` on each machine you use. Until then devboard stops with an error that shows the change. Without a `port` setting, boards move to 20000 and previews to 20001, so bookmarked board URLs change.

## Starting it

Tailscale is optional. With it running, devboard also prints and links a tailnet URL for other devices; without it everything works on localhost. To reach the machine another way, such as over HTTPS through a proxy, set [`remoteUrl`](#settings).

From the root of a repo with a [`devboard.json`](#configuration), committed or per-user:

```bash
# starts the board in tmux, opens it in the browser, and returns once it serves, printing the local and remote URLs
devboard start
```

`devboard start` ([`src/cli.ts`](../src/cli.ts)) takes your GitHub username from `GITHUB_USERNAME` (the claim; falling back to a personal `gh` keyring login if you have one), builds the page when run from a source checkout whose `web/dist` is missing or older than its sources, prints the local URL and, under `remote:`, the URL for other devices: [`remoteUrl`](#settings) with the port when set, else the tailnet URL when Tailscale is installed (`tailscale` on `PATH` or the macOS app), and runs the server in the repo root, in the background (below). It runs as one of your [profiles](#profiles): the one named by `DEVBOARD_PROFILE`, else your default, and it refuses to start when you have none. With the profile's `secrets: "op"` the server runs under one `op run --env-file=<envFile>`, so the server's `gh` and every session it launches act as the profile's account without another Touch ID prompt; with `secrets: "none"` Bun loads its `envFile` (if set) as plain values. It runs under `caffeinate -is` when `caffeinate` exists (macOS), keeping the laptop awake for the sessions. It listens on the `port` in your [settings](#settings) (default 20000; `DEVBOARD_PORT` overrides it for one run): open `http://localhost:20000`, or `http://<machine>.<tailnet>.ts.net:20000` from a phone; plain http is fine for a dashboard. Every repo's board uses that one port, so one board runs at a time: when the port is already taken, `start` stops before binding and says by what, naming the checkout when it is another repo's board (by the [registry of running boards](#other-boards)), or that this checkout's board is already serving. Once it is serving, the board opens in the default browser at its local URL ([`src/open.ts`](../src/open.ts)), unless a devboard page on the laptop reconnects within a few seconds (so a restart adds no second tab) or the launch came over SSH. SSH is read from the launching shell's environment, so inside tmux it is whoever started that tmux session that counts, not who is attached to it now.

Those checks (config, profile, username, page build, port) run in the terminal, so their errors show where you typed. Then `start` runs the board in the detached tmux session `devboard-<prefix>`, the same one [`rc`](#rc) uses, waits up to 2 minutes for it to answer (long enough for op's Touch ID prompt), prints the URLs and returns. It exits 1 early if the session ends before the board serves ("the board exited before serving; run devboard start --foreground to see why"), or if `tmux` is not installed. The board keeps running after the terminal or SSH connection closes, until [`devboard stop`](#stop); `tmux attach -t devboard-<prefix>` shows its log. When this checkout's board is already serving, `start` says so, prints the URLs and exits 0; another checkout's board, or anything else, on the port exits 1 as above. `devboard start --foreground` runs the board in the terminal instead, stopped with Ctrl-C, for watching its log or running it under your own supervisor; there an already-serving board of this checkout also exits 1.

### rc

`devboard rc [--no-devb] [--profile <name>] [claude args…]` (`_rc`) is how you start your own session ([`src/rc.ts`](../src/rc.ts)). The session and the board it starts both run as one of your [profiles](#profiles): the one named by `--profile`, else `DEVBOARD_PROFILE`, else your default. Nothing in the repo says which account that is, and with no profile `rc` refuses to start and says how to create one. It first [checks the token reaches the repo](#repo-access), then brings this repo's devboard up, unless `--no-devb` or this checkout's board is already serving on the [settings](#settings) `port`; a board that is already serving is left as it is, whichever profile it runs as. When the port holds another checkout's board, or anything else, `rc` stops with the same message as `start` instead of reusing it, since the session's hooks would reach the wrong repo's board. It launches the board [the same way as `start`](#starting-it), running `devboard start --foreground` in the detached tmux session `devboard-<prefix>`, outside `<prefix>-*` so the board doesn't adopt it, where it keeps running after the Claude session ends, until [`devboard stop`](#stop); `rc` waits up to 2 minutes for it and prints its URLs. When the board can't start or exits before serving, `rc` warns and goes on to the session. A board `rc` starts opens in the browser [the same way](#starting-it); one that is already serving is not opened. Then it runs the profile's default [runner](#runners), at the repo root: for Claude Code, `claude --permission-mode auto --remote-control --plugin-dir <the bundled plugin>` plus the repo's `runnerArgs.claude`, the runner's `args`, and your args; for Antigravity, the [`agy` command](#antigravity) without its log file. With the profile's `secrets: "op"` it runs under `op run --env-file=<envFile> --no-masking`, with `secrets: "none"` it loads `envFile` as plain values, and it runs under `caffeinate -is` when there is one. It exports `DEVBOARD_PORT`, so the session's hooks reach this repo's board, and `DEVBOARD_PROFILE`, so a devboard started from the session runs as the same profile. Later args win, so a one-off `--model` or `--effort` beats both pins. `rc` always uses the default runner; the profile's `stages` are for the board's launches. It replaces each repo's own `claude-remote.sh`.

So `_rc` works from any workspace. In a checkout with no `devboard.json`, committed or per-user, or outside a git checkout, it starts the same session with no board. With no profiles file either, `rc` says what's missing and how to set it up instead of failing. At a terminal it offers to start `claude --plugin-dir <the bundled plugin> /devboard:setup` at the repo root, as you rather than a profile, since setup changes repo and board settings a profile's token often can't; without a terminal it prints the command. A `devboard.json` that exists but is invalid is still an error, not a reason to fall back.

### stop

`devboard stop`, run in the repo's checkout, kills the tmux session `devboard-<prefix>` that `rc` or `devboard start` started and says so ([`src/rc.ts`](../src/rc.ts)); when no board is running it says that instead. It stops only the board: ticket sessions (`<prefix>-<verb>-<issue>`) and the dev servers keep running. A board run with `devboard start --foreground` is stopped with Ctrl-C; `stop` leaves it alone, reports it, and exits 1. It also exits 1, with a warning, when the port still answers 5 seconds after the session was killed. When the board on the port is another checkout's, it says which and kills nothing, since that board's tmux session may share this repo's name.

### Profiles

A profile is a token and the runners of your own, kept outside any repo ([`src/profiles.ts`](../src/profiles.ts)). Every session and board runs as one, so which GitHub account acts in a repo is each developer's choice, not something the repo commits. They live in `~/.devboard/profiles.json`. `~/.devboard` is devboard's one per-user folder ([`src/home.ts`](../src/home.ts)): it holds the profiles, their env files, your [plans](#plans), each repo's [sessions](#sessions) registry, the registry of [running boards](#other-boards), and your [settings](#settings), and `DEVBOARD_HOME` names another folder for all of them. Versions before 0.16 kept profiles in `~/.config/devboard/` and plans in `~/.local/share/devboard/plans/`; devboard no longer reads either, and [`devboard doctor`](#doctor) and `devboard rc` print the command that moves them:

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
      // plan, work, serve, refine → a runner name, for the board's launches; default {}
      "stages": { "serve": "quick" }
    },
    "work": { "envFile": "work.env", "secrets": "op" }
  }
}
```

`secrets` defaults to `none`: the env file holds the token itself, readable only by you (`chmod 600`), and nothing else needs installing. 1Password is optional: with `secrets: "op"` the file holds `op://` references that its CLI resolves at launch, which keeps the token off disk.

Unknown keys are errors, and so are a runner type devboard doesn't know, a `defaultRunner` or `stages` value that doesn't name a runner, and an unknown stage. A profile with a `claudeArgs`, which older versions read, is an error that prints its replacement, `"runners": { "claude": { "type": "claude", "args": <the same array> } }`. The profile is the one named by `--profile <name>` (`rc` only), else `DEVBOARD_PROFILE`, else `default`, else the only profile; with several and none chosen, devboard lists them and exits. There is no per-repo mapping: to use another profile in one repo, pass `--profile` there.

```bash
# the default profile, for the session and the board
_rc

# another profile for both, with a one-off claude arg
_rc --profile work --effort high

# the board alone, as another profile
DEVBOARD_PROFILE=work devboard start
```

Where there is no `devboard.json`, the session runs `claude --permission-mode auto --remote-control --plugin-dir <the bundled plugin>` plus the default runner's `args` plus your args, under `op run` (with `secrets: "op"`) and `caffeinate` as above, at the repo root (or where you are, outside a checkout). It starts no board and sets no `DEVBOARD_PORT`, and nothing is written to the repo.

A profile with no `envFile` only pins runners: its sessions act as your own `gh` login and SSH key. Sessions launched from a board still need a `GH_TOKEN`, so such a profile suits `rc` only.

An env file holds the token and routes git through it:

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

Keep the `GIT_CONFIG_*` lines: without them `git` in the session still uses your SSH key, which reaches every repo you can and can push.

With only those lines you are the committer as well as the author. When the token is a machine account's, add the account as the committer, so its commits are attributed to it while the author stays your own git identity:

```bash
GIT_COMMITTER_NAME=<login>
# the id is printed by: gh api users/<login> --jq .id
GIT_COMMITTER_EMAIL=<id>+<login>@users.noreply.github.com
```

#### Repo access

Before a session starts, `rc` asks the code host (GitHub) whether the profile's `GH_TOKEN` reaches the repo behind `origin` ([`src/github/access.ts`](../src/github/access.ts)), reading an `op://` token with `op read`. It prints nothing when it does. Otherwise:

- a pending collaborator invitation for this repo is accepted, and `rc` says so. Only this repo's invitation is ever accepted;
- with no invitation, `rc` prints the link to the repo's collaborator settings, where a repo admin invites the account in the browser. Run `rc` there again and it accepts;
- for a fine-grained token, it says to add the repo to the token instead;
- a token GitHub rejects is reported as expired or revoked.

After any of these messages `rc` waits for Enter at a terminal, since Claude Code clears the screen; Ctrl-C there cancels the launch. The session starts either way. The check is skipped outside a checkout, without a GitHub `origin`, without a `GH_TOKEN` in the env file, and when GitHub can't be reached.

#### A profile's token

Which token depends on who owns the repos the profile is for:

- **Repos in an organization you belong to, or your own**: a fine-grained personal access token, made as yourself under Settings → Developer settings → Fine-grained tokens.
  - **Resource owner**: the organization, or your user. The token reaches only its owner's repos, which is what keeps profiles apart; an organization may have to allow or approve it first.
  - **Repository access**: all of the owner's repositories, or only the ones you pick.
  - **Repository permissions**, for a read-only session: `Contents`, `Issues`, `Pull requests`, and `Actions`, each **Read-only** (`Metadata` is added for you). Raise `Contents` and `Pull requests` to **Read and write** for a profile that should push branches and open PRs.
- **Repos you share with other people's accounts**: a machine account's classic token with the `repo` scope, since a fine-grained token can't reach a repo you are only a collaborator on. The account reaches only the repos it is invited to ([Repo access](#repo-access)), and it can push to them: a classic token has no read-only form. Add the account's committer identity to the env file, as above. For the ticket workflow the token also needs the `project` scope, to move issues on the board, and `workflow`, to push branches that change `.github/workflows/`.

A classic token of your own doesn't fit: its `repo` scope is read and write on every private repo you can reach, in every organization. Any of these tokens limits what the session can do on GitHub, not on disk: a session can still read any checkout on the laptop.

### Settings

`~/.devboard/settings.json` (under `DEVBOARD_HOME` when that is set) holds your per-user settings ([`src/settings.ts`](../src/settings.ts)). It is optional: with no file, devboard uses the defaults.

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

`host` is `127.0.0.1` when the board sits behind a forwarder, such as `tailscale serve --https=<port> http://127.0.0.1:<port>`, that holds the same port on the tailnet address. On Linux a board on `0.0.0.0` can't bind beside it: the server stops with `port <port> is in use on 0.0.0.0` and names this setting. macOS lets both bind, so a laptop rarely needs it. Behind a forwarder every request reaches the board from `127.0.0.1`, so who can open the board is decided by the forwarder and the tailnet policy, not by the server's address check ([Serving](#serving)). Only these two values are allowed, since the session hooks always post to `127.0.0.1`.

`remoteUrl` is the address in the links devboard prints for other devices: `remote:` from `start`, `preview`, and `rc`, and `remote=` from `link` and `serving`. It is a scheme (`http` or `https`) and host with no port or path; a trailing `/` is fine. devboard appends each board's or dev server's own port, so `devboard link 7` prints `remote=https://box.example.ts.net:20000/#7`. When it is set it replaces the tailnet URL, with or without Tailscale; unset, `remote` is the tailnet URL over plain http, and absent without Tailscale.

The proxy behind it is yours to set up: devboard assumes it listens on the same port as each board and dev server and forwards to that port on localhost, for example `tailscale serve --bg --https=20000 http://localhost:20000` for a board on 20000. The page's own links (the [repo switcher](#the-page) and the served app's link) still use the host the page was opened on.

`port` is the board's port, for every repo: `start`, `rc`, `stop`, `link`, `doctor`, the server, and the [session hook](#session-hooks) all read it, and [`devboard preview`](#previewing-a-branch) runs on `port + 1`. `DEVBOARD_PORT` overrides it for one run. It is a setting for you rather than the repo because it only has to differ between the users of one machine, so users of a shared machine each pick their own, and a machine that only allows some ports can pick one of those. One board runs at a time until a single server serves every repo; `start` and `rc` refuse a port that another checkout's board holds.

An unknown key, invalid JSON, a `remoteUrl` with a port or path, or a `port` that is not a whole number from 1 to 65534 is an error naming the file, in every command that reads it.

### shell

`devboard shell` prints shell functions for `~/.zshrc` (bash works too) that work in every repo, so no repo needs its own aliases ([`src/shell.ts`](../src/shell.ts)):

- `_rc`: `devboard rc`, as one of your [profiles](#profiles);
- `_devboard`: `devboard start` from the repo root, which starts the board in the background;
- `_check <branch>`: fetch and check out a remote branch, fast-forwarding;
- `_reset`: hard-reset the current branch to its upstream.

### plugin-dir

`devboard plugin-dir` prints the folder of the plugin that comes with the package ([`src/plugin.ts`](../src/plugin.ts)): `plugin/` beside `devboard/` in a source checkout, else `plugin/` inside the installed package. `rc` and the launcher pass it to `claude --plugin-dir`, so their sessions load the plugin without an install; for plain `claude` sessions, export it as `CLAUDE_CODE_PLUGIN_DIRS` ([repo-setup.md](../../plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard)). It exits 1 when the package has no plugin folder.

### doctor

`devboard doctor` checks, read-only, that this laptop and repo are set up for the workflow ([`src/doctor.ts`](../src/doctor.ts)). It prints a **Required** section, then an **Optional** one. A line is ✓, ✗ with the fix, – when a check is skipped, or `·` with a `to add:` line saying how to get an optional thing. It exits 1 only when a Required check fails, or when a configured server script is missing; Optional lines never fail.

Required:

- tools on `PATH` (`op` only when the profile has `secrets: "op"`), the [runner](#runners)'s own checks for each runner type the profile uses (Claude Code: `claude` on `PATH` and logged in; Antigravity: `agy` on `PATH` and signed in, which `agy usage --json` exiting 0 shows), `GITHUB_USERNAME`, the board port with where it comes from (`DEVBOARD_PORT` or the settings file), the preview port after it, and the `host` they listen on, plus a `·` line naming the checkout when another one's board is on the port, and no profiles or plans left in the pre-0.16 folders (the fix is the command that moves them into [`~/.devboard`](#profiles));
- your [profile](#profiles) (`DEVBOARD_PROFILE`, else the default) and its env file: `GH_TOKEN`, no `op://` reference left as a template placeholder, and git's credential helpers reset to only `gh`. A profile with no env file skips these;
- the plugin bundled with this devboard, not declared by the repo's `.claude/settings.json`, and with no installed copy left in your own `~/.claude/settings.json` (the fix names the command that removes one); no duplicate hooks, `.devboard/worktrees/` ignored (the fix names `.gitignore` for a committed config and `.git/info/exclude` for a per-user one), and the `workflow.worktreeSetup` script present when that setting starts with a path;
- the config file devboard read, committed or per-user, with the keys this version knows that it doesn't state (`✓ config — <path> — not stated: tracker, workflow`). Defaults still apply, so it never fails; it is how a file written by an older `devboard init` catches up. Keys under a station that is off, and tracker moments, aren't listed. With no config at all it fails (`✗ config — none; running on GitHub defaults (no project board)`, fix `devboard init`), the worktrees ignore fix names `.git/info/exclude`, and the board check is skipped ([Running without a config](#running-without-a-config));
- as the profile's account, from the [code host](#trackers-and-code-hosts): the token is one GitHub accepts, a `GIT_COMMITTER_EMAIL` in the env file is that account's noreply address, and Write on the repo; then, from the tracker, the board (found by title, writable) and each `move` target in `tracker` present: a missing field or option fails with the moment that names it.

Optional:

- `dev servers`: each script of the servers station present (a configured script that is missing fails), or `·` with how to add the station;
- `serve worktree prefix`: `·` when the config still states the old default `.claude/worktrees/serve-`, with the `devboard config set` command that moves it to `.devboard/worktrees/serve-`;
- `test DB`: the test-DB station's `lockDir`, or `·` with the `devboard config set stations.testDb` command;
- `OKF docs bundle`: an [OKF](../../plugin/docs/okf.md) bundle at `docs/index.md`, for either config location;
- `main ruleset`: `main` requires an approving review, or `·` naming the template a repo admin applies ([repo-setup.md](../../plugin/docs/repo-setup.md#5-github-repo-settings));
- `bot-branches ruleset`: a branch outside the `branchPrefix` (doctor asks GitHub which rules apply to `devboard-doctor-probe`, which needs only Write) has a `creation` or `update` rule, or `·` naming the template. It does not check that the ruleset lets the prefix through;
- `delete branch on merge`: the repo setting is on, or `·` with the `gh api --method PATCH` command a repo admin runs (also when the setting can't be read).

A script path is relative to the repo root or absolute, so scripts can live outside the checkout ([repo-setup.md](../../plugin/docs/repo-setup.md#what-setup-writes-by-config-location)).

The code host and tracker supply their own lines; for GitHub they need `gh` authenticated as the profile's account, so outside `_rc` they are skipped, as one Required line with the command to run them (`op run --env-file=<the profile's env file> -- devboard doctor`), and the Optional GitHub lines are left out. doctor checks the account against the repo, never against a name the repo expects. `/devboard:setup` runs it at the end.

`devboard config <key>` prints one value of the repo's config as JSON (dotted keys, e.g. `runnerArgs.claude` or `stations.servers.up`), for scripts and skills that share it; `--raw` prints a string value without quotes, ready to run as printed. A worktree-isolated session refuses `sh -c "$(…)"`, so the skills read the value first and run it as a plain command. A missing key, or one that is `null` (a station that is off), exits 1 with no output; an absent `workflow` prints with every key at its default. `devboard config` with no key prints `file=<path>` on its first line, then the whole resolved config as indented JSON, defaults filled in. `devboard config set <key> <value>` changes one dotted key in the file the config comes from: the value is parsed as JSON when it parses (numbers, arrays, objects, `null`) and is a string otherwise. The whole file is validated before it is written, so an unknown key or a bad value exits 1 and leaves the file as it was. `/devboard:setup` sets a repo up with `init` and `config set` alone.

`devboard serving` prints what the servers station is serving, from its `servers.lock`, as one line: `worktree=<path> branch=<ref> issue=<id> app=http://localhost:<appPort> remote=<remote>:<appPort>` (no `remote=` without [`remoteUrl`](#settings) or Tailscale). It prints nothing when nothing is served, and exits 1 when the station isn't configured. The `serve` skill uses it to find the served worktree and its URLs.

`devboard link <issue>` prints this repo's dashboard URLs for one issue, as one line: `local=http://localhost:<port>/#<issue> remote=<remote>:<port>/#<issue>` (no `remote=` without [`remoteUrl`](#settings) or Tailscale), with the port as `devboard start` picks it. The page highlights the card the hash names and scrolls it into view. The skills end with it to hand the next stage to a devboard button ([workflow.md](../../plugin/docs/workflow.md#handing-off)). `devboard link --plan <issue>` prints the issue's [plan page](#the-page) instead (`/plan/<issue>` in place of `/#<issue>`), which `/p` gives when it finishes a plan.

`devboard plan dir` creates this repo's per-user [plan folder](#plans) and prints it; `devboard plan path <issue>` prints the issue's plan file in it. Skills take plan paths from these and never build them by hand. `devboard worktree add|remove <name>` makes and removes a session's [worktree](#worktrees).

`devboard track <moment> <issue>` runs the [tracker](#tracker) actions `devboard.json` maps to a workflow moment; the skills call it wherever they used to set Status.

For UI work: `bun run dev:server` (API on your board port) and `bun run dev` (Vite on 4301, proxying `/api` and `/hooks` to `DEVBOARD_PORT`, else 20000) in `devboard/`, both started from the target repo's checkout so the config is found; with another `port` in your settings, set `DEVBOARD_PORT` for both. After changing the page, `bun run build` so `bun run start` serves the new `web/dist`.

### Previewing a branch

To look at a devboard change before it is released, run the branch's devboard from a clone of this repo against a target checkout:

```bash
# builds the page and serves it on the port after your board's (20001 by default)
bun run --cwd <devboard clone>/devboard preview --root <target checkout>
```

`--root` defaults to the current directory. The preview reads the target's `devboard.json`, lock dirs, and tmux sessions like your own devboard, but keeps its own sessions file (`~/.devboard/sessions/<owner>/<repo>/preview/`), and hooks still go to your own board's port, so its sessions show only what tmux reports. It runs without `op run` or `caffeinate`, inheriting the profile's env from the shell or session that starts it (with the profile's `secrets: "none"` Bun still loads its `envFile`). It is for looking at the change: launch and stop sessions from your own devboard. It exits on its own 30 minutes after its last page closes (no open page and no request), so a forgotten preview stops polling GitHub; run it again to bring it back. A preview is not listed on [other boards](#other-boards), shows its repo name without a menu, and only prints its URL, without opening the browser.

## Configuration

devboard finds the repo root with `git rev-parse --show-toplevel` from where it is started and reads its `devboard.json` from one of two places:

- **Committed**: `devboard.json` at the repo root, for a team that shares one config.
- **Per-user**: `~/.devboard/repos/<owner>/<repo>/devboard.json` (under `$DEVBOARD_HOME` when set), keyed by the origin like [plans](#plans) (`local/<checkout name>` without a GitHub origin), so every clone and worktree of the repo reads the same file. This is for a repo where only you use devboard: nothing is committed.

The committed file wins when it exists, and the per-user file is then ignored; the two are never merged. `devboard init --project <board title>` writes the per-user file with every key spelled out at its default (`--committed` writes the committed one instead). It refuses to overwrite a file, and refuses the per-user file while a committed one exists. Defaults stay in code, so a file that leaves a key out gets its default and a release that adds a key doesn't break an older file; [`devboard doctor`](#doctor) lists the keys a file doesn't state. With neither file, the skills' commands still run ([Running without a config](#running-without-a-config)); an invalid file stops devboard with an error naming the file and the bad key, and never falls back to defaults. Unknown keys are errors too, so a typo does not silently fall back to a default. [`devboard.example.json`](../devboard.example.json) is a full example.

`issues` and `code` are required: they declare the issue tracker (issues, the board, its moves, comments, and assignees) and the code host (PRs, accounts, and repo settings) the repo uses. Each is an object with a `kind`; `github` is the only kind of either for now, and the GitHub tracker also needs `project`, the board's title. A file without either is an error that shows what to add. A top-level `project`, which older versions read, is an error that says to move it into `issues`, a `claudeArgs` is an error that says to replace it with `"runnerArgs": { "claude": <the same array> }`, and a `port`, which moved to your [settings](#settings) in 0.38, is an error that says to remove it and how to keep the number.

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
    // how to try a branch on the laptop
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

`branchPrefix` is how the board tells work PRs from other PRs, so everyone sharing a board must use the same one: commit it (or agree on one value in each per-user file), since a teammate's board can't find work PRs made under a different prefix.

`${VAR}` in a `lockDir` expands from the environment (`TMPDIR` defaults to `/tmp`). The page shows only configured stations and leaves the Stations panel out when there are none; the cat room keeps the scratching post and cat tree as furniture, empty. Below, `<prefix>` is the configured `sessionPrefix`, and paths and commands not under devboard are examples.

### Running without a config

With no `devboard.json` at either location, the commands the skills call still work, so a session started in a repo that was never set up (`rc` starts one with no board) can plan and work issues:

- `plan dir`, `plan path`, `branch`, `worktree`, and `approach-marker` need only the repo root, whatever the origin.
- When `origin` is a GitHub repo, `config`, `auth`, `me`, `issue …`, `pr …`, `status`, and `doctor` run on the defaults `devboard init` writes: GitHub issues, GitHub code, every other key at its default, and no project board. They print nothing extra. With no board, `status <issue>` prints an empty line and `status <issue> <status>` fails, as on any tracker that can't move issues. `devboard config` prints `file=none (GitHub defaults)`.
- `track` prints `no board set up for this repo; nothing tracked (devboard init sets one up)` and exits 0.
- When `origin` isn't GitHub, or there is none, the config, tracker, and code commands fail with one message: no `devboard.json`, origin isn't a GitHub repo, run `devboard init`. `branch` still uses `claude/`.
- The board and its commands (`start`, `stop`, `preview`, `serving`, `link`, and `rc`'s board) need a config either way and fail with the `devboard init` error.

[`devboard doctor`](#doctor) is where the missing setup shows.

### Trackers and code hosts

devboard reaches issues only through the configured issue tracker and PRs only through the configured code host, the two seams in [`src/hosts.ts`](../src/hosts.ts). The **tracker** lists open and recently closed issues and runs the [tracker](#tracker) actions it supports (`move`, `comment`, `assign`, which also claims an issue on launch and assigns it from Backlog); the **code host** lists work PRs and merged PRs and reports the API budget for the page header. Failures from either come back as one error type with a reason (`unauthenticated`, `not-found`, `unsupported`, `rate-limited` with when to retry, or `failed`), and the board's backoff waits for a rate-limited one's reset. GitHub is the only kind of either for now ([`src/github/`](../src/github)); both run `gh` and share one GraphQL request per poll.

### Issue and PR commands

The workflow skills reach issues and PRs only through these commands, so they read the same whatever the tracker or code host is ([`src/cli.ts`](../src/cli.ts)). Commands that write text take `--body-file <path>`, or `-` for stdin, so markdown survives quoting.

| Command | Prints |
| --- | --- |
| `devboard issue view <issue>` | JSON: `id`, `title`, `body`, `url`, `state` (`open`/`closed`), `labels` and `assignees` (string arrays of names and logins), `comments` (`{author, body, createdAt}`) |
| `devboard issue create --title <t> [--label <l>] --body-file <f>` | `id=<id> url=<url>` |
| `devboard issue edit <issue> --body-file <f>` | a confirmation line; replaces the body |
| `devboard issue comment <issue> --body-file <f>` | a confirmation line |
| `devboard issue assign <issue> <login\|me>` | a confirmation line |
| `devboard issue close <issue> --reason completed\|not-planned` | a confirmation line |
| `devboard issue labels` | the tracker's labels, one per line |
| `devboard issue states` | JSON: the board's single-select fields and their options, `{ "<field>": ["<option>", …] }` (GitHub: the project's fields, `Status` among them), for [setup's tracker mapping](#tracker) |
| `devboard pr find <issue> [--open]` | JSON for the issue's newest work PR, found by branch (`<branchPrefix><issue>-`, as the board finds them): `number`, `url`, `state` (`open`/`closed`/`merged`), `draft`, `branch`; nothing when there is none |
| `devboard pr create --head <b> --title <t> --body-file <f> [--draft] [--base <b>]` | `id=<pr> url=<url>`; `--base` defaults to `main` |
| `devboard pr ready <pr> [--undo]` | a confirmation line; `--undo` turns it back to draft |
| `devboard pr edit <pr> --body-file <f>` | a confirmation line; replaces the body |
| `devboard pr comment <pr> --body-file <f>` | a confirmation line |
| `devboard pr feedback <pr>` | JSON: `comments` (`{author, body, createdAt}`), `reviews` (`{author, state, body, submittedAt}`), and `inline` (`{id, author, path, line, body, createdAt, inReplyTo?}`) |
| `devboard pr reply <pr> <comment-id> --body-file <f>` | a confirmation line; replies to an inline comment |
| `devboard me` | the dev's login on the tracker: `$GITHUB_USERNAME`, else the laptop's own `gh` login |
| `devboard auth` | `issues=<kind> as <login> code=<kind> as <login>`, the accounts the tracker and code host act as; exits 1 with the fix when either isn't authenticated |

`<pr>` is whatever `pr find` or `pr create` printed, passed back as is. Exit codes: 0 done, 1 failed, 2 bad usage, and **3** when the configured tracker or code host can't do that action (`the <kind> tracker can't close` or `the <kind> code host can't ready` on stderr). On 3 a skill says so in one line, gives the user the text to apply by hand, and carries on. Reads are required of every tracker; `create`, `edit`, `comment`, `assign`, `close`, and `labels` are optional actions, declared per kind in [`src/kinds.ts`](../src/kinds.ts), and `states` an optional read that exits 3 the same way (`the <kind> tracker can't list its states`). Only `move`, `comment`, and `assign` can be [tracker](#tracker) moment actions. Likewise every code host finds work PRs and reads feedback, and `create`, `ready`, `edit`, `comment`, and `reply` are its optional actions.

### Tracker

The skills never set a project field by name. At each workflow moment they run `devboard track <moment> <issue>`, which runs the actions `tracker` maps to that moment, in order ([`src/tracker.ts`](../src/tracker.ts)). With no `tracker`, or a moment missing from it, nothing is written.

| Moment | Fired by |
| --- | --- |
| `filed` | `/devboard:issue` after creating an issue, `/refine` for split children that still need refining |
| `refined` | `/refine` when the issue is ready to plan, and for split children that are ready |
| `plan-started`, `plan-ready` | `/p` at its claim, and once the plan file is written (a re-plan fires both) |
| `work-started`, `work-ready` | `/work` at its claim, and after the PR is marked ready |

Each action is an object with one key:

- `move`: `{ "field": "<name>", "option": "<name>" }` sets a single-select field of the `issues.project` board, adding the issue to the board first if it is not on it. `field` defaults to `Status`; field and option names match exactly.
- `comment`: `"<text>"` comments the text on the issue, as is.
- `assign`: `"<login>"` adds an assignee; `"me"` is the dev, as `devboard me` prints it (on GitHub `$GITHUB_USERNAME`, else the laptop's own `gh` login), not `gh`'s `@me`, which in a session is often the bot account.

Unknown moments, unknown action keys, empty strings, and an action the configured tracker kind can't run (`tracker.plan-started[0]: move is not supported by the <kind> tracker`) are config errors. `devboard track` prints one line per action (`#18 plan-started: Status → In Progress`, `… assigned mjarvis1997`, `… commented`), and a failed action as `#18 plan-started: Status → In Progress failed: <reason>` on stderr before going on to the next. It exits 0 whenever the moment is known, so a skill never stops on a tracker error; 1 for an unknown moment.

`/devboard:setup` builds the mapping from the board's own states ([`devboard issue states`](#issue-and-pr-commands)), asking which state each moment moves to, or none. For example, this repo keeps its board's Status in step with the workflow: `filed` → `Backlog`, `refined` → `To Do`, `plan-started` and `work-started` → `In Progress`, `work-ready` → `In Review`, each a `move` on `Status`. `plan-ready` has no action, so the issue stays `In Progress` while its plan waits for approval: `In Review` means finished work that waits for review, as on an agile board.

### Project board

devboard finds the board by exact title among the repo owner's projects: the title must equal `issues.project`, case included. The board itself never reads it: stages come from the work PR, assignment, and this laptop's sessions and plan file ([Pipeline stages](#pipeline-stages)); only the [tracker](#tracker)'s `move` actions write to it. devboard needs no option names of its own: you set up the board's states by hand, as on any tracker, and the mapping names whichever ones you have, matched exactly. The account the sessions run as needs Write on the board ([repo-setup.md](../../plugin/docs/repo-setup.md#2-install-devboard)). [Doctor](#doctor) fails when a `move` names a field or option the board doesn't have. `devboard status <n> [<status>]` prints or sets an issue's Status by hand.

## Happy path

1. Click **Assign to me** on an issue in Backlog (or assign yourself on GitHub): assigning is what puts an open issue on the board, in To Do. To settle it first, click **Refine** on its card: the session asks you its questions (answer in the Claude app; they show in Waiting on you), then rewrites the issue. Click **Plan** on its card. The session writes the plan to this laptop's [plan folder](#plans); nothing is pushed. The card moves to Plan ready and shows in Waiting on you. The session then reads **finished: close it**: click **Close**.
2. Read the plan on the board's plan page (the card's `plan` link). To change it, click **Re-plan**: the session asks what to change (answer in the Claude app or the terminal) and rewrites the file. To drop the idea, close the issue as not planned.
3. **Work** approves the plan. The session works the steps on a draft PR, ticking them in the plan file (progress `k/n` on the card), then marks it ready; the card moves to Work review. If the plan offers approaches, the session asks for the pick first. **Close** the session.
4. Optionally **Serve** to try the branch (the URL is in the Dev servers station and the serve session's reply), then **Stop serving** when you are done.
5. Review the work PR on GitHub. To have Claude change something, leave comments (or request changes) and click **Re-work**: the session turns the PR back to draft (the card moves to Working), addresses the review, and marks it ready again. Otherwise merge it; the issue closes and the card moves to Recently completed.

Closing a finished session only ends the Claude process and its tmux window; the PR, the issue, and the transcript are unaffected, and no other action is needed. Leaving it open lets you ask it follow-ups, but blocks launching the same skill on that issue again (a re-plan needs the plan session closed first). The plan file stays in the plan folder after the work PR merges, and the done card still links it.

## The page

Waiting on you, Stations, and Sessions share the top row (60/20/20 on a laptop). Pipeline, Teammates, Recently completed, and Backlog fold behind the caret on their heading.

- **Repo name and switcher**: the header shows the repo's name (the checkout's directory name) beside the devboard title. When other devboards are running on this machine the name is a menu of them, by name; picking one opens that board's main page in the same tab, on the host the page was opened on, so it works on localhost and over the tailnet. With no other board running it is plain text. How boards find each other: [Other boards](#other-boards).
- **Activity**: the grid icon at the top right, on the devboard title's row, opens a heatmap of every PR merged into the repo in the last 30 days (work and any other branch), one square per local day, greener with more merges (0 / 1 / 2–3 / 4–5 / 6+). Hovering a square previews that day's PRs by title; clicking or tapping pins it.
- **Cat room**: the cat-face icon beside Activity opens [`/pets`](#cat-room-pets).
- **Waiting on you** (top, loudest): every plan ready to read, work review, and session waiting on a permission prompt or question, each with the link or place that resolves it (a plan-ready row links `plan` to the plan page when this laptop has the plan, a work-review row its `PR #n`; a row notes an approach to choose, changes requested, and merge conflicts), grouped under the owner's avatar and GitHub username (you first, then other devs alphabetically, then unclaimed). Your devboard's sessions are yours; a review belongs to the issue's first assignee. Prompts and questions are answered in the Claude app (Remote Control, listed under Code; a waiting session's row links straight to it) or with `tmux attach -t <session>`; devboard is not a chat client.
- **Stations**: the test DB holder and its queue, and which issue the dev servers are serving, with the app URL on the host you opened devboard on and a `Stop serving` button.
- **Sessions**: every `<prefix>-*` session, its state, last hook event, a **Join** button that opens it in the Claude app (once its Remote Control URL is known; see [Sessions](#sessions)), and a stop button. For a session whose [runner](#runners) has no Join link, **Join** copies `tmux attach -t <session>` instead, and its tooltip shows the command; the waiting row for it says to answer with that command alone.
- **Pipeline**: your open issues, one column per in-flight stage (below); `done` has its own section, and teammates' issues their own. The lanes are To Do, Planning, Plan ready (`plan_review`), Working, and Work review. Cards show the claim (assignee avatar), labels, step progress from the plan file's ticks (a segmented bar on Working cards, one segment per plan step, the current one pulsing while a session runs; `k/n` on Work review), badges (`choose approach`, `changes requested`, `merge conflict` when the open work PR conflicts with `main`), links to the issue, its plan page (`plan`, whenever this laptop has the plan file, done cards included), and its work PR, any live session with **Join** leading the buttons once its Remote Control URL is known, and the actions for the stage: `Plan` (to do), `Refine` (to do: launches `/devboard:refine`), `Work` (plan ready, with the plan file on this laptop and no plan session still busy: approves the plan and starts the work session), `Re-plan` (plan ready, no live work session: the session asks what to change), `Resume` (working, no live session), `Re-work` (work review, no live work session; the session addresses the work PR's review comments on its draft, then marks it ready again), `Serve` (working, work review), `Stop serving` (while serving; see [Serving](#serving)), `Stop <verb>` (live refine, plan, or work session). A refusal shows inline on the card; replacing another issue's dev servers asks to confirm.
- **Plan page** (`/plan/<id>`): the issue's plan file rendered read-only, on localhost or over the tailnet, with a header (`← board` back to the card, the issue link and title, its stage, `steps k/n`, and when the file last changed). Ticks show as checkboxes, the Steps checklist links jump to each `## Step <n>` section, and outside links open in a new tab. Raw HTML in the plan is shown as text, since plans quote issue text and the page is served on the tailnet. The page re-reads the plan whenever the board sees its ticks change, so a work session's progress shows without a reload. Without a plan file on this laptop it says so: plans live on the machine that planned them.
- **Teammates**: open issues assigned only to other devs (`teammate`), in two columns, with their assignee avatar and work PR link and no launch buttons; open even when empty. A teammate's issue is theirs to plan and work, so it stays out of the lanes.
- **Recently completed**: the 10 most recently completed issues (closed, or work PR merged), newest first, in two columns, each card saying when it completed. Kept out of the Pipeline so the done pile doesn't crowd the stages still moving.
- **Backlog**: the open issues nobody is assigned to, from the poll's 100 most recently updated open issues, most recently updated first, in two columns, each with its labels and age; open when there are any. **Assign to me** assigns the issue to you with the profile's token ([`/api/assign`](#launching-claims-and-release)), and it moves into your To Do lane. Backlog issues are not in a lane, the Waiting-on-you strip, or the cat room.

## Cat room (/pets)

`/pets` is a second page over the same live state, drawn as a cozy isometric lofi study room in three.js with no labels or panels: each in-flight issue is a cat at the spot for its stage, and a need bubble over a cat means its Claude session is waiting on you. A cat's state is learned from where it is; with a mouse, hovering a cat previews its card along the bottom and clicking pins it there; hovering a piece of furniture names the spot, except the basket, which previews the PR heatmap. On a phone a tap opens the card. A cat's card shows its issue's card from the main page, the same component. The model (zones, needs, click targets) is the pure `packages/devboard/src/pets.ts`; the page and scene are in `packages/devboard/web/src/pets/`, and three.js is loaded only on this page.

| Stage | Zone | The cat |
| --- | --- | --- |
| Teammate's issue, any stage | Teammates' bed | naps |
| To do | Bed | naps |
| To do, refining | Mirror | grooms itself |
| Planning | Map | reads the map |
| Plan ready, Work review | Door | waits by the door (on you) |
| Working | Desk | types on the laptop |

A To Do cat goes to the mirror while its refine session is starting, running, waiting, idle, or finished but still open, and walks back to its bed once the session ends.

Cats are low-poly figures: one walks or hops to its new spot when its stage changes, and pops in or out when it appears or leaves. Teammates' open issues nap in the rose teammates' bed beside the lavender To Do bed, whatever their stage. A cat's coat and name come from a hash of the issue id (a GitHub issue's number itself), so a cat looks the same on every device and after a reload.

- **Needs** come from the issue's most urgent live session (refine, plan, work, or serve): **food** for a permission prompt, **water** for a question, **yarn** (play) for an idle session waiting for input or serving a branch to try, a **drumstick** (hungry) once such a session has sat idle for over 5 minutes (so the page meows again), and a **heart** (pets) for a finished session to close. With no session need, a cat whose plan or work review is waiting on you is bored and shows **yarn** too. `starting` and `running` sessions need nothing, and a cat whose session is busy is never bored. In the board's status-light colours, a cat with a need shows its emoji in an amber thought bubble over an amber ring, a cat whose session is starting or running gets an emerald ring. A teammate's waiting cat (a review whose issue's first assignee is another dev, by the main page's ownership in `src/waiting.ts`) keeps the amber ring but has no bubble. Sessions are always yours, since a devboard only sees its own laptop's; with your login unknown, every cat counts as yours.
- **Hovering or clicking a cat**: with a mouse, hovering a cat previews its card in the same spot the pinned card uses, and clicking pins it; while a card is pinned (or the whiteboard list is open), hovering another cat or server shows that one's card until the pointer leaves, and the selection ring follows whichever card is on screen. On a phone a tap opens the card, with no preview. The card (a sheet along the bottom on a phone) shows the cat's name, where it is and what that means, a status line in the board's session colours (yellow with its need when it waits on you, green with the verb while a session is starting or running; a server's hover tooltip shows the same dot), then the board's card for its issue (`web/src/Card.tsx`, the same component as the main page, so its labels, avatar, badges, step bar, `plan` · `work #n` links, live session lines, and buttons match, with the same confirm prompts and inline errors), with **Join** leading its buttons for the session that produced its need (else any live session with a Remote Control URL). A plan-review cat with no session URL targets the board's plan page when this laptop has the plan, for example from its notification. A generic cat has none. Clicking elsewhere or Escape closes the card.
- **Scratching post** (test DB): the holder scratches it and the queue sits beside it in order. **Cat tree** (dev servers): the serving issue's cat perches on top, and clicking the tree opens the served app on `:3000`. A cat at a station is drawn there instead of in its zone; a lock taken outside a ticket session is a plain grey cat whose card says "Someone's terminal". **Basket**: the recently completed issues sleep in it, at most 12. Its cats can't be hovered or clicked one by one; the basket and the pile on it act as one spot. Hovering it previews the main page's **Activity** heatmap near the top of the room, clear of the basket, and clicking pins it like a cat's card.
- **Alerts**: when one of your cats (not a teammate's) gains a new need while the page is open, the page meows loudly (synthesised with Web Audio, with the radio dipped for a moment so it is heard) and, on `localhost`, shows a browser notification that opens the cat's target. Loading or reloading the page never alerts. Sound and notifications are on by default, but browsers keep audio locked until you interact, so the first click or keypress anywhere on the page unlocks audio and asks for notification permission; until then the speaker icon in the header pulses amber. Notifications need a secure context, so over the tailnet's plain http only the meow plays (the icon's tooltip says so). The mute state is remembered in the browser's `localStorage`.
- **Waiting-on-you whiteboard**: beside the door hangs the board's **Waiting on you** list (the same rows, from [`src/waiting.ts`](../src/waiting.ts)), handwritten with `#n`, the reason, and the title under each owner's avatar and username, grouped and ordered like the main page (you first, other devs alphabetically, unclaimed last), six rows at most with a "+n more". An avatar that can't load (for example the `github.com/<login>.png` fallback, which may fail CORS) is drawn as the owner's initial. An amber light over it pulses and washes the wall while anything is waiting, and is dark when nothing is. Clicking the whiteboard opens the full list, grouped by owner like the main page, with the same links to resolve each row.
- **Session servers**: each Claude session is a big server along the left wall, live ones first (a row on the floor, then a row stacked on top, eight at most). Its light strips, floor glow, and screen face are in the board's status-light colours: green and steaming while it is starting or running, yellow when it is waiting or idle (it needs you), dark once ended. The screen names its verb and issue; hovering previews its session card and clicking pins it, like a cat's: the session's name, its issue, its state in the same colours with its last event, and, like a row of the main page's Sessions list, **Join** (greyed out, with the reason in its tooltip, while a live session has no Remote Control URL yet; a [branch preview](#previewing-a-branch) never gets one, since hooks go to 4300) and **Stop** (**Close** once its skill is done; **Stop serving** for a serve). Clicking a server also rings its issue's cat.
- **Zoom and pan**: the mouse wheel (or a trackpad pinch) zooms toward the cursor and a drag pans; on a phone, pinch with two fingers to zoom and drag to pan. Zoom runs from 1× (the whole room) to 3× and starts at 1.3×; the last zoom is remembered in the browser's `localStorage`.
- **Ambience**: the window's sky follows the local clock, the wall clock shows the real time, and a lava lamp glows on top of the bookshelf. The record player, or the now-playing chip, tunes in a free lofi hip-hop internet radio station, moving to the next station in [`src/radio.ts`](../src/radio.ts) if one is down, and the chip shows the song and artist. Browsers can't read a stream's titles, so the page polls `GET /api/radio/<station>` every 20 s while it plays, and the server reads the stream's ICY metadata (cached 15 s, known stations only). Under the radio plays a faint city generated with Web Audio (no audio files): street rumble, the odd passing car, and rain now and then. It is off on load because browsers block autoplay, and the header's sound button mutes it along with the meow. Separately from the radio, each busy spot plays a sound matching what its cat does, decided by `soundingSpots` in [`src/pets.ts`](../src/pets.ts): keyboard typing at the desk, a purr at the mirror, paper rustles and pencil strokes at the map, and claws on sisal at the scratching post, each while a cat there has a session starting or running (at the post only the holder counts, never the queue), plus a low hum at the cat tree whenever a cat perches there, i.e. while the dev servers are up. A spot plays once however many cats are there; the beds, door, and basket stay silent; the mat is only a rug now that no stage sits there. All are synthesised with Web Audio, wait for audio to be unlocked, and follow the mute button.

## Another dev

Each dev runs their own devboard on their own laptop; there is no shared server. GitHub is the only shared state: the assignee is both the claim and what puts an open issue on the board (devboard refuses to launch on someone else's), and the work PR gives the later stages. devboard doesn't read `Status`. An issue assigned only to another dev shows in **Teammates**, not the lanes; since their sessions, locks, and plan files are not visible, it sits in To Do until their work PR opens, then moves to Working or Work review (which the Waiting-on-you strip groups under them). An open issue nobody is assigned to shows in every dev's **Backlog**, for anyone to take.

## Follow-ups

- A pixel-art room view of the same `/api/state` (sessions at stations, the test-DB queue, a wave for waiting-on-you), as a third page alongside the main board and the [cat room](#cat-room-pets).
- HTTPS and push notifications for waiting-on-you, through Tailscale Serve.

### Runners

devboard drives an agent harness only through a **runner**, the seam in [`src/runners.ts`](../src/runners.ts), as it reaches issues and PRs through the [tracker and code host](#trackers-and-code-hosts). A runner builds the command for an unattended board session (and the line that means it is ready for the typed prompt), the command `devboard rc` runs, the prompt that starts a plugin skill, and how the bundled plugin is loaded; it maps [hook events](#session-hooks) to [session states](#sessions), finds a session's Join link, says what the board may show for its sessions, and runs its own [doctor](#doctor) checks. There are two: Claude Code ([`src/runners/claude.ts`](../src/runners/claude.ts)), the default, and [Antigravity](#antigravity). Everything below that names `claude`, Remote Control, or the Claude app is the Claude Code runner's. A runner's `supports` says what the board may show: whether its sessions have a Join link (and the app it opens), stop on a question, and show a permission prompt.

#### Antigravity

The `antigravity` runner ([`src/runners/antigravity.ts`](../src/runners/antigravity.ts)) runs Google's Antigravity CLI, `agy`, tested against agy 1.5.30. A profile uses it with a runner of `"type": "antigravity"`, as its `defaultRunner` or for some `stages`, and a repo can pin `runnerArgs.antigravity`. A board session runs, at the repo root:

```bash
env AGY_CLI_DISABLE_AUTO_UPDATE=true agy --mode auto --remote-control \
  --log-file ~/.devboard/logs/<session>.log \
  --settings '{"trustedWorkspaces":["<repo>"]}' \
  --add-dir <repo>/.devboard/agy <runnerArgs.antigravity> <the runner's args>
```

- **Plugin.** agy has no `--plugin-dir`, skips a symlinked plugin, and doesn't read `.agents/plugins.json` from an `--add-dir` folder. So before each launch and `rc`, devboard copies the bundled plugin to `<repo>/.devboard/agy/.agents/plugins/devboard/`, staged beside it and swapped in. The folder holds a `.gitignore` of `*`, so git never shows it, and it is a cache: delete it at any time. Only sessions given `--add-dir` load it, never a plain `agy`. agy runs commands in the workspace folder that sorts first, which is always the repo, since the copy is inside it. `rc` outside a set-up repo runs `agy` without the plugin.
- **Trust.** `--settings` trusts the repo for that session only, so a launch never stops at "Do you trust this folder?", and agy's saved settings are untouched.
- **Mode.** `--mode auto`. Where auto mode isn't available (some business and enterprise accounts), agy says so and falls back; put `"args": ["--mode", "accept-edits"]` on the runner, since the last `--mode` wins. devboard never passes `--dangerously-skip-permissions`.
- **Prompt and Join.** The prompt (`/devboard:p 42`) is typed once the pane shows remote control's `… on another device to take over` line, about 2 s after launch. Join opens `https://antigravity.google.com/r/<id>-v2` in the Antigravity web or mobile app, with the id read from the session's `--log-file`.
- **States.** From [the plugin's Antigravity hooks](#session-hooks): no permission state, since a prompting PreToolUse can't be told apart, so the session shows as running; and no end event, since `/exit` fires no hook, so the [reconcile](#sessions) ends it once its tmux session is gone.
- **Auto-update.** It must be `AGY_CLI_DISABLE_AUTO_UPDATE=true`; agy keeps updating itself with `1`.

## Session hooks

Every Claude Code session started from a configured repo runs `devboard-hook` ([`bin/devboard-hook.sh`](../bin/devboard-hook.sh)) on its lifecycle events, registered by the `devboard` plugin's [`hooks/hooks.json`](../../plugin/hooks/hooks.json). The plugin comes with devboard and is loaded per session with `--plugin-dir` ([repo-setup.md](../../plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard)), so a plain `claude` session sends no events unless `CLAUDE_CODE_PLUGIN_DIRS` is set. That file also holds three hooks that are not devboard's: one approves reads of the plugin's own files, one approves entering a session worktree under `.devboard/worktrees/` ([Worktrees](#worktrees)), and a third `SessionStart` hook prints the plugin's session rules (`rules/AGENTS.md`) into the session's context ([repo-setup.md](../../plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard)). Each `devboard-hook` entry runs only when `devboard-hook` is on `PATH`. The script posts the hook's JSON payload (stdin) to `http://127.0.0.1:<port>/hooks/<Event>`, where `<port>` is `DEVBOARD_PORT` (set by the launcher and `devboard rc`), else the `port` in [`~/.devboard/settings.json`](#settings) (under `DEVBOARD_HOME` when set; read with `sed`, so no Bun start on every tool call), else 20000, with two headers taken from the session's environment:

- `X-Devboard-Issue: $DEVBOARD_ISSUE` — the [issue id](#traces) the session was launched for; empty for a session you started yourself;
- `X-Devboard-Verb: $DEVBOARD_VERB` — `plan`, `work`, `serve`, or `refine`; empty for your own sessions;
- `X-Devboard-Runner: $DEVBOARD_RUNNER` — the [runner](#runners) type the launcher started the session with; empty for your own sessions, which are read as the session's stored runner, else Claude Code.

| Event | Matcher | Meaning for devboard |
| --- | --- | --- |
| `SessionStart` | — | session is running; payload carries `session_id` |
| `PermissionRequest` | — | a permission prompt is showing: waiting on a human |
| `PreToolUse` | `AskUserQuestion` | a question is pending: waiting on a human |
| `PostToolUse` | — | a tool finished: a question was answered or a permission approved, so the session is working again |
| `Stop` | — | the turn finished: the session is idle (or done) |
| `SessionEnd` | — | the session exited |

These are Claude Code's events; the [runner](#runners) maps them to session states.

An [Antigravity](#antigravity) session runs the same `devboard-hook` from the plugin's root `hooks.json`, in Antigravity's format, with the plugin folder as the hook's working directory, so it relies on the `DEVBOARD_PORT` the launcher and `rc` set. Its payloads are camelCase, and the runner maps `conversationId`, `toolCall.name`, and `transcriptPath` to `session_id`, `tool_name`, and `transcript_path` before reading them:

| Event | Matcher | Meaning for devboard |
| --- | --- | --- |
| `SessionStart` | — | session is running (fires with the first prompt, not at launch) |
| `PreToolUse` | `ask_question` | a question is pending: waiting on a human |
| `PostToolUse` | `*` | a tool finished: the session is working again |
| `Stop` | — | the turn finished (`terminationReason: "NO_TOOL_CALL"`): the session is idle |

All payloads carry `session_id`, `cwd`, `hook_event_name`, `permission_mode`, and `transcript_path`; the tool events also carry `tool_name`, `SessionStart` carries `source`, and `SessionEnd` carries `reason`.

The hook is a no-op when no devboard is listening: `curl --max-time 1`, all output discarded, always exit 0. It never prints to stdout, because a `PermissionRequest` or `PreToolUse` hook's stdout is read as a decision; the prompt is always shown as normal. The hooks run synchronously (not `async`) so devboard receives `PreToolUse` before the matching `PostToolUse`.

## Launching sessions

The server runs [`bin/devboard-launch.sh`](../bin/devboard-launch.sh), which starts a skill in a detached tmux session (needs `tmux`):

```bash
# tmux session <prefix>-plan-42 running /devboard:p 42; also work, serve, and refine
bin/dev/devboard-launch.sh plan 42
# kill <prefix>-plan-42
bin/dev/devboard-launch.sh stop plan 42
```

Each session is named `<prefix>-<verb>-<issue>`, and the script refuses to start one that already exists. It runs the command of the board's profile's runner for the verb (the one its `stages` maps the verb to, else its default; Claude Code without a profile) in the repo root, with `DEVBOARD_ISSUE`/`DEVBOARD_VERB`/`DEVBOARD_RUNNER`, `GH_TOKEN`, and every variable the profile's `envFile` sets passed in through `tmux -e`. For Claude Code that command is `claude --permission-mode auto --remote-control <name>` (so the app lists it under that name) plus `--plugin-dir <the bundled plugin>`, the config's `runnerArgs.claude` (a repo can pin the model and effort there, shared with `_rc`) and the runner's `args`; for Antigravity it is the [`agy` command](#antigravity), with the plugin copy refreshed first. The server hands it the root, prefix, env file, and its own port as `DEVBOARD_ROOT`, `DEVBOARD_PREFIX`, `DEVBOARD_ENV_FILE`, and `DEVBOARD_PORT`, which the session's hooks post to, and the session as `DEVBOARD_CMD` (the argv, a JSON array), `DEVBOARD_PROMPT` (the skill command, `/devboard:p 42` for Claude Code), `DEVBOARD_READY` (the regex of the pane line that means the harness is ready for it, `^❯` for Claude Code and `on another device to take over` for Antigravity; empty when the prompt is part of the command), and `DEVBOARD_RUNNER` (the runner type). It expects the profile's env to be loaded already and fails if `GH_TOKEN` is unset rather than calling `op`, because an unattended launch cannot answer Touch ID. It waits up to 30 s for a line matching `DEVBOARD_READY`, types the prompt, and returns.

These are ordinary interactive sessions: Claude Code's are listed in the Claude app under Code and Antigravity's open in the Antigravity app, where permission prompts and questions are answered, or you can `tmux attach -t <prefix>-plan-42` and detach again with `Ctrl-b` then `d`, which leaves the session running (`Ctrl-c` or `/exit` in the pane would end it). `tmux kill-session -t <prefix>-plan-42` is the emergency stop.

## Pipeline stages

The server (`devboard start`, or `bun run start` in `devboard/`, port `DEVBOARD_PORT`, else the [settings](#settings) `port`, on the settings `host`, `0.0.0.0` by default) polls GitHub every 60 s with one GraphQL request ([`pipeline.graphql`](../src/github/pipeline.graphql)): open issues, the 30 most recently updated closed issues, and the 50 most recently updated open, merged, or closed PRs, of which only branches starting with the config's `branchPrefix` count. Open issues with no assignee are dropped from the stages first ([`onBoard`](../src/stage.ts)) and listed as `backlog` instead ([`backlogIssues`](../src/stage.ts): `{ id, title, url, labels, createdAt, updatedAt, commentCount }`, `id` being the [issue id](#traces) as on the pipeline issues, most recently updated first): assigning an issue is what puts it in the lanes, and closed issues stay whoever is assigned. Each remaining issue's stage is derived from its work PR, whether it is closed, and this laptop's live sessions, work worktree, and [plan file](#plans) for it ([`stage.ts`](../src/stage.ts)), first match wins; the project `Status` is not read. GitHub is polled every 60 s, but stages are derived again on every 3 s local tick, so a plan written or ticked shows within seconds:

Branch names and the approach marker are the [traces](#traces) defined in [`src/traces.ts`](../src/traces.ts).

| Condition | Stage |
| --- | --- |
| issue closed, or work PR `<branchPrefix><id>-*` merged | `done` |
| work PR open, draft | `working` |
| work PR open, ready | `work_review` (waiting on you) |
| a live `work` session is on the issue, the checkout has its work worktree, or the plan file has a ticked step | `working` (`/devboard:work` running before its first push, started from the board or from your own session) |
| a live `plan` session is on the issue, and the plan file is missing or older than the session's start | `planning` (a plan or re-plan running) |
| a plan file exists | `plan_review` (plan ready, waiting on you) |
| anything else | `todo` |

Working signals come before planning, so an idle plan session left open beside a work session doesn't pull the card back. Planning ends when the plan is written, not when its session ends, so a finished plan session doesn't hide **Work**; a re-plan that leaves the file untouched stays in Planning until its session is stopped. Another dev's board, which has neither the plan file nor the sessions, shows a planned issue as To Do until its work PR opens. When an issue has several work PRs (a resume), the open one wins, else the latest merged. Each issue also carries `hasPlan` (this laptop has its plan file), `needsApproachChoice` (in `plan_review`, the plan file carries the approach marker), `changesRequested` (the ready work PR's review decision, in `work_review`), `mergeConflict` (the open work PR's `mergeable` is `CONFLICTING`; `UNKNOWN`, which GitHub returns until it has computed it, counts as no conflict), `stepsDone`/`stepsTotal` from the plan file's checklist in every stage (`null` without a plan file), `claimedBy` (assignee logins), `teammate` (open and not done, with assignees that don't include `GITHUB_USERNAME`; with the login unknown, never), `updatedAt` (the issue's last change on GitHub), and for `done` issues `completedAt` (when the issue closed, else when its work PR merged). Only the 10 latest `done` issues by `completedAt` are kept. `GET /api/plan/<n>` returns the issue's plan file as `{ markdown, updatedAt, steps }`, or 404 when this laptop has none. Separately, every minute, it pages through a search for PRs merged in the last 31 days ([`activity.graphql`](../src/github/activity.graphql), [`activity.ts`](../src/activity.ts)) for the heatmap; the page buckets them by local day, so the extra day covers timezones. `GET /api/state` returns `{ fetchedAt, rateLimit, issues, backlog, activity: { prs, error? }, error? }`; `GET /api/events` is an SSE stream that sends it on connect and on every change. A failed poll keeps the last good issues and sets `error`, and pauses every GitHub call (both polls and the refresh after a launch) until the token's GraphQL budget resets when it is spent, else for 5 minutes; `error` ends with the time it will retry.

The server runs as its [profile](#profiles): its `gh` uses the `GH_TOKEN` from the profile's `envFile`, which needs no `project` scope for the board; the skills' `devboard track` calls need it for `move` actions. GraphQL is limited to 5000 points an hour per token, not requests, and every devboard, preview, and session using the same token shares its budget. The pipeline query costs about 5 points, so a devboard spends about 300 an hour on it plus 60 or more on the heatmap (1 point a page); at the old 20 s cadence two devboards and their sessions ran the budget out. The pipeline query also asks for its `rateLimit` (`cost`, `limit`, `remaining`, `resetAt`): the server logs it on every poll, and the page header shows it after the last poll's time as a small bar that fills as the budget is used (amber past four fifths), with the reset time. A failed poll keeps the last reading.

## Plans

A plan is one markdown file in a per-user folder outside the checkout ([`src/plans.ts`](../src/plans.ts)): `~/.devboard/plans/<owner>/<repo>/`, under `DEVBOARD_HOME` when that is set. `<owner>/<repo>` comes from the checkout's `origin` remote (the https and ssh GitHub forms), so every clone and worktree of a repo shares one folder and finding it needs no network; with no GitHub `origin` the key is `local/<checkout directory name>`.

A ticket's plan is `issue-<id>.md`; a ticketless plan is `YYYY-MM-DD-<slug>.md` in the same folder, and the board reads only `issue-*.md`. A re-plan rewrites the same file. The file holds a title and summary, `## Context` (the issue link first), `## Scope`, `## Decisions`, `## Steps` (the checklist, each entry linking `#step-<n>`), then one `## Step <n>: <title>` section per step with `### Goal`, `### Tasks`, `### Verification`, and `### Notes`. A step is ticked `- [✅]` (`[x]` also counts); devboard reads the checklist under `## Steps` only, and the plan's offering approaches from the [approach marker](#traces) anywhere in it.

The [`plan dir` and `plan path` helpers](#doctor) print the folder and an issue's file; they work in a repo with no `devboard.json` too. Sessions that `rc` or the board starts run in auto mode, which lets them edit plans outside the checkout without a prompt. They are not started with `--add-dir <plan folder>`: Claude Code asks to trust a folder added that way on every start, and a board-launched session cannot answer.

## Traces

devboard reads the workflow's state from what the skills leave on GitHub and on the laptop (the [plan file](#plans) and the work worktree). Each trace has one formatter and one parser in [`src/traces.ts`](../src/traces.ts), tested against each other, and a `devboard` helper that writes it, and the `devboard` plugin's skills write every trace through the helpers, never by hand.

An issue is named by its **issue id**, a string ([`src/issueId.ts`](../src/issueId.ts)): a GitHub issue's number (`38`, no leading zeros) or a tracker key (`ENG-45`, letters, digits, and `_` then `-` and digits). The shape keeps it safe in session names, paths, and URLs and lets it be read back out of a work branch; the page shows `#38` for a number and the bare key otherwise. The CLI, the API, the plan page, lock files, and the launch script accept either. The traces below write `<id>`:

| Trace | Format | Helper |
| --- | --- | --- |
| work branch | `<branchPrefix><id>-<slug>` (`claude/` by default), the slug lower-cased words joined by `-`, at most 40 characters | `devboard branch work <id> <title…>`; `devboard branch prefix` prints the prefix, `claude/` in a repo with no config |
| approach marker in a plan's Decisions | `Choose an approach when work starts` | `devboard approach-marker` |
| work worktree | `.devboard/worktrees/work-<id>` in the checkout; `.claude/worktrees/work-<id>`, where Claude Code's `EnterWorktree` made it before 0.33, is still read | `devboard worktree add work-<id>` ([Worktrees](#worktrees)) |
| tracker actions (written, not read by the board) | whatever the repo's [`tracker`](#tracker) maps to the moment: project fields, comments, assignees | `devboard track <moment> <id>` |

The helpers run `gh` in the repo root with whatever token it has, and read the project from `devboard.json`.

### Worktrees

The skills' sessions each work in a worktree under `.devboard/worktrees/` in the main checkout, named `work-<id>`, `plan-<id>`, `serve-<id>`, or `no-plan-<slug>`, so they never switch or dirty the dev's own checkout. The folder is git-ignored ([doctor](#doctor) checks). They stay inside the checkout so they are within the folder the session started in, where harnesses scope a session's edits and sandbox. Any harness can make one, since entering and leaving it is the session's own job ([`src/worktrees.ts`](../src/worktrees.ts)):

- `devboard worktree add <name> [<ref>]` fetches `origin`, adds the worktree detached at `<ref>` (default: origin's default branch), and prints its absolute path. When it already exists, it is reused as it is and its path printed. Detached, so the session's `git switch -c` names the branch and no stray branch is left behind.
- `devboard worktree remove <name>` removes it, even with changes in it or locked, then runs `git worktree prune`; it is a no-op when the worktree is gone. Both work from the checkout or from inside any of its worktrees.

Any other name is refused, so nothing is written outside the folder. Sessions started before 0.33 made theirs under `.claude/worktrees/` with Claude Code's `EnterWorktree`; devboard still reads a work worktree there, and Stop serving still removes a serve worktree there.

## Sessions

The server keeps a registry of the sessions it launched, keyed by tmux session name, fed by the hooks above (requests without `X-Devboard-Verb` or `X-Devboard-Issue` — your own sessions — are ignored) and reconciled with `tmux list-sessions` every 3 s. The registry is saved to `~/.devboard/sessions/<owner>/<repo>/devboard-sessions.json` (under `DEVBOARD_HOME` when set), keyed by the origin like [plans](#plans), so a restart keeps each session's last hook state (a finished plan stays `idle`); saved sessions whose tmux session is gone are marked `ended`, and an `<prefix>-*` tmux session the file does not know (launched by hand) is adopted as `running`. A hook that fires while the server is down is still missed until the session's next event.

Each session records its [runner](#runners) type (`runner`, from the launch, then from each hook's `X-Devboard-Runner`); the hook events above become states through it, and its Join link (`joinUrl`) comes from it too, or stays null for a runner with no Join link. Registry files saved by older versions load as Claude Code sessions, with their `remoteUrl` as `joinUrl`. Each Claude Code session's app URL comes from its transcript (the hook payload's `transcript_path`): Remote Control writes a `bridge_status` line with the `https://claude.ai/code/session_…` URL once it connects, which can be after the session's first entries, and on each hook the server reads up to the first 1 MB until it finds it. That line is not a documented interface, so if a Claude Code update changes it, the Join button just stops appearing. An adopted session gets its URL on its next hook. The links open the native app: on a computer as `claude://claude.ai/code/session_…`, which the Claude desktop app handles (without it installed, the link does nothing); on a phone as the https URL, which the Claude app claims as a universal link.

| State | Meaning |
| --- | --- |
| `starting` | launched, waiting for its `SessionStart` |
| `running` | working; any hook event other than the ones below returns a session here |
| `waiting` (`permission`) | a permission prompt is showing: answer it in the Claude app or `tmux attach` |
| `waiting` (`question`) | an `AskUserQuestion` is pending: answer it the same way |
| `idle` | the turn finished (`Stop`). The page shows **finished: close it** with a `Close` button once the skill's work shows on GitHub (plan → plan ready or later, i.e. the plan file was written after the session started; work → work review or later, refine → the issue closed (split or not planned) or changed on GitHub after the session started (body rewritten or questions commented)); otherwise **idle: waiting for input**, a session waiting for you to type. A finished session is left running so you can still read or follow up in it, and closed with one click |
| `ended` | the session exited or its tmux session is gone; listed for 10 minutes |

## Stations

The same 3 s tick reads each configured station's lock files from its `lockDir` (the repo's own scripts write them; the plugin's dev-stack template writes `servers.lock`: [dev-stack.md](../../plugin/templates/docs/guides/dev-stack.md)) into `stations`, `null` for a station that is not configured: `testdb.holder` and `testdb.waiters` (oldest first; dead pids dropped) and `servers.holder`, each `{ pid, issue, branch, since }`. When a lock file has no `issue` (a run without `DEVBOARD_ISSUE`, or a ticket branch whose own `dev-stack.sh` predates the field), it is taken from a `<branchPrefix><id>-*` branch name; an `issue` that is not a valid issue id counts as none; otherwise it is a run from someone's own terminal.

## Other boards

Servers stay one per repo, and share only a registry of which are running ([`src/boards.ts`](../src/boards.ts)). Every repo's board uses your one [`port`](#settings), so normally one runs at a time; another runs beside it only on a port given with `DEVBOARD_PORT`. Each server that is not a preview writes `~/.devboard/boards/<port>.json` (`{ name, port, pid, boot, root }`, `root` being the checkout it serves, under `DEVBOARD_HOME` when set) when it starts and removes it when it exits, so each user on a shared machine sees only their own boards. The same 3 s tick reads that directory into the snapshot's `boards`, leaving out its own port and dropping (and deleting) an entry whose pid is gone or whose `boot`, the machine's boot time, is not the current one, so a board that was killed drops out too, and one from before a reboot is never listed even when its pid now belongs to another process. The snapshot's `repo` is the board's own name. `start`, `rc`, and `stop` read the entry for the port to tell this checkout's board from another's; an entry from before 0.38 has no `root`, so it counts as another's.

A board running a devboard older than 0.12.0 never registers, so it is not listed until it is restarted on a newer one.

## Launching, claims, and release

`POST /api/launch { verb, issue }` (`issue` an issue id; a positive integer is still accepted) runs `devboard-launch.sh` after these checks, each a 409 with the reason:

- the tmux session `<prefix>-<verb>-<issue>` already exists (or a launch of it is still starting);
- `refine`: the issue's stage is not `todo`;
- `plan`/`work`/`refine`: the issue is assigned to someone other than `GITHUB_USERNAME`. Your own claim does not block, so resume and re-plan work. An unassigned open issue is not in the lanes, so it can't be launched from the board: take it with **Assign to me** in Backlog first;
- `plan` while a `work` session is live on the issue, or `work` while a `plan` session on it is not idle: both edit the plan file, and an idle plan session has written its plan (the card hides the button too);
- `work` when this laptop has no plan file for the issue and it has no open work PR ("plan it here first"). With an open work PR, **Resume** and **Re-work** launch without the plan and go by the PR's review feedback;
- `serve` while the dev servers serve a different issue: 409 with `confirm: true`; repeat with `confirm: true` to replace it (serving is last-one-wins).

**The assignee is the cross-dev claim.** Before a `refine`, `plan`, or `work` launch the server assigns the issue to `GITHUB_USERNAME` (your GitHub username, from `devboard start`). The profile's token makes the assignment, so devboard never needs a personal token; a personal `gh auth login` on the laptop is not required. It never touches the project; the skills' [tracker](#tracker) moments do. `serve` claims nothing.

`POST /api/assign { issue }` assigns an issue in Backlog to `GITHUB_USERNAME` with the profile's token, then re-polls GitHub so it moves to To Do at once. It refuses with a 409 when `GITHUB_USERNAME` is unset, or when the issue is not in the board's current Backlog (assigned since, or closed), so a stale page can't take a claim.

`POST /api/stop { verb, issue }` kills a `plan`, `work`, or `refine` session's tmux session.

## Serving

A serve is one thing with one stop. **Serve** launches `<prefix>-serve-<id>`, which runs the [`serve`](../../plugin/skills/serve/SKILL.md) skill: it checks the branch out in a `serve-<id>` worktree and starts the dev servers. The session then shows as **serving #n** and stays up for follow-ups (restart the backend, look at a log) while you test. The served app has a tailnet URL only with Tailscale running; on localhost it works without it.

**Stop serving** (on the served card, in the Dev servers station, and on the serve session; `POST /api/serve-stop`, or `/api/stop` with `verb: "serve"`) is done by devboard directly, without a Claude session: it kills every `<prefix>-serve-*` session, runs the station's `down` command (for example `bin/dev/dev-stack.sh down`), and removes the served checkout recorded in `servers.lock`'s `root` with `git worktree remove --force --force`, but only when it is under `serveWorktreePrefix` or the old default `.claude/worktrees/serve-`. Without the servers station, `serve` launches and Stop serving are refused (409). Serving a different issue (after the confirm) stops the current serve the same way first. `/devboard:serve stop` in a terminal session still works as before.

The server only answers loopback and Tailscale addresses (`100.64.0.0/10`, `fd7a:115c:a1e0::/48`), since by default it listens on `0.0.0.0`; with `host` set to `127.0.0.1` behind a forwarder, every request is loopback, so the forwarder decides ([Settings](#settings)). POSTs must be `Content-Type: application/json` so another site's page cannot trigger a launch. With `curl`, pass `-H 'Content-Type: application/json'`.
