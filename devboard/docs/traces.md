---
type: Reference
title: Traces
description: Read when working on what the skills leave behind for the board to read (issue ids, work branches, the approach marker, worktrees, tracker actions) or the helpers that write them.
resource: ../src/traces.ts
tags: [devboard, traces]
---

# Traces

devboard reads the workflow's state from what the skills leave on GitHub and on the machine (the [plan file](plans.md) and the work worktree).

- Each trace has one formatter and one parser in [`src/traces.ts`](../src/traces.ts), tested against each other, and a `devboard` helper that writes it.
- The `devboard` plugin's skills write every trace through the helpers, never by hand.
- The helpers run `gh` in the repo root with whatever token it has, and read the project from `devboard.json`.

## Issue ids

An issue is named by its **issue id**, a string ([`src/issueId.ts`](../src/issueId.ts)):

- a GitHub issue's number (`38`, no leading zeros), or a tracker key (`ENG-45`: letters, digits, and `_`, then `-` and digits);
- the shape keeps it safe in session names, paths, and URLs and lets it be read back out of a work branch;
- the page shows `#38` for a number and the bare key otherwise;
- the CLI, the API, the plan page, lock files, and the launch script accept either.

## The traces

| Trace | Format | Helper |
| --- | --- | --- |
| work branch | `<branchPrefix><id>-<slug>` (`claude/` by default), the slug lower-cased words joined by `-`, at most 40 characters | `devboard branch work <id> <title…>`; `devboard branch prefix` prints the prefix, `claude/` in a repo with no config |
| approach marker in a plan's Decisions | `Choose an approach when work starts` | `devboard approach-marker` |
| work worktree | `.devboard/worktrees/work-<id>` in the checkout; `.claude/worktrees/work-<id>`, where Claude Code's `EnterWorktree` made it before 0.33, is still read | `devboard worktree add work-<id>` ([worktrees.md](worktrees.md)) |
| refined marker | an empty file `~/.devboard/refined/<repoKey>/issue-<id>`, keyed like [plan files](plans.md); per machine and never cleared, read by the board's `refined` field ([pipeline](pipeline.md#issue-fields)) and `devboard issue view` | `devboard track refined <id>`, in any repo and whatever the tracker maps |
| tracker actions (written, not read by the board) | whatever the repo's [`tracker`](trackers.md#tracker) maps to the moment: project fields, comments, assignees | `devboard track <moment> <id>` |
