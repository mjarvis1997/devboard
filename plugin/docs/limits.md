---
type: Reference
title: Limits
description: Known limits of running the workflow - shared resources, what auto mode and worktree sessions refuse, read blocks, per-machine plans, and plain http.
resource: ../skills
tags: [workflow, limits]
---

# Limits

## Shared dev resources

Worktrees share the machine's ports and any shared database, so two runs testing at once can collide, and a serve stack holds the app's ports until `/devboard:serve stop`. A repo with such a resource says in **Verify** how sessions take turns (for example a lock script).

## auto mode cannot edit .claude

The classifier treats skill and settings edits as self-modification, even for files the same session created. A plan that touches skill files or `.claude/settings.json` must be worked attended, in `acceptEdits` or default mode.

## Worktree sessions refuse untraceable git

In Claude Code, a session inside a worktree it entered with `EnterWorktree` refuses any command that may run git in a form it can't verify stays in that worktree: git inside `$(…)` or backticks, values from shell variables, heredocs, `sh -c` of a computed string, and long multi-line scripts. Run git and helpers like `devboard branch` as plain commands, one value at a time, and use the printed value literally in the next command. Put anything longer in a repo script, as **Worktree setup** does ([Workflow settings](repo-setup.md#3-the-workflow-settings)).

## sed -i under a read block

With `permissions.blockReadsOutsideWorkingDirectories` on, Claude Code can't tell which files an in-place `sed`, `perl -i` or similar rewrite touches, so `auto` mode denies or prompts for it wherever it runs. Make file edits, such as ticking a step ✅, with the Edit tool.

## Read block covers the plugin

With `permissions.blockReadsOutsideWorkingDirectories` on, Claude Code refuses reads of the plugin's own skill files, docs, and templates in every mode, and the plugin's hook that approves them ([Hooks](repo-setup.md#1-the-plugin-comes-with-devboard)) cannot approve past it.

## Plans live on one machine

The plan folder is per user and outside the checkout, so another dev's board shows a plan-ready card without its plan, and a wiped machine loses unworked and finished plans. Board-launched and `_rc` sessions run in auto mode, which edits plans there without asking; a plain `claude` session in another mode asks before each edit.

## Plain http is not a secure context

Features needing `crypto.randomUUID`, the clipboard, or service workers need HTTPS (for example Tailscale Serve) when tried from another device on a tailnet. Set devboard's [`remoteUrl`](../../devboard/docs/settings.md) so the printed links use it.
