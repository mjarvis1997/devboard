---
type: Reference
title: CLI, start/rc/stop, doctor
description: Read when looking up a devboard subcommand, starting the board server or adding a repo to it, or stopping it (devboard start, stop) or your own session (devboard rc, _rc), running devboard doctor or acting on one of its lines, or using the issue and PR commands the skills call, or the helpers that print config, links, plan paths, branches, and worktrees.
resource: ../src/cli.ts
tags: [devboard, cli, start, rc, doctor]
---

# CLI, start/rc/stop, doctor

`devboard` is one CLI ([`src/cli.ts`](../src/cli.ts)):

| Command | What it does | Covered in |
| --- | --- | --- |
| `devboard --version` | prints the installed version | [install.md](install.md#install) |
| `devboard install-local [<ref>]` | builds and installs a ref from a clone | [install.md](install.md#installing-from-the-repo) |
| `devboard start [--foreground]` | runs the board | [start](#start) |
| `devboard rc …` | starts your own session, and the board | [rc](#rc) |
| `devboard stop` | stops the board | [stop](#stop) |
| `devboard shell` | prints the shell helpers | [shell](#shell) |
| `devboard plugin-dir` | prints the bundled plugin's folder | [plugin-dir](#plugin-dir) |
| `devboard doctor` | checks the machine and repo setup | [doctor](#doctor) |
| `devboard init` | writes a `devboard.json` | [configuration.md](configuration.md#where-it-lives) |
| `devboard config [<key>]`, `config set` | prints or sets config values | [config](#config) |
| `devboard serving` | prints what the servers station serves | [serving](#serving) |
| `devboard link [--plan] <issue>` | prints the board's URLs for an issue | [link](#link) |
| `devboard plan dir`, `plan path <issue>` | prints the plan folder and a plan file | [plan](#plan) |
| `devboard worktree add\|remove <name>` | makes and removes a session's worktree | [Worktrees](trackers.md#worktrees) |
| `devboard track <moment> <issue>` | runs the tracker actions for a moment, then tells a running board ([server.md](server.md#moments)); `refined` also records the issue as refined on this machine | [trackers.md](trackers.md#tracker) |
| `devboard status <n> [<status>]` | prints or sets an issue's Status by hand | [trackers.md](trackers.md#project-board) |
| `devboard branch work\|prefix`, `devboard approach-marker` | print the work branch and the approach marker | [Traces](trackers.md#traces) |
| `devboard issue …`, `devboard pr …`, `devboard me`, `devboard auth` | reach the tracker and code host | [Issue and PR commands](#issue-and-pr-commands) |
| `devboard preview` (`bun run preview` in a clone) | serves a branch's board | [Previewing a branch](install.md#previewing-a-branch) |

## Output

Commands people run by hand (`start`, `stop`, `rc`, `preview`, `doctor`, `init`, `config` with no key, `install-local`, `help`) print colored output ([`src/style.ts`](../src/style.ts)).

- Color only when the stream is a terminal and `NO_COLOR` is unset or empty, decided separately for stdout and stderr; pipes, logs, and agents get plain text, with the same words, so a script reads either.
- `devboard help` lists every command in three groups: *Everyday*, *Setup*, *Called by the skills*. A bad argument prints the list, plain, on stderr and exits 2.
- Skill-facing output never colors: `serving`, `link`, `issue …`, `pr …`, `track`, `status`, `branch`, `plan`, `worktree`, `config <key>`, `auth`, `me`, and the `id=`/`url=` lines.

## start

Tailscale is optional: with it, devboard also prints and links a tailnet URL for other devices; without it everything works on localhost. To reach the machine another way, such as HTTPS through a proxy, set [`remoteUrl`](configuration.md#remoteurl).

From the root of a repo with a [`devboard.json`](configuration.md), committed or per-user:

```bash
# adds this repo to your board, starting the board server in tmux if it isn't running, and prints the repo's local and remote URLs
devboard start
```

First, in the terminal so errors show where you typed ([`src/cli.ts`](../src/cli.ts)):

- **Username**: `GITHUB_USERNAME` (the claim), else a personal `gh` keyring login.
- **Profile**: one of your [profiles](configuration.md#profiles), `DEVBOARD_PROFILE` else the default; refuses with none. `secrets: "op"`: the server runs under one `op run --env-file=<envFile>`, so its `gh` and every session it launches act as the profile's account without another Touch ID prompt. `secrets: "none"`: Bun loads the `envFile` (if set) as plain values.
- **Page build**: from a source checkout whose `web/dist` is missing or older than its sources.
- **Port**: your [`port`](configuration.md#port) setting (default 20000; `DEVBOARD_PORT` for a separate server on another port). One board server on it serves every repo you start ([Several repos](server.md#several-repos)), each under `/<owner>/<repo>/`.
- **Output**: a bold headline (`devboard for <root> · as <login> · profile "<name>"`), the repo's URLs in a column, `local` (`http://localhost:20000/<owner>/<repo>/`) and `remote` for other devices: `remoteUrl` with the port when set, else the tailnet URL (`http://<machine>.<tailnet>.ts.net:20000/<owner>/<repo>/`) when Tailscale is installed (`tailscale` on `PATH` or the macOS app); plain http is fine for a dashboard. A dim hint names `devboard stop` and the `tmux attach` command. `rc` and `preview` print the same shape ([Output](#output)).
- **Awake**: under `caffeinate -is` where it exists (macOS), keeping the machine awake for sessions.

Then, by what answers on the port (its `/_devboard/info`):

- **Nothing**: starts the server in the background, in the detached tmux session `devboard` (`devboard-<port>` on a port other than your setting's), the one [`rc`](#rc) uses, with this checkout to join. It waits up to 2 minutes for the server to answer (long enough for op's Touch ID), prints the URLs, and returns; if the server refuses this repo it says why at once, and keeps serving the repos it remembered. It keeps running after the terminal or SSH connection closes, until [`devboard stop`](#stop); `tmux attach -t devboard` shows its log.
- **The board server, as the same profile**: adds this repo to it and prints "joined the board on port N", or says it was already on it; no profile env or page build is needed.
- **The board server, as another profile**: refuses, saying to start with `DEVBOARD_PROFILE=<its profile>` (or `devboard rc --profile <its profile>`), or to run a separate board with `DEVBOARD_PORT`. One server runs as one profile.
- **Something else**, such as a devboard older than 0.51: refuses, saying to run `devboard stop` once.
- The server refuses a repo whose config fails to load, whose `<owner>/<repo>` is already up from another checkout (remove it in the switcher first; one that is `gone` or `failed` is replaced), or whose `sessionPrefix` another joined repo uses (set a different one: two repos sharing it would adopt each other's tmux sessions); `start` exits 1 with that message.
- Exits 1 early if the session ends before serving ("the board exited before serving; run devboard start --foreground to see why") or `tmux` isn't installed.
- `--foreground` runs the server in the terminal instead, stopped with Ctrl-C, to watch the log or use your own supervisor; it exits 1 when any server is already on the port.

Once serving, a newly started server opens this repo's page in the default browser ([`src/open.ts`](../src/open.ts)), unless a devboard page on the machine reconnects within a few seconds (so a restart adds no tab) or the launch came over SSH. SSH is read from the launching shell's environment: inside tmux, whoever started that tmux session counts, not who is attached.

## rc

`devboard rc [--no-devb] [--profile <name>] [claude args…]` (`_rc`) starts your own session ([`src/rc.ts`](../src/rc.ts)), replacing each repo's own `claude-remote.sh`.

1. **Profile**: the session and its board run as one of your [profiles](configuration.md#profiles): `--profile`, else `DEVBOARD_PROFILE`, else the default. The repo doesn't say which account; with no profile `rc` refuses and says how to create one.
2. **Access**: [checks the token reaches the repo](configuration.md#repo-access).
3. **Board**: adds this repo to your board [like `start`](#start), unless `--no-devb`.
   - A server already on the port as the same profile takes the repo; it isn't opened in the browser.
   - A server as another profile, or anything else, on the port: stops with `start`'s message.
   - With nothing on the port, `devboard start --foreground` runs in the detached tmux session `devboard`, outside every `<prefix>-*` so no board adopts it, until [`devboard stop`](#stop). `rc` waits up to 2 minutes and prints the repo's URLs; a board that can't start, or can't take the repo, is a warning, and the session starts anyway. The browser opens as with `start`.
4. **Session**: the profile's default [runner](sessions.md#runners), at the repo root:
   - Claude Code: `claude --permission-mode auto --remote-control --plugin-dir <the bundled plugin>` plus the repo's `runnerArgs.claude`, the runner's `args`, and your args. Later args win, so a one-off `--model` or `--effort` beats both pins.
   - Antigravity: the [`agy` command](sessions.md#antigravity) without its log file.
   - `secrets: "op"`: under `op run --env-file=<envFile> --no-masking`; `"none"`: `envFile` loaded as plain values; under `caffeinate -is` where it exists.
   - Exports `DEVBOARD_PORT`, so the session's hooks reach this board, and `DEVBOARD_PROFILE`, so a devboard started from the session uses the same profile.
   - Always the default runner; `stages` are for the board's launches.

Outside a set-up repo (`_rc` works from any workspace):

- A checkout with no `devboard.json`, or no checkout: the same session (where you are, outside a checkout), with no board, no `DEVBOARD_PORT`, nothing written to the repo.
- No profiles file either: says what's missing and how to set it up. At a terminal it offers to start `claude --plugin-dir <the bundled plugin> /devboard:setup` at the repo root as you, not a profile, since setup changes repo and board settings a profile's token often can't; otherwise it prints the command.
- An invalid `devboard.json` is still an error, not a reason to fall back.

## stop

`devboard stop`, from anywhere, kills the board server's tmux session `devboard` (`devboard-<port>` on a port other than your setting's) that `rc` or `start` started, taking every repo on it down, and says so ([`src/rc.ts`](../src/rc.ts)). The next `start` brings back every repo it remembers.

- No board running: says so.
- Only the server: ticket sessions (`<prefix>-<verb>-<issue>`) and dev servers of every repo keep running.
- A `start --foreground` server is stopped with Ctrl-C; `stop` leaves it, reports it, and exits 1.
- Exits 1 with a warning when the port still answers 5 seconds after the kill.
- A devboard older than 0.51 on the port: in that checkout, `stop` kills its old session `devboard-<prefix>`, so run it there once after upgrading. To take one repo off the board without stopping the others, use **Remove** in the [switcher](board.md).

## shell

`devboard shell` prints shell functions for `~/.zshrc` (bash works too) that work in every repo, so no repo needs its own aliases ([`src/shell.ts`](../src/shell.ts)):

- `_rc`: `devboard rc`, as one of your [profiles](configuration.md#profiles);
- `_devboard`: `devboard start` from the repo root, starting the board in the background;
- `_check <branch>`: fetch and check out a remote branch, fast-forwarding;
- `_reset`: hard-reset the current branch to its upstream.

## plugin-dir

`devboard plugin-dir` prints the folder of the plugin the package carries ([`src/plugin.ts`](../src/plugin.ts)): `plugin/` beside `devboard/` in a source checkout, else inside the installed package; exits 1 when there is none. `rc` and the launcher pass it to `claude --plugin-dir`, so sessions load the plugin without an install; for plain `claude` sessions export it as `CLAUDE_CODE_PLUGIN_DIRS` ([install.md](../../plugin/docs/install.md#the-plugin)).

## config

- `devboard config <key>` prints one value of the repo's config as JSON (dotted keys, such as `runnerArgs.claude` or `stations.servers.up`), for scripts and skills.
  - `--raw` prints a string without quotes, ready to run. A worktree-isolated session refuses `sh -c "$(…)"`, so skills read the value first and run it as a plain command.
  - A missing or `null` key (a station that is off) exits 1 with no output; an absent `workflow` prints every key at its default.
- With no key: `Config from <path>` (`Config: GitHub defaults, no devboard.json` without one), then the whole resolved config as indented JSON, defaults filled in.
- `devboard config set <key> <value>` changes one dotted key in the file the config comes from. The value is parsed as JSON when it parses (numbers, arrays, objects, `null`), else taken as a string. The whole file is validated first, so an unknown key or bad value exits 1 and leaves the file unchanged.
- `/devboard:setup` sets a repo up with `init` and `config set` alone.

## serving

`devboard serving` prints what the servers station serves, from its `servers.lock`, as one line:

```text
worktree=<path> branch=<ref> issue=<id> app=http://localhost:<appPort> remote=<remote>:<appPort>
```

No `remote=` without [`remoteUrl`](configuration.md#remoteurl) or Tailscale. Prints nothing when nothing is served; exits 1 when the station isn't configured. The `serve` skill uses it to find the served worktree and its URLs.

## link

`devboard link <issue>` prints this repo's dashboard URLs for one issue:

```text
local=http://localhost:<port>/<owner>/<repo>/#<issue> remote=<remote>:<port>/<owner>/<repo>/#<issue>
```

- No `remote=` without [`remoteUrl`](configuration.md#remoteurl) or Tailscale; the port as `start` picks it; `<owner>/<repo>` is the session's `DEVBOARD_REPO`, else this checkout's key.
- The page highlights the card the hash names and scrolls to it. Skills end with it to hand the next stage to a devboard button ([Handing off](../../plugin/docs/conventions.md#handing-off)).
- `--plan` prints the issue's [plan page](board.md) instead (`/<owner>/<repo>/plan/<issue>` for `/<owner>/<repo>/#<issue>`), which `/p` gives when it finishes.

## plan

`devboard plan dir` creates this repo's per-user [plan folder](trackers.md#plans) and prints it; `devboard plan path <issue>` prints the issue's plan file in it. Skills take plan paths from these, never building them by hand. Both work with no `devboard.json`.

## Issue and PR commands

The workflow skills reach issues and PRs only through these, so they read the same whatever the tracker or code host ([`src/cli.ts`](../src/cli.ts)). Commands that write text take `--body-file <path>`, or `-` for stdin, so markdown survives quoting.

| Command | Prints |
| --- | --- |
| `devboard issue view <issue>` | JSON: `id`, `title`, `body`, `url`, `state` (`open`/`closed`), `labels` and `assignees` (string arrays of names and logins), `comments` (`{author, body, createdAt}`), then `refined`, whether this machine recorded a refine that left it ready to plan ([traces](trackers.md#traces)) |
| `devboard issue create --title <t> [--label <l>] --body-file <f>` | `id=<id> url=<url>` |
| `devboard issue edit <issue> --body-file <f>` | a confirmation line; replaces the body |
| `devboard issue comment <issue> --body-file <f>` | a confirmation line |
| `devboard issue assign <issue> <login\|me>` | a confirmation line |
| `devboard issue close <issue> --reason completed\|not-planned` | a confirmation line |
| `devboard issue labels` | the tracker's labels, one per line |
| `devboard issue states` | JSON: the board's single-select fields and their options, `{ "<field>": ["<option>", …] }` (GitHub: the project's fields, `Status` among them), for [setup's tracker mapping](trackers.md#tracker) |
| `devboard pr find <issue> [--open]` | JSON for the issue's newest work PR, found by branch (`<branchPrefix><issue>-`, as the board finds them): `number`, `url`, `state` (`open`/`closed`/`merged`), `draft`, `branch`; nothing when there is none |
| `devboard pr create --head <b> --title <t> --body-file <f> [--draft] [--base <b>]` | `id=<pr> url=<url>`; `--base` defaults to `main` |
| `devboard pr ready <pr> [--undo]` | a confirmation line; `--undo` turns it back to draft |
| `devboard pr edit <pr> --body-file <f>` | a confirmation line; replaces the body |
| `devboard pr comment <pr> --body-file <f>` | a confirmation line |
| `devboard pr feedback <pr>` | JSON: `comments` (`{author, body, createdAt}`), `reviews` (`{author, state, body, submittedAt}`), and `inline` (`{id, author, path, line, body, createdAt, inReplyTo?}`) |
| `devboard pr reply <pr> <comment-id> --body-file <f>` | a confirmation line; replies to an inline comment |
| `devboard pr review <pr> --body-file <f> [--comments-file <f>]` | `<pr> reviewed (<k> inline comments)`; posts a comment review, never an approval or a change request, with the body as its summary and the comments file's JSON array of `{path, line, body, side?, startLine?}` as inline comments, each on a line in the PR's diff. A bad comments file exits 1 naming the comment; GitHub refusing a comment outside the diff exits 1 saying so |
| `devboard me` | the dev's login on the tracker: `$GITHUB_USERNAME`, else the machine's own `gh` login |
| `devboard auth` | `issues=<kind> as <login> code=<kind> as <login>`, the accounts the tracker and code host act as; exits 1 with the fix when either isn't authenticated |

- `<pr>` is whatever `pr find` or `pr create` printed, passed back as is.
- Exit codes: 0 done, 1 failed, 2 bad usage, and **3** when the configured tracker or code host can't do that action (`the <kind> tracker can't close` or `the <kind> code host can't ready` on stderr). On 3 a skill says so in one line, gives the user the text to apply by hand, and carries on.
- Every tracker must support the reads; `create`, `edit`, `comment`, `assign`, `close`, and `labels` are optional actions declared per kind in [`src/kinds.ts`](../src/kinds.ts), and `states` an optional read that exits 3 the same way (`the <kind> tracker can't list its states`). Only `move`, `comment`, and `assign` can be [tracker](trackers.md#tracker) moment actions.
- Every code host finds work PRs and reads feedback; `create`, `ready`, `edit`, `comment`, `reply`, and `review` are optional.

## doctor

`devboard doctor` checks, read-only, that this machine and repo are set up for the workflow ([`src/doctor.ts`](../src/doctor.ts)); `/devboard:setup` runs it at the end.

- A **Required** section, then **Optional**. A line is ✓, ✗ with the fix, – when a check is skipped, or `·` with a `to add:` line saying how to get an optional thing.
- Ends with a blank line and a count, such as `2 problems, 28 ok, 3 skipped, 4 to add` (skipped and to-add only when any).
- On a terminal ✓ is green, ✗ red, – and `·` dim, and `fix:` lines bold yellow; plain when piped or with `NO_COLOR` ([Output](#output)).
- Exits 1 only when a Required check fails or a configured server script is missing; Optional lines never fail.

### Required

- **Tools and machine**: tools on `PATH` (`op` only when the profile has `secrets: "op"`); each runner type the profile uses passes its [runner](sessions.md#runners)'s checks (Claude Code: `claude` on `PATH` and logged in; Antigravity: `agy` on `PATH` and signed in, shown by `agy usage --json` exiting 0); `GITHUB_USERNAME`; the board port and its source (`DEVBOARD_PORT` or the settings file), the preview port after it, the `host`, and what is on the port (free, or the board server with its profile and how many repos it serves), plus a `·` line when something other than a devboard server holds it; no profiles or plans left in the pre-0.16 folders (the fix is the command that moves them into [`~/.devboard`](configuration.md#devboard)).
- **Profile**: your [profile](configuration.md#profiles) (`DEVBOARD_PROFILE`, else the default) and its env file: `GH_TOKEN`, no `op://` reference left as a template placeholder, and git's credential helpers reset to only `gh`. Skipped for a profile with no env file.
- **Plugin and repo**: the plugin bundled with this devboard, not declared by the repo's `.claude/settings.json`, with no installed copy left in your `~/.claude/settings.json` (the fix names the command that removes it); no duplicate hooks; `.devboard/worktrees/` ignored (the fix names `.gitignore` for a committed config, `.git/info/exclude` for a per-user one); the `workflow.worktreeSetup` script present when that setting starts with a path.
- **Config**: the file devboard read, committed or per-user, with the keys this version knows that it doesn't state (`✓ config — <path> — not stated: tracker, workflow`). Defaults apply, so it never fails; it is how a file from an older `devboard init` catches up. Keys under an off station, and tracker moments, aren't listed. With no config it fails (`✗ config — none; running on GitHub defaults (no project board)`, fix `devboard init`), the worktrees ignore fix names `.git/info/exclude`, and the board check is skipped ([Running without a config](configuration.md#running-without-a-config)).
- **Account and board**, as the profile's account, from the [code host](trackers.md): a token GitHub accepts, a `GIT_COMMITTER_EMAIL` in the env file that is the account's noreply address, and Write on the repo; then from the tracker, the board (found by title, writable) and each `tracker` `move` target present: a missing field or option fails with the moment that names it.

### Optional

- `dev servers`: each servers-station script present (a configured one missing fails), or `·` with how to add the station;
- `serve worktree prefix`: `·` when the config still states the old default `.claude/worktrees/serve-`, with the `devboard config set` command moving it to `.devboard/worktrees/serve-`;
- `test DB`: the test-DB station's `lockDir`, or `·` with the `devboard config set stations.testDb` command;
- `OKF docs bundle`: an [OKF](../../plugin/docs/okf.md) bundle at `docs/index.md`, for either config location;
- `main ruleset`: `main` requires an approving review, or `·` naming the template a repo admin applies ([Repo settings](../../plugin/docs/setup.md#repo-settings));
- `bot-branches ruleset`: a branch outside the `branchPrefix` (doctor asks GitHub which rules apply to `devboard-doctor-probe`, needing only Write) has a `creation` or `update` rule, or `·` naming the template. It doesn't check that the ruleset lets the prefix through;
- `delete branch on merge`: the repo setting is on, or `·` with the `gh api --method PATCH` command a repo admin runs (also when it can't be read).

### Notes

- A script path is relative to the repo root or absolute, so scripts can live outside the checkout ([Setting up a repo](../../plugin/docs/setup.md)).
- The code host and tracker supply their own lines. GitHub's need `gh` authenticated as the profile's account, so outside `_rc` they are skipped as one Required line with the command to run them (`op run --env-file=<the profile's env file> -- devboard doctor`), and the Optional GitHub lines are left out.
- doctor checks the account against the repo, never against a name the repo expects.
