---
type: Reference
title: CLI
description: Read when looking up a devboard subcommand, the issue and PR commands the skills use, or the helpers that print config, links, plan paths, branches, and worktrees.
resource: ../src/cli.ts
tags: [devboard, cli]
---

# CLI

`devboard` is one CLI ([`src/cli.ts`](../src/cli.ts)); this page lists every subcommand and documents those no other page covers.

| Command | What it does | Covered in |
| --- | --- | --- |
| `devboard --version` | prints the installed version | [install.md](install.md) |
| `devboard install-local [<ref>]` | builds and installs a ref from a clone | [install.md](install.md#installing-from-the-repo) |
| `devboard start [--foreground]` | runs the board | [starting.md](starting.md#start) |
| `devboard rc …` | starts your own session, and the board | [starting.md](starting.md#rc) |
| `devboard stop` | stops the board | [starting.md](starting.md#stop) |
| `devboard shell` | prints the shell helpers | [shell](#shell) |
| `devboard plugin-dir` | prints the bundled plugin's folder | [plugin-dir](#plugin-dir) |
| `devboard doctor` | checks the machine and repo setup | [doctor.md](doctor.md) |
| `devboard init` | writes a `devboard.json` | [configuration.md](configuration.md) |
| `devboard config [<key>]`, `config set` | prints or sets config values | [config](#config) |
| `devboard serving` | prints what the servers station serves | [serving](#serving) |
| `devboard link [--plan] <issue>` | prints the board's URLs for an issue | [link](#link) |
| `devboard plan dir`, `plan path <issue>` | prints the plan folder and a plan file | [plan](#plan) |
| `devboard worktree add\|remove <name>` | makes and removes a session's worktree | [worktrees.md](worktrees.md) |
| `devboard track <moment> <issue>` | runs the tracker actions for a moment, then tells a running board ([server.md](server.md#moments)); `refined` also records the issue as refined on this machine | [trackers.md](trackers.md#tracker) |
| `devboard status <n> [<status>]` | prints or sets an issue's Status by hand | [trackers.md](trackers.md#project-board) |
| `devboard branch work\|prefix`, `devboard approach-marker` | print the work branch and the approach marker | [traces.md](traces.md) |
| `devboard issue …`, `devboard pr …`, `devboard me`, `devboard auth` | reach the tracker and code host | [Issue and PR commands](#issue-and-pr-commands) |
| `devboard preview` (`bun run preview` in a clone) | serves a branch's board | [Previewing a branch](install.md#previewing-a-branch) |

## Output

The commands people run by hand (`start`, `stop`, `rc`, `preview`, `doctor`, `init`, `config` with no key, `install-local`, `help`) print colored output ([`src/style.ts`](../src/style.ts)).

- Color is on only when the stream is a terminal and `NO_COLOR` is unset or empty, decided separately for stdout and stderr; piped output, logs and agents see plain text.
- `devboard help` lists every command in three headed groups: *Everyday*, *Setup*, and *Called by the skills*. A bad argument prints the same list, plain, on stderr and exits 2.
- The text is the same with color on or off, so a script can read it either way.
- Skill-facing output never colors: `serving`, `link`, `issue …`, `pr …`, `track`, `status`, `branch`, `plan`, `worktree`, `config <key>`, `auth`, `me`, and the `id=`/`url=` lines.

## shell

`devboard shell` prints shell functions for `~/.zshrc` (bash works too) that work in every repo, so no repo needs its own aliases ([`src/shell.ts`](../src/shell.ts)):

- `_rc`: `devboard rc`, as one of your [profiles](configuration.md#profiles);
- `_devboard`: `devboard start` from the repo root, which starts the board in the background;
- `_check <branch>`: fetch and check out a remote branch, fast-forwarding;
- `_reset`: hard-reset the current branch to its upstream.

## plugin-dir

`devboard plugin-dir` prints the folder of the plugin that comes with the package ([`src/plugin.ts`](../src/plugin.ts)).

- `plugin/` beside `devboard/` in a source checkout, else `plugin/` inside the installed package.
- `rc` and the launcher pass it to `claude --plugin-dir`, so their sessions load the plugin without an install.
- For plain `claude` sessions, export it as `CLAUDE_CODE_PLUGIN_DIRS` ([install.md](../../plugin/docs/install.md#the-plugin)).
- Exits 1 when the package has no plugin folder.

## config

- `devboard config <key>` prints one value of the repo's config as JSON (dotted keys, e.g. `runnerArgs.claude` or `stations.servers.up`), for scripts and skills that share it.
  - `--raw` prints a string value without quotes, ready to run as printed. A worktree-isolated session refuses `sh -c "$(…)"`, so the skills read the value first and run it as a plain command.
  - A missing key, or one that is `null` (a station that is off), exits 1 with no output; an absent `workflow` prints with every key at its default.
- `devboard config` with no key prints `Config from <path>` on its first line (`Config: GitHub defaults, no devboard.json` without one), then the whole resolved config as indented JSON, defaults filled in.
- `devboard config set <key> <value>` changes one dotted key in the file the config comes from. The value is parsed as JSON when it parses (numbers, arrays, objects, `null`) and is a string otherwise. The whole file is validated before it is written, so an unknown key or a bad value exits 1 and leaves the file as it was.
- `/devboard:setup` sets a repo up with `init` and `config set` alone.

## serving

`devboard serving` prints what the servers station is serving, from its `servers.lock`, as one line:

```text
worktree=<path> branch=<ref> issue=<id> app=http://localhost:<appPort> remote=<remote>:<appPort>
```

- No `remote=` without [`remoteUrl`](configuration.md#remoteurl) or Tailscale.
- Prints nothing when nothing is served; exits 1 when the station isn't configured.
- The `serve` skill uses it to find the served worktree and its URLs.

## link

`devboard link <issue>` prints this repo's dashboard URLs for one issue, as one line:

```text
local=http://localhost:<port>/#<issue> remote=<remote>:<port>/#<issue>
```

- No `remote=` without [`remoteUrl`](configuration.md#remoteurl) or Tailscale; the port as `devboard start` picks it.
- The page highlights the card the hash names and scrolls it into view. The skills end with it to hand the next stage to a devboard button ([Handing off](../../plugin/docs/conventions.md#handing-off)).
- `devboard link --plan <issue>` prints the issue's [plan page](board.md) instead (`/plan/<issue>` in place of `/#<issue>`), which `/p` gives when it finishes a plan.

## plan

- `devboard plan dir` creates this repo's per-user [plan folder](plans.md) and prints it.
- `devboard plan path <issue>` prints the issue's plan file in it.
- Skills take plan paths from these and never build them by hand. Both work in a repo with no `devboard.json`.

## Issue and PR commands

The workflow skills reach issues and PRs only through these commands, so they read the same whatever the tracker or code host is ([`src/cli.ts`](../src/cli.ts)). Commands that write text take `--body-file <path>`, or `-` for stdin, so markdown survives quoting.

| Command | Prints |
| --- | --- |
| `devboard issue view <issue>` | JSON: `id`, `title`, `body`, `url`, `state` (`open`/`closed`), `labels` and `assignees` (string arrays of names and logins), `comments` (`{author, body, createdAt}`), then `refined`, whether this machine recorded a refine that left it ready to plan ([traces](traces.md#the-traces)) |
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
- Reads are required of every tracker; `create`, `edit`, `comment`, `assign`, `close`, and `labels` are optional actions, declared per kind in [`src/kinds.ts`](../src/kinds.ts), and `states` an optional read that exits 3 the same way (`the <kind> tracker can't list its states`). Only `move`, `comment`, and `assign` can be [tracker](trackers.md#tracker) moment actions.
- Every code host finds work PRs and reads feedback; `create`, `ready`, `edit`, `comment`, `reply`, and `review` are its optional actions.
