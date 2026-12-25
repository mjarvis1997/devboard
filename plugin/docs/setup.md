---
type: Guide
title: Setting up a repo
description: What /devboard:setup writes for a committed or per-user config, and the GitHub settings an admin applies.
resource: ../skills/setup/SKILL.md
tags: [setup]
---

# Setting up a repo

[`/devboard:setup`](../skills/setup/SKILL.md), run at the repo's root, writes the [config](repo-config.md) and the files below from the repo's own commands, and maps the [moments](conventions.md#moments) onto the board's states. It shows the diff (per-user, `devboard config`) for approval, ends with the manual steps `devboard doctor` reports, and is safe to run again.

## By config location

| | Committed config | Per-user config |
| --- | --- | --- |
| Commit | Writes into the repo and commits | Writes nothing into the checkout |
| `dev-stack.sh`, `worktree-setup.sh` | `bin/dev/` | `bin/` next to the per-user `devboard.json`, named in the config by absolute path |
| `.devboard/worktrees/` ignore | `.gitignore` | `.git/info/exclude` |
| Docs | [OKF](okf.md) bundle and workflow pages in `docs/` | None |
| Commit areas, verify commands | A docs page and a testing skill the `workflow` keys point at | Inline in `workflow.commitAreas` and `workflow.verify` |
| Old plugin entries in `.claude/settings.json`, old launcher scripts | Cleaned up | Listed in the report, not changed |

## Scripts

The scripts come from the plugin's [`templates/dev-stack.sh`](../templates/dev-stack.sh) (edit only its settings block: state dir, ports, processes, shared services; it writes the `servers.lock` devboard reads) and [`templates/worktree-setup.sh`](../templates/worktree-setup.sh). A per-user script path is absolute, as in `"up": "/Users/me/.devboard/repos/acme/app/bin/dev-stack.sh up"`, so it runs unchanged under `sh -c`, from a serve worktree, and in a worktree session, which refuses `$(…)` and variables.

## Docs

With a committed config, setup keeps `docs/` as an [OKF](okf.md) bundle checked by `test/docs.test.ts`, points the README at `docs/index.md`, and proposes the [migration](okf.md#migrating-existing-docs) for existing docs. With a per-user config it adds none. Either way `work` and `no-plan` [keep a bundle current](okf.md#keeping-it-current) whenever `docs/index.md` declares `okf_version`, so `CLAUDE.md` needs no section for it.

## Repo settings

A repo admin applies these; setup only passes on the hint of each `devboard doctor` Optional line. Click paths are in [GitHub account and settings](https://github.com/mjarvis1997/devboard/blob/main/docs/guides/github.md).

| Setting | What it enforces | Doctor line |
| --- | --- | --- |
| [`templates/ruleset-main.json`](../templates/ruleset-main.json) | A PR with an approving review on `main`, stale approvals dismissed, only squash and rebase merges, no force-push or deletion, empty bypass list, so the bot can never merge or push `main` | `main ruleset` |
| [`templates/ruleset-required-check.json`](../templates/ruleset-required-check.json) | CI as a required check, appended to the `main` ruleset's `rules` with the job's name | `main ruleset` |
| [`templates/ruleset-bot-branches.json`](../templates/ruleset-bot-branches.json) (optional) | No creating, updating or deleting any branch but `claude/**` for anyone but repo admins, so a write-role bot can push only `<prefix>*` | `bot-branches ruleset` |
| Automatically delete head branches | Merged `<prefix>*` branches don't pile up | `delete branch on merge` |
| `.devboard/worktrees/` ignored | Session worktrees stay out of `git status` | `.devboard/worktrees/ ignored` |

- **Solo developers:** your own PRs need a second reviewer or an admin override, since GitHub won't let you approve them; the bot's don't.
- **Bot branches:** edit the ruleset's `exclude` pattern to match `branchPrefix` when that isn't `claude/`. Use it only when every human who merges is an admin, since it also blocks merges by non-admins.
- **Board:** a person gives the board a Board view grouped by Status, which devboard can't configure; the built-in "Item closed" workflow can stay.
