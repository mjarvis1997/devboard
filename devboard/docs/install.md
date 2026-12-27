---
type: Reference
title: Install, upgrade, preview, release
description: Read when installing devboard or checking its version, upgrading past a version that needs a change from you, trying an unreleased build or branch (install-local, bun run preview, UI dev mode), or releasing, or when a release run fails.
resource: ../package.json
tags: [devboard, install, upgrade, preview, release]
---

# Install, upgrade, preview, release

## Install

devboard is the npm package `@ragtag-dev/devboard`, run on Bun: the board, the `devboard` CLI, and the `devboard` plugin. macOS and Linux, both tested in CI; Windows is planned. Install and upgrade with:

```bash
bun add -g @ragtag-dev/devboard
```

This puts `devboard` and `devboard-hook` on `PATH` (`~/.bun/bin`). `devboard --version` prints the installed version, to compare with the latest release before [upgrading](#upgrading).

### After installing

1. Add the [shell helpers](cli.md#shell) to `~/.zshrc` (`~/.bashrc` on most Linux), with `export GITHUB_USERNAME=<your login>`:

   ```bash
   eval "$(devboard shell)"
   ```

2. The plugin needs no install: the package carries it (skills and [session hooks](sessions.md#session-hooks)) and devboard's sessions [load it](cli.md#plugin-dir).
3. Write a [profile](configuration.md#profiles): the GitHub token sessions and boards run with.
4. Give each repo a [`devboard.json`](configuration.md), committed or per-user (`devboard init --project <board title>` writes the per-user one).
5. Run [`devboard doctor`](cli.md#doctor) to see what is left.
6. Run `devboard start` (or `_devboard`) from the repo root ([start](cli.md#start)).

A machine several users share: [Shared machine](configuration.md#shared-machine).

### Installing from the repo

To use a merged change before it reaches npm, run anywhere in a clone of this repo:

```bash
# builds and packs origin/main (or the ref given) in a temporary worktree, then installs it globally
devboard install-local [<ref>]
```

- Runs the clone's `scripts/install-local.sh` (`bun run install-local` at the clone's root on a machine without devboard yet); refuses outside a devboard clone.
- Installs the package a release would publish, kept as a tarball in `~/.devboard/local-builds/`; the clone's checkout is untouched.
- Back to npm: `bun add -g @ragtag-dev/devboard@latest`; without `@latest` the local build stays.

## Upgrading

Versions that need something from you. Rows marked **stops**: until you make the change, devboard stops with an error that shows it.

| Version | Change | What to do |
| --- | --- | --- |
| 0.28 | `devboard.json` declares its tracker and code host; `project` moves into the tracker | replace `"project": "<board title>"` with `"issues": { "kind": "github", "project": "<board title>" }` and add `"code": { "kind": "github" }` ([keys](configuration.md#keys)). **stops** |
| 0.31 | `claudeArgs` is gone | in `devboard.json` replace `"claudeArgs": [...]` with `"runnerArgs": { "claude": [...] }`; in a profile in `~/.devboard/profiles.json`, with `"runners": { "claude": { "type": "claude", "args": [...] } }` ([Profiles](configuration.md#profiles)). **stops** |
| 0.36 | the sessions registry and running-boards registry moved from the temp folder to `~/.devboard` ([sessions.md](sessions.md), [server.md](server.md#several-repos)) | nothing: old files are ignored, sessions still in tmux show `running` until their next hook, and a board on an older devboard is missing from the repo switcher until restarted. |
| 0.37 | the other-devices URL that `link`, `serving`, `start`, `preview`, and `rc` print is `remote` (`remote=` / `remote:`), not `tailnet` | a script that reads `tailnet=` must read `remote=`: the tailnet URL as before, or [`remoteUrl`](configuration.md#remoteurl) when set. |
| 0.38 | the board port moved from `devboard.json` to your [settings](configuration.md#settings) | remove `port` from every `devboard.json`, committed and per-user; to keep the number, set `"port"` in `~/.devboard/settings.json` on each machine. **stops**. Unset, boards move to 20000 and previews to 20001, so bookmarked URLs change. |
| 0.44 | `start`, `preview`, `rc` label URLs `local` and `remote` in a column, no colon; `config` prints `Config from <path>` (or `Config: GitHub defaults, no devboard.json`), not `file=<path>`; `init` prints `Wrote <path>` and a hint, not the bare path ([Output](cli.md#output)) | scripts reading `remote:`, `file=`, or `init`'s path read the new lines. `serving` and `link` still print `remote=` and `local=` |
| 0.52 | the board closes a refine, plan, work or review session by itself once its skill is done; **finished: close it** and the **Close** button are gone ([States](sessions.md#states)) | nothing; to follow up on a finished skill, launch it again from the card |
| 0.51 | one board server on your port serves every repo you `start`, each under `/<owner>/<repo>/`; the joined repos are remembered in `~/.devboard/joined/<port>.json`, and `~/.devboard/boards/` is no longer read ([Several repos](server.md#several-repos)) | run `devboard stop` once, in the checkout whose board is running, before the first `start` on 0.51: `start` refuses a port an older board holds. Bookmarked links and scripts get the `/<owner>/<repo>/` prefix that `start`, `rc`, `link`, and `preview` now print (`/` goes to the last repo opened). Repos you join together need distinct [`sessionPrefix`](configuration.md#keys) values, or the second is refused. A server runs as one profile: start a repo for another profile on its own port with `DEVBOARD_PORT`. |

## Previewing a branch

`bun run preview` runs a branch's devboard from a clone of this repo against a target checkout, to look at a change before release:

```bash
# builds the page and serves it on the port after your board's (20001 by default)
bun run --cwd <devboard clone>/devboard preview --root <target checkout>
```

- `--root` defaults to the current directory.
- The same board server with the one target repo, at `/<owner>/<repo>/`, remembering nothing. Reads the target's `devboard.json`, lock dirs, and tmux sessions like your devboard, with its own sessions file (`~/.devboard/sessions/<owner>/<repo>/preview/`). Hooks still go to your board's port, so its sessions show only what tmux reports, and never a Join link.
- No `op run` or `caffeinate`: it inherits the profile's env from the shell or session that starts it (with `secrets: "none"` Bun still loads the `envFile`).
- For looking only: launch and stop sessions from your own devboard.
- Exits 30 minutes after its last page closes (no page, no request), so a forgotten preview stops polling GitHub; run it again to bring it back.
- Its switcher lists only the target repo, and it prints its URL without opening a browser.

### UI development

In `devboard/`, both from the target checkout so the config is found: `DEVBOARD_JOIN=$PWD bun run dev:server` (the board server on your board port, with this checkout joined) and `bun run dev` (Vite on 4301, proxying each repo's `/<owner>/<repo>/api` and `/hooks` and `/_devboard` to `DEVBOARD_PORT`, else 20000; open it at `/<owner>/<repo>/`); with another [`port`](configuration.md#port), set `DEVBOARD_PORT` for both. After changing the page, `bun run build` so `bun run start` serves the new `web/dist`.

## Releasing

A release is a merged PR that bumps `version` in `devboard/package.json`.

- The [release workflow](../../.github/workflows/release.yml) then tests, typechecks, builds the page, publishes `@ragtag-dev/devboard` to npm with provenance, pushes tag `v<version>`, and creates a GitHub Release with generated notes.
- It tests on Linux only; every push to `main` also tests on macOS ([test workflow](../../.github/workflows/test.yml)).
- npm [trusted publishing](https://docs.npmjs.com/trusted-publishers): the repo holds no npm token. The package's npmjs.com settings name this repo and `release.yml`; renaming either means updating that entry.
- A merge touching `devboard/package.json` without a new version does nothing: the tag exists.
- A failed run: re-run it from Actions. It skips a published version and carries on to the tag.
- The Release is best-effort and never fails the run. If missing: `gh release create v<version> --verify-tag --generate-notes`.
