---
type: Reference
title: Setup output
description: What /devboard:setup writes for a committed or a per-user config - scripts, ignores, docs bundle, workflow pages - and how a repo's docs work as an OKF bundle.
resource: ../skills/setup/SKILL.md
tags: [setup]
---

# Setup output

`/devboard:setup`, run at the repo's root, writes the config and the files below, grounded in the repo's own commands, and maps the [moments](tracker-moments.md) onto the board's states.

- It shows the diff (or, per-user, `devboard config`) for approval, and lists the manual steps left with `devboard doctor`'s report, ending with the [repo settings](repo-settings.md) doctor suggests for an admin.
- Safe to run again, for example once the board exists.

## By config location

| | Committed config | Per-user config |
| --- | --- | --- |
| Commit | Writes into the repo and commits | Writes nothing into the checkout, no commit |
| `dev-stack.sh`, `worktree-setup.sh` | `bin/dev/` | `bin/` next to the per-user `devboard.json`, named in the config by absolute path |
| `.devboard/worktrees/` ignore | `.gitignore` | `.git/info/exclude` |
| Docs | OKF bundle and workflow pages in `docs/` | None |
| Commit areas, verify commands | A docs page and a testing skill the `workflow` keys point at | Inline in `workflow.commitAreas` and `workflow.verify` |
| Old plugin entries in `.claude/settings.json`, old launcher scripts | Cleaned up | Listed in the report as found, not changed |

- The scripts come from the plugin's [`templates/dev-stack.sh`](../templates/dev-stack.sh) (edit only its settings block: state dir, ports, processes, shared services; it writes the `servers.lock` devboard reads) and [`templates/worktree-setup.sh`](../templates/worktree-setup.sh).
- A per-user script path is absolute, as in `"up": "/Users/me/.devboard/repos/acme/app/bin/dev-stack.sh up"`. The file is per-machine anyway, and an absolute path runs unchanged under `sh -c`, from a serve worktree, and in a worktree session, which refuses `$(…)` and variables ([Limits](limits.md#worktree-sessions-refuse-untraceable-git)).
- `devboard doctor` finds scripts in either place. A repo set up with `bin/dev/` scripts and a per-user config keeps working.

## Docs as an OKF bundle

- With a committed config, setup keeps `docs/` as an [OKF](okf.md) bundle checked by `test/docs.test.ts`, points the README at `docs/index.md`, and proposes the migration for existing docs.
- With a per-user config the bundle is optional, and setup doesn't add one.
- Either way, `work` and `no-plan` follow the bundle's rules (frontmatter on every page, new pages listed in their folder's `index.md`, a dated bullet at the top of `docs/log.md`) whenever `docs/index.md` declares `okf_version`, so `CLAUDE.md` needs no section for them.
