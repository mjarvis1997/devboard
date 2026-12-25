---
type: Reference
title: Hooks and session rules
description: The hooks the plugin registers (devboard-hook, read and worktree approval) and the session rules it adds to every session.
resource: ../hooks
tags: [setup, hooks]
---

# Hooks and session rules

## Hooks

- **devboard's hooks.** The plugin registers them, so drop any `devboard-hook` entries from the repo's own `hooks` block, or events are sent twice.
- **Reads of its own files** ([`hooks/allow-own-reads.sh`](../hooks/allow-own-reads.sh)). Approves `Read` of files under the plugin folder, including a path with `..` that resolves inside it (as a skill's relative link to a doc does), but never a symlinked file. Skills read their own files, docs, and templates without a prompt, and the repo needs no permission rule. A read block still wins ([Limits](workflow.md#read-block-covers-the-plugin)).
- **Session worktrees** ([`hooks/allow-own-worktrees.sh`](../hooks/allow-own-worktrees.sh)). Approves Claude Code's `EnterWorktree` into a worktree `devboard worktree add` made: a folder named like a session (`work-`, `plan-`, `serve-`, `review-`, `no-plan-`) right under the session's own checkout's `.devboard/worktrees/`, not a symlink, and listed by `git worktree list`. Claude Code asks before entering a worktree it didn't make, so without this every ticket run would stop there; any other worktree still prompts.

## Session rules

The plugin adds two rules to every session's context at start, resume, clear, and compact ([`rules/AGENTS.md`](../rules/AGENTS.md)):

- **Links in replies**: URLs bare or as markdown links; every PR or issue mention a `PR #<n>` or `Issue #<n>` link.
- **Commits and PRs**: no Co-Authored-By or Claude-Session trailers, no "Generated with Claude Code" footer.

A repo's `CLAUDE.md` doesn't need them; one that already has them can keep them.
