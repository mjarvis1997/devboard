# Scout lens: code

`/devboard:scout code [<category> | "<focus>"] [<area>]`

Audits code merged since the last full run and reports findings under the contract in [SKILL.md](./SKILL.md).

## Categories

- **correctness & security**: likely bugs, missing error handling, endpoints with weak or missing permission checks (read the repo's doc on permissions, if any), races.
- **docs & tests**: docs that no longer match the code (in an OKF bundle, also pages whose `resource` is gone or whose `description` no longer holds); risky backend paths with no integration test.
- **deps & performance**: archived or unmaintained dependencies (prefer a small first-party module over a risky dep), N+1 database queries, heavy frontend bundles.
- **structure & duplication**: dead code, duplicated logic, drifted conventions. Held to the same cost bar as the rest: this is where busywork creeps in.

The first argument narrows the run: a category name (`security`, `docs`, `tests`, `deps`, `performance`, `structure`, or the full name) to that category, any other quoted text to a free-text focus. No argument runs all four, ranking correctness & security first.

## Scope

1. Find the base: the latest report (open or closed) whose marker has `lens=code` and empty `focus` and `area`. Its `head` is this run's `base`.
2. With a base, scan `git diff --name-only <base>..origin/main` and the PRs merged in that range (`git log --merges --oneline <base>..origin/main`). If the range is empty, report zero findings and say nothing was merged.
3. With no base, this is a whole-repo baseline (`base=none`); say so in the report.
4. An area argument (a package, a path, or a feature name resolved through the repo's docs map) replaces the diff scope with that area. It still records the base in its marker.

Focused and area runs write their own `focus`/`area` into the marker, so they never become a later full run's base.

## Method

Read the docs for the touched areas (the repo's docs map, **Docs**), then the code. For each candidate, verify it before it makes the report: read the surrounding code, check for an existing guard, test, or comment explaining it, and confirm the cost is real. Then dedupe (SKILL.md) and keep the best five. On a baseline run, subagents (one per category or package) are fine for breadth; verify their candidates yourself.
