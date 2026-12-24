---
type: Reference
title: Repo settings
description: The GitHub rulesets and repo settings the workflow relies on, what each enforces, and the devboard doctor line that checks it.
resource: ../templates
tags: [setup, github]
---

# Repo settings

A repo admin applies these; `/devboard:setup` never changes them. `devboard doctor` shows each as an Optional line with a hint, and setup's report passes those on. Click paths for people: [GitHub account and settings](https://github.com/mjarvis1997/devboard/blob/main/docs/guides/github.md).

| Setting | What it enforces | Doctor line |
| --- | --- | --- |
| [`templates/ruleset-main.json`](../templates/ruleset-main.json) | A PR with an approving review on `main`, stale approvals dismissed, only squash and rebase merges, no force-push or deletion, empty bypass list. The bot can never merge or push `main`, so "never merge" is enforced, not just convention | `main ruleset` |
| [`templates/ruleset-required-check.json`](../templates/ruleset-required-check.json) | CI as a required check: appended to the `main` ruleset's `rules` with the job's name | `main ruleset` |
| [`templates/ruleset-bot-branches.json`](../templates/ruleset-bot-branches.json) (optional) | No creating, updating, or deleting any branch except `claude/**`, for everyone but repo admins, so a write-role bot can push only `<prefix>*` | `bot-branches ruleset` |
| Automatically delete head branches | Merged `<prefix>*` branches don't pile up | `delete branch on merge` |

- **Solo developers:** GitHub never lets you approve your own PR, so your own PRs need a second reviewer or an admin override; the bot's PRs, which are the workflow's, don't.
- **Bot branches:** its `exclude` pattern must match the `branchPrefix`; edit it first when that isn't `claude/`. Use it only when every human who merges is an admin, since it also blocks merges by non-admins.
- **Board:** devboard can't configure the board's views or built-in workflows; a person gives it a Board view grouped by Status. The built-in "Item closed" workflow can stay.
- **Ignore `.devboard/worktrees/`**, where session worktrees live: `.gitignore` with a committed config, `.git/info/exclude` with a per-user one ([Setup output](setup-output.md)). Doctor line: `.devboard/worktrees/ ignored`.
