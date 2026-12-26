---
type: Guide
title: Setup
description: Install devboard, give it a profile, set up a repo, and start the board for the first time.
resource: ../../devboard/package.json
tags: [guide, setup]
---

# Setup

This takes you from nothing to a board running for one repo. You do the first three parts once per machine (once per account on a shared one) and the last two once per repo.

## What you need

- [Bun](https://bun.sh) 1.3 or later and [Claude Code](https://claude.com/claude-code).
- macOS or Linux. Both are tested in CI; Windows support is planned.
- On a Linux machine shared with other users, also read [Running on a shared machine](../../devboard/docs/configuration.md#shared-machine).
- Optional: 1Password, to keep your GitHub token off disk, and Tailscale, to open the board from your phone.

## 1. Install devboard

devboard runs on Bun, so install it with `bun`, not `npm`. The same command upgrades it later.

```bash
bun add -g @ragtag-dev/devboard
```

`devboard --version` confirms the install. The package carries the Claude Code plugin too, so there is nothing else to install: every session `_rc` or the board starts loads it. To use the plugin in a plain `claude` session, see [the plugin's install page](../../plugin/docs/install.md#the-plugin). More detail, including installing an unreleased build: [install reference](../../devboard/docs/install.md).

## 2. Add the shell helpers

Add these to `~/.zshrc` (bash works too):

```bash
export GITHUB_USERNAME=<your login>
eval "$(devboard shell)"
```

That gives you `_rc` (start a session, with the repo's board), `_devboard` (start the board), `_check` and `_reset` in every repo.

## 3. Write a profile

A profile says which GitHub account your sessions and boards act as. It lives in `~/.devboard/profiles.json`, outside every repo, so each developer picks their own account. `devboard rc` and `devboard start` refuse to start without one.

The short version: make a GitHub token, put it in an env file that only you can read (or an `op://` reference to it, with 1Password), and name that file in a profile. Which token to make, and the git lines the env file needs, are in the [profiles reference](../../devboard/docs/configuration.md#profiles). A machine account keeps Claude's GitHub access apart from yours: [GitHub account and settings](github.md).

## 4. Set up a repo

At the root of the repo the workflow should run in, start a session with `_rc` and run:

```
/devboard:setup
```

It maps the workflow's moments onto the project board's states, writes the devboard config (per-user by default, so nothing is committed, or a committed `devboard.json`), suggests the repo's GitHub settings, shows the diff before committing, and lists the manual steps left. [Setting up a repo](../../plugin/docs/setup.md) describes what it writes, and [GitHub account and settings](github.md) the settings it suggests. A new project can skip this by starting from the [web-db-factory](https://github.com/aambrioso01/web-db-factory) template.

## 5. Check and start

From the repo's root:

```bash
# reports anything still missing, with the fix
devboard doctor
# starts the board in the background and prints its URLs
devboard start
```

The board opens in your browser. Next: [daily usage](daily-usage.md).
