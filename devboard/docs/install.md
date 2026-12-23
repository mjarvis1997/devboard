---
type: Reference
title: Install
description: Read when installing devboard, checking its version, or installing an unreleased build from a clone.
resource: ../package.json
tags: [devboard, install]
---

# Install

devboard is the npm package `@ragtag-dev/devboard`, run on Bun; it holds the board, the `devboard` CLI, and the `devboard` plugin.

- Platforms: macOS and Linux, both tested in CI. Windows support is planned.
- Install, and upgrade later, with the same command:

```bash
bun add -g @ragtag-dev/devboard
```

- This puts `devboard` and `devboard-hook` on `PATH` (Bun's global bin, `~/.bun/bin`).
- `devboard --version` prints the installed version, to check it against the latest release before upgrading. What changed between versions: [upgrading.md](upgrading.md).

## After installing

1. Add the [shell helpers](cli.md#shell) to `~/.zshrc` once, with `export GITHUB_USERNAME=<your login>`:

   ```bash
   eval "$(devboard shell)"
   ```

2. Nothing else to install for the plugin: the package carries it (skills and the [session hooks](sessions.md#session-hooks)), and the sessions devboard starts [load it](cli.md#plugin-dir).
3. Write a [profile](profiles.md): the GitHub token your sessions and boards run with.
4. Give each repo devboard should serve a [`devboard.json`](configuration.md), committed or per-user (`devboard init --project <board title>` writes the per-user one).
5. Run [`devboard doctor`](doctor.md) to see what is left.
6. Run `devboard start` (or `_devboard`) from the repo root ([starting.md](starting.md)).

## Installing from the repo

To use a merged change before its release reaches npm, run anywhere in a clone of this repo:

```bash
# builds and packs origin/main (or the ref given) in a temporary worktree, then installs it globally
devboard install-local [<ref>]
```

- Runs the clone's `scripts/install-local.sh` (also `bun run install-local` at the clone's root, for a machine without devboard yet); refuses outside a devboard clone.
- Installs the same package a release would publish, kept as a tarball in `~/.devboard/local-builds/`; leaves the clone's checkout alone.
- Back to npm: `bun add -g @ragtag-dev/devboard@latest`. A plain `bun add -g @ragtag-dev/devboard` keeps the local build.
