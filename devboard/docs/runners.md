---
type: Reference
title: Runners
description: Read when working on the runner seam, or running sessions in Claude Code or Antigravity.
resource: ../src/runners.ts
tags: [devboard, runners]
---

# Runners

devboard drives an agent harness only through a **runner**, the seam in [`src/runners.ts`](../src/runners.ts), as it reaches issues and PRs through the [tracker and code host](trackers.md).

A runner:

- builds the command for an unattended board session (and the line that means it is ready for the typed prompt), the command `devboard rc` runs, the prompt that starts a plugin skill, and how the bundled plugin is loaded;
- maps [hook events](sessions.md#session-hooks) to [session states](sessions.md#states) and finds a session's Join link;
- says what the board may show for its sessions: its `supports` says whether its sessions have a Join link (and the app it opens), stop on a question, and show a permission prompt;
- runs its own [doctor](cli.md#doctor) checks.

There are two: Claude Code ([`src/runners/claude.ts`](../src/runners/claude.ts)), the default, and [Antigravity](#antigravity). Everything in these docs that names `claude`, Remote Control, or the Claude app is the Claude Code runner's. A profile picks its runners ([Profiles](configuration.md#profiles)), per stage too: `"stages": { "review": "agy" }` keeps Claude Code for planning and coding and hands reviews to Antigravity.

## Antigravity

The `antigravity` runner ([`src/runners/antigravity.ts`](../src/runners/antigravity.ts)) runs Google's Antigravity CLI, `agy`, tested against agy 1.5.30. A profile uses it with a runner of `"type": "antigravity"`, as its `defaultRunner` or for some `stages`, and a repo can pin `runnerArgs.antigravity`. A board session runs, at the repo root:

```bash
env AGY_CLI_DISABLE_AUTO_UPDATE=true agy --mode auto --remote-control \
  --log-file ~/.devboard/logs/<session>.log \
  --settings '{"trustedWorkspaces":["<repo>"]}' \
  --add-dir <repo>/.devboard/agy <runnerArgs.antigravity> <the runner's args>
```

- **Plugin.** agy has no `--plugin-dir`, skips a symlinked plugin, and doesn't read `.agents/plugins.json` from an `--add-dir` folder. So before each launch and `rc`, devboard copies the bundled plugin to `<repo>/.devboard/agy/.agents/plugins/devboard/`, staged beside it and swapped in. The folder holds a `.gitignore` of `*`, so git never shows it, and it is a cache: delete it at any time. Only sessions given `--add-dir` load it, never a plain `agy`. agy runs commands in the workspace folder that sorts first, which is always the repo, since the copy is inside it. `rc` outside a set-up repo runs `agy` without the plugin.
- **Trust.** `--settings` trusts the repo for that session only, so a launch never stops at "Do you trust this folder?", and agy's saved settings are untouched.
- **Mode.** `--mode auto`. Where auto mode isn't available (some business and enterprise accounts), agy says so and falls back; put `"args": ["--mode", "accept-edits"]` on the runner, since the last `--mode` wins. devboard never passes `--dangerously-skip-permissions`.
- **Prompt and Join.** The prompt (`/devboard:p 42`) is typed once the pane shows remote control's `… on another device to take over` line, about 2 s after launch. Join opens `https://antigravity.google.com/r/<id>-v2` in the Antigravity web or mobile app, with the id read from the session's `--log-file`.
- **States.** From [the plugin's Antigravity hooks](sessions.md#session-hooks): no permission state, since a prompting PreToolUse can't be told apart, so the session shows as running; and no end event, since `/exit` fires no hook, so the [reconcile](sessions.md#registry) ends it once its tmux session is gone.
- **Auto-update.** It must be `AGY_CLI_DISABLE_AUTO_UPDATE=true`; agy keeps updating itself with `1`.
