---
type: Reference
title: Worktrees
description: Read when making or removing a session's worktree (devboard worktree add|remove), or working on where sessions' worktrees live.
resource: ../src/worktrees.ts
tags: [devboard, worktrees]
---

# Worktrees

The skills' sessions each work in a worktree under `.devboard/worktrees/` in the main checkout, so they never switch or dirty the dev's own checkout ([`src/worktrees.ts`](../src/worktrees.ts)).

- Names: `work-<id>`, `plan-<id>`, `serve-<id>`, `review-<id>`, or `no-plan-<slug>`. Any other name is refused, so nothing is written outside the folder.
- The folder is git-ignored ([doctor](doctor.md) checks).
- They stay inside the checkout so they are within the folder the session started in, where harnesses scope a session's edits and sandbox.
- Any harness can make one, since entering and leaving it is the session's own job.

## Commands

- `devboard worktree add <name> [<ref>]` fetches `origin`, adds the worktree detached at `<ref>` (default: origin's default branch), and prints its absolute path. When it already exists, it is reused as it is and its path printed. Detached, so the session's `git switch -c` names the branch and no stray branch is left behind.
- `devboard worktree remove <name>` removes it, even with changes in it or locked, then runs `git worktree prune`; a no-op when the worktree is gone.
- Both work from the checkout or from inside any of its worktrees.

## Before 0.33

Sessions started before 0.33 made theirs under `.claude/worktrees/` with Claude Code's `EnterWorktree`; devboard still reads a work worktree there, and Stop serving still removes a serve worktree there.
