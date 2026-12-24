---
type: Reference
title: Antigravity layout
description: How the plugin folder doubles as a native Antigravity plugin, and which files each harness reads.
resource: ../.antigravity-plugin/plugin.json
tags: [setup, antigravity]
---

# Antigravity layout

The plugin folder is also a native Antigravity plugin, for the Antigravity runner.

| File | Read by | Notes |
| --- | --- | --- |
| [`.antigravity-plugin/plugin.json`](../.antigravity-plugin/plugin.json) | agy | Plain, with no `$schema`, or agy ignores its skills |
| [`hooks.json`](../hooks.json) (root) | agy | Antigravity's format: one `devboard` hook running `devboard-hook` on SessionStart, Stop, PreToolUse on `ask_question`, and PostToolUse |
| `rules/AGENTS.md` | agy (as the plugin's rules); Claude Code via its SessionStart hook | The [session rules](hooks.md#session-rules) |
| `.claude-plugin/`, `hooks/hooks.json` | Claude Code | |

- The skills and session rules exist once.
- agy has no `--plugin-dir`, so for its sessions devboard copies the folder to a git-ignored cache in the repo and adds it with `--add-dir` ([devboard's Antigravity](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/runners.md#antigravity)). Nothing is installed in your agy config.
