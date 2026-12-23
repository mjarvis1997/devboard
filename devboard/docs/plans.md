---
type: Reference
title: Plans
description: Read when locating, reading, or writing a plan file, or working on how the board reads one.
resource: ../src/plans.ts
tags: [devboard, plans]
---

# Plans

A plan is one markdown file in a per-user folder outside the checkout ([`src/plans.ts`](../src/plans.ts)).

- Folder: `~/.devboard/plans/<owner>/<repo>/`, under `DEVBOARD_HOME` when that is set.
- `<owner>/<repo>` comes from the checkout's `origin` remote (the https and ssh GitHub forms), so every clone and worktree of a repo shares one folder and finding it needs no network; with no GitHub `origin` the key is `local/<checkout directory name>`.
- A ticket's plan is `issue-<id>.md`; a ticketless plan is `YYYY-MM-DD-<slug>.md` in the same folder. The board reads only `issue-*.md`. A re-plan rewrites the same file.
- The [`plan dir` and `plan path` helpers](cli.md#plan) print the folder and an issue's file; they work in a repo with no `devboard.json` too.

## The file

- A title and summary, `## Context` (the issue link first), `## Scope`, `## Decisions`, `## Steps` (the checklist, each entry linking `#step-<n>`), then one `## Step <n>: <title>` section per step with `### Goal`, `### Tasks`, `### Verification`, and `### Notes`.
- A step is ticked `- [✅]` (`[x]` also counts). devboard reads the checklist under `## Steps` only, and whether the plan offers approaches from the [approach marker](traces.md) anywhere in it.

## Permissions

Sessions that `rc` or the board starts run in auto mode, which lets them edit plans outside the checkout without a prompt. They are not started with `--add-dir <plan folder>`: Claude Code asks to trust a folder added that way on every start, and a board-launched session cannot answer.
