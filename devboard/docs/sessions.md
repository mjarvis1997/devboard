---
type: Reference
title: Sessions and runners
description: Read when working on the sessions registry and session states, the hooks sessions post to the board, the Join link, how the board launches a session in tmux, the runner seam, or running sessions in Claude Code or Antigravity.
resource: ../src/sessions.ts
tags: [devboard, sessions, hooks, runners]
---

# Sessions and runners

The server keeps a registry of the sessions it launched, fed by the plugin's [session hooks](#session-hooks) and reconciled with tmux ([`src/sessions.ts`](../src/sessions.ts)).

## Registry

- Keyed by tmux session name; reconciled with `tmux list-sessions` every 3 s.
- Hook requests without `X-Devboard-Verb` or `X-Devboard-Issue` (your own sessions) are ignored.
- A [free session](#free-sessions)'s hooks (`X-Devboard-Verb: session`) update `<prefix>-session-<n>`, which carries no issue (`issue: null`), so it is never tied to issue `n`.
- Saved to `~/.devboard/sessions/<owner>/<repo>/devboard-sessions.json`, keyed by the origin like [plans](trackers.md#plans), so a restart keeps each session's last hook state (a finished plan stays `idle` until the restarted board closes it).
- Saved sessions whose tmux session is gone are marked `ended`; a `<prefix>-*` tmux session the file doesn't know (launched by hand) is adopted as `running`.
- A hook fired while the server is down is missed until the session's next event.
- Each session records its [runner](#runners) type (`runner`, from the launch, then each hook's `X-Devboard-Runner`), which turns hook events into states and gives its Join link (`joinUrl`), null for a runner with none.
- Registry files from older versions load as Claude Code sessions, with their `remoteUrl` as `joinUrl`.

## Join link

- A Claude Code session's app URL comes from its transcript (the hook payload's `transcript_path`): Remote Control writes a `bridge_status` line with the `https://claude.ai/code/session_…` URL once it connects, possibly after the first entries. On each hook the server reads up to the first 1 MB until it finds it.
- That line isn't a documented interface: if a Claude Code update changes it, the Join button just stops appearing.
- An adopted session gets its URL on its next hook.
- Links open the native app: on a computer `claude://claude.ai/code/session_…`, handled by the Claude desktop app (without it, the link does nothing); on a phone the https URL, which the Claude app claims as a universal link.

## States

| State | Meaning |
| --- | --- |
| `starting` | launched, waiting for its `SessionStart` |
| `running` | working; any hook event other than the ones below returns a session here |
| `waiting` (`permission`) | a permission prompt is showing: answer it in the Claude app or `tmux attach` |
| `waiting` (`question`) | an `AskUserQuestion` is pending: answer it the same way |
| `idle` | the turn finished (`Stop`); see below |
| `ended` | the session exited or its tmux session is gone; listed for 10 minutes |

An `idle` session is finished once the skill's work shows on GitHub, and shows **finished: closing** until the board has closed it; else it shows **idle: waiting for input** (waiting for you to type; always so for a free session or a serve, which have no skill to finish). A session is finished when its skill is:

- plan → plan ready or later, i.e. the plan file was written after the session started;
- work → work review or later;
- refine → the issue closed (split or not planned) or changed on GitHub after the session started (body rewritten or questions commented);
- review → as soon as it is idle, since it runs one turn: idle means it posted its review or gave up.

A running board closes a finished session by itself ([`src/finished.ts`](../src/finished.ts)): it ends the Claude process and its tmux session, as Stop does, so the same skill can be launched on the issue again at once. A close that fails is logged and tried again on the next local poll.

## Session hooks

Every Claude Code session started from a configured repo runs `devboard-hook` ([`bin/devboard-hook.sh`](../bin/devboard-hook.sh)) on its lifecycle events, registered by the plugin's [`hooks/hooks.json`](../../plugin/hooks/hooks.json).

- The plugin comes with devboard and is loaded per session with `--plugin-dir` ([install.md](../../plugin/docs/install.md#the-plugin)), so a plain `claude` session sends no events unless `CLAUDE_CODE_PLUGIN_DIRS` is set.
- That file also holds three hooks that aren't devboard's: one approves reads of the plugin's own files, one approves entering a session worktree under `.devboard/worktrees/` ([Worktrees](trackers.md#worktrees)), and a `SessionStart` hook prints the plugin's session rules (`rules/AGENTS.md`) into the session's context.
- Each `devboard-hook` entry runs only when `devboard-hook` is on `PATH`.
- The script posts the hook's JSON payload (stdin) to `http://127.0.0.1:<port>/<DEVBOARD_REPO>/hooks/<Event>`, so it reaches the repo's board on the shared server. `<port>` is `DEVBOARD_PORT` (set by the launcher and `rc`), else the `port` in [`~/.devboard/settings.json`](configuration.md#settings) (read with `sed`, so no Bun start on every tool call), else 20000.
- Without `DEVBOARD_REPO` (a session launched before 0.51, or a runner without it) it posts to `/hooks/<Event>`, and the server picks the joined repo whose checkout holds the payload's `cwd`, worktrees included; a hook no repo holds is dropped ([Several repos](server.md#several-repos)).
- Headers, from the session's environment:
  - `X-Devboard-Issue: $DEVBOARD_ISSUE`: the [issue id](trackers.md#issue-ids) the session was launched for; empty for a session you started yourself;
  - `X-Devboard-Verb: $DEVBOARD_VERB`: `plan`, `work`, `serve`, `refine`, or `review`, or `session` for a [free session](#free-sessions), whose `X-Devboard-Issue` is its number; empty for your own sessions;
  - `X-Devboard-Runner: $DEVBOARD_RUNNER`: the [runner](#runners) type the launcher used; empty for your own sessions, which read as the stored runner, else Claude Code.

Claude Code's events, which the runner maps to session states:

| Event | Matcher | Meaning for devboard |
| --- | --- | --- |
| `SessionStart` | — | session is running; payload carries `session_id` |
| `PermissionRequest` | — | a permission prompt is showing: waiting on a human |
| `PreToolUse` | `AskUserQuestion` | a question is pending: waiting on a human |
| `PostToolUse` | — | a tool finished: a question was answered or a permission approved, so the session is working again |
| `Stop` | — | the turn finished: the session is idle (or done) |
| `SessionEnd` | — | the session exited |

An [Antigravity](#antigravity) session runs the same `devboard-hook` from the plugin's root `hooks.json`, in Antigravity's format, with the plugin folder as working directory, so it relies on the `DEVBOARD_PORT` the launcher and `rc` set. Its payloads are camelCase; the runner maps `conversationId`, `toolCall.name`, and `transcriptPath` to `session_id`, `tool_name`, and `transcript_path` first:

| Event | Matcher | Meaning for devboard |
| --- | --- | --- |
| `SessionStart` | — | session is running (fires with the first prompt, not at launch) |
| `PreToolUse` | `ask_question` | a question is pending: waiting on a human |
| `PostToolUse` | `*` | a tool finished: the session is working again |
| `Stop` | — | the turn finished (`terminationReason: "NO_TOOL_CALL"`): the session is idle |

- All payloads carry `session_id`, `cwd`, `hook_event_name`, `permission_mode`, and `transcript_path`; tool events add `tool_name`, `SessionStart` `source`, and `SessionEnd` `reason`.
- A no-op when no devboard listens: `curl --max-time 1`, output discarded, always exit 0.
- Never prints to stdout, because a `PermissionRequest` or `PreToolUse` hook's stdout is read as a decision; the prompt always shows as normal.
- Synchronous (not `async`), so devboard receives `PreToolUse` before the matching `PostToolUse`.

## Launching sessions

The server runs [`bin/devboard-launch.sh`](../bin/devboard-launch.sh), which starts a skill in a detached tmux session (needs `tmux`):

```bash
# tmux session <prefix>-plan-42 running /devboard:p 42; also work, serve, refine, and review
bin/dev/devboard-launch.sh plan 42
# kill <prefix>-plan-42
bin/dev/devboard-launch.sh stop plan 42
```

- Each session is `<prefix>-<verb>-<issue>`; the script refuses one that already exists.
- It runs the board profile's runner for the verb (the one `stages` maps it to, else the default; Claude Code without a profile) in the repo root, with `DEVBOARD_ISSUE`/`DEVBOARD_VERB`/`DEVBOARD_RUNNER`, `GH_TOKEN`, and every variable the profile's `envFile` sets passed through `tmux -e`.
  - Claude Code: `claude --permission-mode auto --remote-control <name>` (so the app lists it by name) plus `--plugin-dir <the bundled plugin>`, the config's `runnerArgs.claude` (a repo can pin model and effort there, shared with `_rc`), and the runner's `args`.
  - Antigravity: the [`agy` command](#antigravity), with the plugin copy refreshed first.
- The server passes, as environment:

  | Variable | Value |
  | --- | --- |
  | `DEVBOARD_ROOT`, `DEVBOARD_PREFIX`, `DEVBOARD_ENV_FILE` | the root, prefix, and env file |
  | `DEVBOARD_PORT` | the server's own port, which the session's hooks post to |
  | `DEVBOARD_REPO` | the repo's `<owner>/<repo>` (its prefix on the server), which the hooks and `devboard track` post under |
  | `DEVBOARD_CMD` | the session's argv, a JSON array |
  | `DEVBOARD_PROMPT` | the skill command, `/devboard:p 42` for Claude Code |
  | `DEVBOARD_READY` | the regex of the pane line that means the harness is ready for it: `^❯` for Claude Code, `on another device to take over` for Antigravity; empty when the prompt is part of the command |
  | `DEVBOARD_RUNNER` | the runner type |

- It expects the profile's env loaded and fails if `GH_TOKEN` is unset rather than calling `op`, since an unattended launch can't answer Touch ID.
- It waits up to 30 s for a line matching `DEVBOARD_READY`, types the prompt, and returns.

### Free sessions

```bash
# tmux session <prefix>-session-3, with no prompt
bin/dev/devboard-launch.sh session 3
# kill <prefix>-session-3
bin/dev/devboard-launch.sh stop session 3
```

- The board's **New session** starts one at the repo root with no issue, named `<prefix>-session-<n>`, `n` the smallest number no tmux session or live registry entry uses. `session` is no issue verb, so the name never clashes with `<prefix>-<verb>-<issue>`, and the `<prefix>-` name lets the registry adopt it after a restart.
- Launched like a ticket session (profile env, bundled plugin, `runnerArgs` and the runner's `args`, the `GH_TOKEN` check) with the runner picked by name, `DEVBOARD_VERB=session` and `DEVBOARD_ISSUE=<n>`.
- `DEVBOARD_PROMPT` is empty, so the script returns once tmux starts, without waiting for `DEVBOARD_READY`; only `session` may have an empty prompt.

All are ordinary interactive sessions:

- Claude Code's are listed in the Claude app under Code, Antigravity's open in the Antigravity app; permission prompts and questions are answered there.
- Or `tmux attach -t <prefix>-plan-42` and detach with `Ctrl-b` then `d`, leaving it running (`Ctrl-c` or `/exit` in the pane ends it).
- `tmux kill-session -t <prefix>-plan-42` is the emergency stop.

## Runners

devboard drives an agent harness only through a **runner**, the seam in [`src/runners.ts`](../src/runners.ts), as it reaches issues and PRs through the [tracker and code host](trackers.md). A runner:

- builds the command for an unattended board session (and the line meaning it is ready for the typed prompt), the command `rc` runs, the prompt that starts a plugin skill, and how the bundled plugin is loaded;
- maps [hook events](#session-hooks) to [states](#states) and finds the Join link;
- says what the board may show: its `supports` says whether its sessions have a Join link (and the app it opens), stop on a question, and show a permission prompt;
- runs its own [doctor](cli.md#doctor) checks.

There are two: Claude Code ([`src/runners/claude.ts`](../src/runners/claude.ts)), the default, and [Antigravity](#antigravity). Whatever these docs say of `claude`, Remote Control, or the Claude app is the Claude Code runner's. A profile picks its runners ([Profiles](configuration.md#profiles)), per stage too: `"stages": { "review": "agy" }` keeps Claude Code for planning and coding and hands reviews to Antigravity.

### Antigravity

The `antigravity` runner ([`src/runners/antigravity.ts`](../src/runners/antigravity.ts)) runs Google's Antigravity CLI, `agy`, tested against agy 1.5.30. A profile uses it with a runner of `"type": "antigravity"`, as `defaultRunner` or for some `stages`; a repo can pin `runnerArgs.antigravity`. A board session runs, at the repo root:

```bash
env AGY_CLI_DISABLE_AUTO_UPDATE=true agy --mode auto --remote-control \
  --log-file ~/.devboard/logs/<session>.log \
  --settings '{"trustedWorkspaces":["<repo>"]}' \
  --add-dir <repo>/.devboard/agy <runnerArgs.antigravity> <the runner's args>
```

- **Plugin.** agy has no `--plugin-dir`, skips a symlinked plugin, and doesn't read `.agents/plugins.json` from an `--add-dir` folder. So before each launch and `rc`, devboard copies the bundled plugin to `<repo>/.devboard/agy/.agents/plugins/devboard/`, staged beside it and swapped in. The folder holds a `.gitignore` of `*`, so git never shows it; it is a cache, safe to delete. Only sessions given `--add-dir` load it, never a plain `agy`. agy runs commands in the workspace folder that sorts first, always the repo, since the copy is inside it. `rc` outside a set-up repo runs `agy` without the plugin.
- **Trust.** `--settings` trusts the repo for that session only, so a launch never stops at "Do you trust this folder?", and agy's saved settings are untouched.
- **Mode.** `--mode auto`. Where auto mode isn't available (some business and enterprise accounts), agy says so and falls back; put `"args": ["--mode", "accept-edits"]` on the runner, since the last `--mode` wins. devboard never passes `--dangerously-skip-permissions`.
- **Prompt and Join.** The prompt (`/devboard:p 42`) is typed once the pane shows remote control's `… on another device to take over` line, about 2 s after launch. Join opens `https://antigravity.google.com/r/<id>-v2` in the Antigravity web or mobile app, the id read from the session's `--log-file`.
- **States.** From the plugin's Antigravity [hooks](#session-hooks): no permission state, since a prompting PreToolUse can't be told apart, so it shows running; no end event, since `/exit` fires no hook, so the [reconcile](#registry) ends it once its tmux session is gone.
- **Auto-update.** It must be `AGY_CLI_DISABLE_AUTO_UPDATE=true`; agy keeps updating itself with `1`.
