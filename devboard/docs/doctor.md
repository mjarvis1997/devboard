---
type: Reference
title: doctor
description: Read when running devboard doctor or acting on one of its lines.
resource: ../src/doctor.ts
tags: [devboard, doctor]
---

# doctor

`devboard doctor` checks, read-only, that this machine and repo are set up for the workflow ([`src/doctor.ts`](../src/doctor.ts)).

- Prints a **Required** section, then an **Optional** one.
- A line is ✓, ✗ with the fix, – when a check is skipped, or `·` with a `to add:` line saying how to get an optional thing.
- Ends with a blank line and a count, such as `2 problems, 28 ok, 3 skipped, 4 to add` (skipped and to-add only when there are any).
- On a terminal the marks are colored (✓ green, ✗ red, – and `·` dim) and `fix:` lines are bold yellow; piped or with `NO_COLOR` set it is plain text ([Output](cli.md#output)).
- Exits 1 only when a Required check fails, or when a configured server script is missing; Optional lines never fail.
- `/devboard:setup` runs it at the end.

## Required

- **Tools and machine**: tools on `PATH` (`op` only when the profile has `secrets: "op"`); `gh version` 2.48 or later, which the heatmap and `devboard pr feedback` need for `--slurp` (skipped when `gh --version` can't be read); the [runner](runners.md)'s own checks for each runner type the profile uses (Claude Code: `claude` on `PATH` and logged in; Antigravity: `agy` on `PATH` and signed in, which `agy usage --json` exiting 0 shows); `GITHUB_USERNAME`; the board port with where it comes from (`DEVBOARD_PORT` or the settings file), the preview port after it, and the `host` they listen on, plus a `·` line naming the checkout when another one's board is on the port; no profiles or plans left in the pre-0.16 folders (the fix is the command that moves them into [`~/.devboard`](profiles.md#devboard)).
- **Profile**: your [profile](profiles.md) (`DEVBOARD_PROFILE`, else the default) and its env file: `GH_TOKEN`, no `op://` reference left as a template placeholder, and git's credential helpers reset to only `gh`. A profile with no env file skips these.
- **Plugin and repo**: the plugin bundled with this devboard, not declared by the repo's `.claude/settings.json`, and with no installed copy left in your own `~/.claude/settings.json` (the fix names the command that removes one); no duplicate hooks; `.devboard/worktrees/` ignored (the fix names `.gitignore` for a committed config and `.git/info/exclude` for a per-user one); the `workflow.worktreeSetup` script present when that setting starts with a path.
- **Config**: the config file devboard read, committed or per-user, with the keys this version knows that it doesn't state (`✓ config — <path> — not stated: tracker, workflow`). Defaults still apply, so it never fails; it is how a file written by an older `devboard init` catches up. Keys under a station that is off, and tracker moments, aren't listed. With no config at all it fails (`✗ config — none; running on GitHub defaults (no project board)`, fix `devboard init`), the worktrees ignore fix names `.git/info/exclude`, and the board check is skipped ([Running without a config](configuration.md#running-without-a-config)).
- **Account and board**, as the profile's account, from the [code host](trackers.md): the token is one GitHub accepts, a `GIT_COMMITTER_EMAIL` in the env file is that account's noreply address, and Write on the repo; then, from the tracker, the board (found by title, writable) and each `move` target in `tracker` present: a missing field or option fails with the moment that names it.

## Optional

- `dev servers`: each script of the servers station present (a configured script that is missing fails), or `·` with how to add the station;
- `serve worktree prefix`: `·` when the config still states the old default `.claude/worktrees/serve-`, with the `devboard config set` command that moves it to `.devboard/worktrees/serve-`;
- `test DB`: the test-DB station's `lockDir`, or `·` with the `devboard config set stations.testDb` command;
- `OKF docs bundle`: an [OKF](../../plugin/docs/okf.md) bundle at `docs/index.md`, for either config location;
- `main ruleset`: `main` requires an approving review, or `·` naming the template a repo admin applies ([repo-setup.md](../../plugin/docs/repo-setup.md#5-github-repo-settings));
- `bot-branches ruleset`: a branch outside the `branchPrefix` (doctor asks GitHub which rules apply to `devboard-doctor-probe`, which needs only Write) has a `creation` or `update` rule, or `·` naming the template. It does not check that the ruleset lets the prefix through;
- `delete branch on merge`: the repo setting is on, or `·` with the `gh api --method PATCH` command a repo admin runs (also when the setting can't be read).

## Notes

- A script path is relative to the repo root or absolute, so scripts can live outside the checkout ([repo-setup.md](../../plugin/docs/repo-setup.md#what-setup-writes-by-config-location)).
- The code host and tracker supply their own lines. For GitHub they need `gh` authenticated as the profile's account, so outside `_rc` they are skipped, as one Required line with the command to run them (`op run --env-file=<the profile's env file> -- devboard doctor`), and the Optional GitHub lines are left out.
- doctor checks the account against the repo, never against a name the repo expects.
