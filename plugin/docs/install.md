---
type: Reference
title: Install and hooks
description: How the plugin reaches a session - the CLI, the plugin folder, managed settings, hooks, session rules, and Antigravity.
resource: ../../devboard/src/plugin.ts
tags: [setup, install]
---

# Install and hooks

The devboard package carries the plugin, so installing devboard is the whole install. [`/devboard:setup`](setup.md) then sets a repo up.

## The CLI

The skills write their GitHub traces through the `devboard` CLI and stop if it is not on `PATH` (devboard's [Install](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/install.md)). The dashboard is optional: the hooks do nothing when no devboard is listening.

Each dev, once per account on a machine, adds `eval "$(devboard shell)"` and `export GITHUB_USERNAME=<login>` to `~/.zshrc` and writes a [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/configuration.md#profiles), giving `_rc` (a session as the profile, board started first), `_devboard`, `_check` and `_reset` in every repo. `devboard doctor` in the repo shows what is left.

## The plugin

There is no `claude plugin install` and no marketplace. Every session `_rc` (`devboard rc`) or the board starts runs `claude --plugin-dir <the package's plugin folder>`, so it gets the skills and hooks of the devboard version on the machine, updated when devboard is. A plain `claude` session does not load it; for every Claude Code session on the machine (2.1.280 or later), add to `~/.zshrc`:

```bash
export CLAUDE_CODE_PLUGIN_DIRS="$(devboard plugin-dir)"
```

The repo's `.claude/settings.json` declares no plugin, and `/devboard:setup` removes old entries. Remove a copy installed with `claude plugin install` using the command `devboard doctor` prints, or every hook event is sent twice; doctor checks for both.

## Managed settings

Where an organization's managed settings turn off loading a plugin from a folder (`disableSideloadFlags`), install it from this repo's marketplace: `claude plugin marketplace add mjarvis1997/devboard`, then `claude plugin install devboard@ragtag-dev`. This is untested, and `devboard doctor` will report the installed copy.

## Hooks

- **devboard's hooks.** The plugin registers them, so drop any `devboard-hook` entries from the repo's own `hooks` block, or events are sent twice.
- **Reads of its own files** ([`hooks/allow-own-reads.sh`](../hooks/allow-own-reads.sh)). Approves `Read` of files under the plugin folder, including a `..` path that resolves inside it, never a symlink. A [read block](workflow.md#read-block-covers-the-plugin) still wins.
- **Session worktrees** ([`hooks/allow-own-worktrees.sh`](../hooks/allow-own-worktrees.sh)). Approves Claude Code's `EnterWorktree` into a worktree `devboard worktree add` made: a folder named like a session (`work-`, `plan-`, `serve-`, `review-`, `no-plan-`) right under the session's own checkout's `.devboard/worktrees/`, not a symlink, and listed by `git worktree list`. Any other worktree still prompts.

## Session rules

The plugin adds two rules to every session's context at start, resume, clear and compact ([`rules/AGENTS.md`](../rules/AGENTS.md)), so a repo's `CLAUDE.md` doesn't need them:

- **Links in replies**: URLs bare or as markdown links; every PR or issue mention a `PR #<n>` or `Issue #<n>` link.
- **Commits and PRs**: no Co-Authored-By or Claude-Session trailers, no "Generated with Claude Code" footer.

## Antigravity layout

The plugin folder is also a native Antigravity plugin, for the Antigravity runner; the skills and session rules exist once.

| File | Read by | Notes |
| --- | --- | --- |
| [`.antigravity-plugin/plugin.json`](../.antigravity-plugin/plugin.json) | agy | Plain, with no `$schema`, or agy ignores its skills |
| [`hooks.json`](../hooks.json) (root) | agy | One `devboard` hook running `devboard-hook` on SessionStart, Stop, PreToolUse on `ask_question`, and PostToolUse |
| `rules/AGENTS.md` | agy as the plugin's rules; Claude Code via its SessionStart hook | The [session rules](#session-rules) |
| `.claude-plugin/`, `hooks/hooks.json` | Claude Code | |

agy has no `--plugin-dir`, so devboard copies the folder to a git-ignored cache in the repo and adds it with `--add-dir` ([devboard's Antigravity](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/sessions.md#antigravity)); nothing is installed in your agy config.
