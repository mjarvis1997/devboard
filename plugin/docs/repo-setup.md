---
type: Guide
title: Using the plugin in a repo
description: What a repo, its GitHub settings, and each laptop need so the skills and the board can run the ticket workflow there.
resource: ../skills/setup/SKILL.md
tags: [setup, repo]
---

# Using the plugin in a repo

What a repo needs so the `devboard` plugin's skills can run the [ticket workflow](./workflow.md) in it. The skills hold the workflow; everything particular to one repo (how to test it, how to run it) comes from the repo itself, through the files below.

A repo set up before the plugin was renamed names skills that no longer exist in its `CLAUDE.md` and docs: run `/devboard:setup` there once after upgrading, and it offers to rewrite them.

Run `/devboard:setup` at the repo's root to have Claude prepare the project board and the files below, grounded in the repo's own commands. It shows the diff before committing and lists the manual steps left, with `devboard doctor`'s report, ending with the [GitHub settings](#5-github-repo-settings) for an admin to apply. It is safe to run again, for example once the board exists. A new project can start from the [web-db-factory](#7-starting-fresh) template, which has all of this already.

## 1. The plugin comes with devboard

The devboard package carries the plugin, so installing devboard ([section 2](#2-install-devboard)) is the whole install: there is no `claude plugin install` and no marketplace to add. Every session `_rc` (`devboard rc`) or the board starts loads it with `claude --plugin-dir <the package's plugin folder>`, so a session always runs the skills and hooks of the devboard version on the laptop. The skills update when devboard is upgraded; there is no plugin auto-update to turn on.

A plain `claude` session does not load it. To have the skills in every Claude Code session on the laptop (Claude Code 2.1.280 or later), add this to `~/.zshrc`; `devboard plugin-dir` prints the folder:

```bash
export CLAUDE_CODE_PLUGIN_DIRS="$(devboard plugin-dir)"
```

The repo's `.claude/settings.json` does not declare the plugin, and a copy installed earlier with `claude plugin install` is no longer needed: remove it with the uninstall command `devboard doctor` prints, or both copies load and every hook event is sent twice. `/devboard:setup` removes a repo's old entries, and `devboard doctor` checks that the package has the plugin, that the repo declares none, and that no installed copy is left.

Where an organization's managed settings turn off loading a plugin from a folder (`disableSideloadFlags`), install it the normal way instead, from this repo's marketplace file: `claude plugin marketplace add mjarvis1997/devboard`, then `claude plugin install devboard@ragtag-dev`. This path has not been tested: what Claude Code does with `--plugin-dir` under that setting is not known, and `devboard doctor` will report the installed copy.

The plugin also registers devboard's hooks, so drop any `devboard-hook` entries from the repo's own `hooks` block, or events are sent twice. It also approves `Read` of files under its own folder ([`hooks/allow-own-reads.sh`](../hooks/allow-own-reads.sh)), so its skills read their own files, docs, and templates without a prompt and the repo needs no permission rule for it.

The plugin also adds two session rules to every session's context at start, resume, clear, and compact ([`hooks/session-rules.md`](../hooks/session-rules.md)): **Links in replies** (URLs bare or as markdown links, every PR or issue mention a `PR #<n>` or `Issue #<n>` link) and **Commits and PRs** (no Co-Authored-By or Claude-Session trailers, no "Generated with Claude Code" footer). A repo's `CLAUDE.md` doesn't need them, and a repo that already has them can keep them.

## 2. Install devboard

The ticket flows write their GitHub traces (tracker moments, branch names) through the `devboard` CLI, so it must be on `PATH`: follow devboard's [Install](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#install). The dashboard itself is optional; the skills only need the CLI, and the hooks do nothing when no devboard is listening.

Each dev, once per laptop: add `eval "$(devboard shell)"` and `export GITHUB_USERNAME=<login>` to `~/.zshrc`. Then write a [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#profiles) with the token your sessions run with ([section 4](#4-give-your-sessions-an-account)). That gives `_rc` (a session as your profile, with this repo's board started first), `_devboard`, `_check`, and `_reset` in every repo, so a repo needs no launcher script or aliases of its own. Then run `devboard doctor` in the repo to see what is left.

Give the repo a `devboard.json` with at least `issues` and `code`, the issue tracker and code host it uses (`"issues": { "kind": "github", "project": "<board title>" }` and `"code": { "kind": "github" }`, where `project` is the GitHub project the tracker's `move` actions write to) ([devboard.md](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#configuration)). A `tracker` key maps the workflow's moments to actions on the board and issue; without it the skills write nothing to the board. `/devboard:setup` offers the standard mapping, which keeps a Status column in step ([Tracker](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#tracker)). Give it a `sessionPrefix` and a `port` that no other repo on the laptop uses (for example `app`/4300 and `shop`/4301), so tmux sessions and boards don't collide. `branchPrefix` (default `claude/`) is the prefix of every branch the skills push; the board finds work PRs by it, so a team sharing a board should commit it or agree on one value, since per-user configs that differ can't see each other's work PRs. It holds nothing about tokens or accounts.

The file is either committed or per-user ([Configuration](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#configuration)). Use the **per-user** file, `~/.devboard/repos/<owner>/<repo>/devboard.json`, for a repo where only you use devboard: nothing is committed, so the team never sees it, and every clone and worktree of the repo reads it. Use the **committed** file, `devboard.json` at the repo root, when the team shares devboard and should share one config. When both exist the committed one wins. `devboard init --project <board title>` writes the per-user file (`--committed` writes the other) with every key at its default, `devboard config set <key> <value>` changes one key, and `devboard config` prints the file in use and the whole config. `/devboard:setup` uses these commands, and asks which of the two you want.

The app's own ports, its compose project, and its lock dir must be unique per repo too.

`/devboard:serve` also needs a `stations.servers` entry with `up`, `down`, and `appPort`. Without one it replies that the repo has nothing to serve. `up` and `down` usually run `dev-stack.sh up` and `down`, from the plugin's [`templates/dev-stack.sh`](../templates/dev-stack.sh): you edit only its settings block (state dir, ports, processes, shared services), and it writes the `servers.lock` devboard reads. The frontend dev server must listen on all interfaces and accept `.ts.net` hosts (Vite: `server.host: true`, `allowedHosts: ['.ts.net']`), so a served branch can be opened from a phone. Setup doesn't edit the frontend's config; its report states this requirement when the repo has servers.

### What setup writes, by config location

Where the config lives also decides what setup writes into the checkout. With a **committed** config, setup writes the workflow files into the repo and commits them: `dev-stack.sh` and `worktree-setup.sh` go under `bin/dev/`, `.claude/worktrees/` goes in `.gitignore`, the OKF bundle and workflow pages go in `docs/` ([section 6](#6-docs-as-an-okf-bundle)), and the commit areas and verify commands go on a docs page and a testing skill that the `workflow` keys point at. It also applies the cleanups: old plugin entries in `.claude/settings.json`, renames of the plugin's old name, and the old-setup files.

With a **per-user** config, setup writes nothing into the checkout and makes no commit, so a shared repo's team never sees a file they didn't ask for. The commit areas and verify commands go inline in `workflow.commitAreas` and `workflow.verify`, there is no docs bundle or workflow page, and the cleanups, an old `## Ticket workflow` section, and old launcher scripts are listed in the report as found but not changed. Setup shows `devboard config` for approval instead of a diff.

For a per-user config, the scripts go in a `bin/` folder next to the per-user `devboard.json`, and the ignore goes in `.git/info/exclude`. The config names a per-user script by its absolute path, as in `"up": "/Users/me/.devboard/repos/acme/app/bin/dev-stack.sh up"`. That file is per-machine anyway, and an absolute path runs unchanged under `sh -c`, from a serve worktree, and in a worktree session, which refuses `$(…)` and variables ([workflow.md](./workflow.md#limits)). `devboard doctor` finds scripts in either place. A repo set up with `bin/dev/` scripts and a per-user config keeps working.

With the standard tracker mapping the board needs its Status names ([Project board](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#project-board)). A human admin creates the board (the owner, for a user-owned repo) and, if someone else runs setup, such as the machine account, adds them to it with at least the **Write** role. `/devboard:setup` then links the repo, renames or adds the Status options without losing any item's Status (only with the standard mapping), and sets `devboard.json`'s `issues.project` to the board's exact title.

## 3. The workflow settings

The skills read repo specifics from the `workflow` object in the repo's [`devboard.json`](#2-install-devboard). They run `devboard config workflow` once and use its keys. When that exits 1, because the config has no `workflow` object or has `"workflow": null` (or there is no config), they read the older format instead: a `## Ticket workflow` section of the repo's `CLAUDE.md`, one bullet per key, named in the table's first column. A repo set up that way keeps working unchanged.

Every key is a string and optional: `""` or a missing key means not set, and the table says what the skills do then. The skills name the keys in bold (**Verify**, **Worktree setup**…), as the table's first column does.

| Key (in `CLAUDE.md`) | `workflow` key | What it holds | When missing |
| --- | --- | --- | --- |
| **Worktree setup** | `worktreeSetup` | Commands to run at a fresh worktree's root before working in it: installing dependencies, copying gitignored env files, starting a database the tests need. Usually `worktree-setup.sh`, from the plugin's [`templates/worktree-setup.sh`](../templates/worktree-setup.sh), named as `bin/dev/worktree-setup.sh` or by absolute path depending on [the config's location](#what-setup-writes-by-config-location). Keep them plain commands or a repo script: a worktree session refuses git inside `$(…)`, variables, or heredocs ([workflow.md](./workflow.md#limits)), so finding the main checkout (`git rev-parse --git-common-dir`) belongs in the script. | Nothing is run. |
| **Verify** | `verify` | How to check a change: the commands per area, or a local skill to follow, and any rule such as a lock around a shared test database. | The skills follow whatever else `CLAUDE.md` says about testing, and ask once if it says nothing. |
| **Commit areas** | `commitAreas` | The `<area>` list for commit subjects and how to derive it from the staged paths. | Subjects drop the area: `#<issue>: <blurb>`. |
| **Commit format** | `commitFormat` | The rule for a commit subject, in words. | The [Commit messages](./workflow.md#commit-messages) convention, which is also the default `devboard init` writes. |
| **Try it** | `tryIt` | The commands for running a branch on the laptop, shown in the work PR's final comment. | The **Try it** section names only `/devboard:serve`. |
| **Docs** | `docs` | Where the docs map lives, for grounding issues and plans in the docs. Normally the [OKF](./okf.md) bundle's `docs/index.md`. | The skills use `docs/index.md` if it exists, else look for a README and a `docs/` folder. |
| **Scale** | `scale` | Team and user size, which sets how hard issue and refine bias toward small. | Assume a small team and bias toward the smallest change. |
| **Serve notes** | `serveNotes` | For `/devboard:serve`: example pages to link, how to find a record id, and warnings to give, such as a schema the servers push to a shared database. | Link the app's root unless the page is obvious from the change. |

Keep each value to the facts and link the repo's docs rather than repeating them. Set one with `devboard config set workflow.<key> "<value>"`.

### Example

An example `workflow` object:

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

The same settings in the older `CLAUDE.md` format, which the skills still read when the config has no `workflow`:

```markdown
## Ticket workflow

- **Worktree setup**: `bin/dev/worktree-setup.sh`; it fails when the main checkout has no `.env`, so stop and report then.
- **Verify**: `bun run test` and `bun run typecheck` in the package the change touches.
- **Commit areas**: [Commit messages](./docs/dev/claude-ticket-workflow.md#commit-messages).
```

## 4. Give your sessions an account

Which GitHub account sessions run as is each developer's choice, kept in their devboard [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#profiles) and nowhere in the repo: `devboard.json` has no key for it, and `CLAUDE.md` names no bot. `_rc` and `devboard start` refuse to start without a profile. A machine account keeps Claude's GitHub access separate from yours and lets `main` protection apply to it. A human does these steps, once per developer, not per repo; `/devboard:setup` checks the access.

1. Create a GitHub account for your sessions. Its email can be a `+` alias of yours.
2. Invite it to the repo as a collaborator with **Write**. `_rc` accepts the invite the next time it starts there.
3. Give it **Write** on the project board (the board's Manage access).
4. As the account, create a classic PAT with `repo`, `read:org`, `project`, and `workflow`. Fine-grained PATs can't reach repos where the account is only a collaborator. Save it where the profile's env file reads it.
5. Write a profile whose env file holds `GH_TOKEN`, git over HTTPS with the inherited credential helpers cleared and `gh` as the only one, and the account as committer with its noreply email; the author stays your own git identity. The plain form needs nothing else: `secrets: "none"` (the default) and the token itself in a file only you can read (`chmod 600`). 1Password is the option that keeps the token off disk: `secrets: "op"` and an `op://` reference in the file. devboard's [Profiles](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#profiles) has the file.
6. Describe what the account needs in this repo in `docs/dev/claude-github.md` ([`templates/docs/dev/claude-github.md`](../templates/docs/dev/claude-github.md)).

Check it with `devboard doctor`, run inside `_rc`.

A repo set up before profiles has a `.env.claude` and `envFile`, `secrets`, and `bot` in `devboard.json`, which devboard now rejects. Move the `.env.claude` to your profile's env file as it is, and remove the three keys and the **Bot** line from `CLAUDE.md`.

## 5. GitHub repo settings

A repo admin applies the rulesets and delete-branch-on-merge; `/devboard:setup` never changes them, and its report suggests them with the commands. `devboard doctor` shows each as an Optional line.

* **`main` ruleset**: [`templates/ruleset-main.json`](../templates/ruleset-main.json) requires a PR with an approving review, dismisses stale approvals, allows only squash and rebase merges (no merge commits), and blocks force-pushes and deletion, with an empty bypass list. So the bot can never merge or push `main`, and the skills' "never merge" rule is enforced, not just convention. Add CI as a required check by appending [`templates/ruleset-required-check.json`](../templates/ruleset-required-check.json) to its `rules` with the job's name. Apply it with `gh api --method POST repos/<owner>/<repo>/rulesets --input ruleset-main.json`. GitHub never lets you approve your own PR, so a solo developer's own PRs need a second reviewer or an admin override; the bot's PRs, which are the workflow's, don't.
* **Bot branches** (optional): [`templates/ruleset-bot-branches.json`](../templates/ruleset-bot-branches.json) blocks creating, updating, or deleting any branch except `claude/**` (the `branchPrefix`; the command in setup's report substitutes another one) for everyone but repo admins. Then a write-role bot can push only `<prefix>*`. Use it only when every human who merges is an admin, since it also blocks merges by non-admins.
* **Delete head branches**: `gh api --method PATCH repos/<owner>/<repo> -F delete_branch_on_merge=true`, so merged `<prefix>*` branches don't pile up.
* **Board**: devboard can't configure the board's views or built-in workflows. In the board's UI, give it a Board view grouped by Status; the built-in "Item closed" workflow can stay as it is.
* **Ignore `.claude/worktrees/`**, where the ticket sessions' worktrees live: in `.gitignore` with a committed config, in `.git/info/exclude` with a per-user one ([What setup writes](#what-setup-writes-by-config-location)).

## 6. Docs as an OKF bundle

With a committed config, `/devboard:setup` keeps `docs/` as an [OKF](./okf.md) bundle checked by `test/docs.test.ts`, points the README and `CLAUDE.md` at `docs/index.md`, and proposes the migration for existing docs. With a per-user config the bundle is optional, and setup doesn't add one. Either way, the `work` and `no-plan` skills follow the bundle's rules (frontmatter on every page, new pages listed in their folder's `index.md`, a dated bullet at the top of `docs/log.md`) whenever `docs/index.md` declares `okf_version`, so `CLAUDE.md` needs no section for them.

## 7. Starting fresh

[aambrioso01/web-db-factory](https://github.com/aambrioso01/web-db-factory) is a template repo with all of the above for an empty Bun + React + Prisma + Postgres app:

```bash
gh repo create <owner>/<name> --template aambrioso01/web-db-factory --private --clone
cd <name>
# app name, ports, session prefix, and board title
bun run init
```

Then follow its README: render the env file, `mprocs`, set up the machine account (section 4), and run `/devboard:setup` from `_rc` for the board and repo settings.
