---
type: Reference
title: Sessions
description: Read when working on the sessions registry and session states, the hooks sessions post to the board, the Join link, or how the board launches a session in tmux.
resource: ../src/sessions.ts
tags: [devboard, sessions, hooks]
---

# Sessions

The server keeps a registry of the sessions it launched, fed by the plugin's [session hooks](#session-hooks) and reconciled with tmux ([`src/sessions.ts`](../src/sessions.ts)).

## Registry

- Keyed by tmux session name; reconciled with `tmux list-sessions` every 3 s.
- Hook requests without `X-Devboard-Verb` or `X-Devboard-Issue` (your own sessions) are ignored.
- A [free session](#free-sessions)'s hooks (`X-Devboard-Verb: session`) update `<prefix>-session-<n>`, which carries no issue (`issue: null`), so it is never tied to issue `n`.
- Saved to `~/.devboard/sessions/<owner>/<repo>/devboard-sessions.json` (under `DEVBOARD_HOME` when set), keyed by the origin like [plans](trackers.md#plans), so a restart keeps each session's last hook state (a finished plan stays `idle`).
- Saved sessions whose tmux session is gone are marked `ended`; a `<prefix>-*` tmux session the file does not know (launched by hand) is adopted as `running`.
- A hook that fires while the server is down is missed until the session's next event.
- Each session records its [runner](runners.md) type (`runner`, from the launch, then from each hook's `X-Devboard-Runner`); the hook events become states through it, and its Join link (`joinUrl`) comes from it too, or stays null for a runner with no Join link.
- Registry files saved by older versions load as Claude Code sessions, with their `remoteUrl` as `joinUrl`.

## Join link

- Each Claude Code session's app URL comes from its transcript (the hook payload's `transcript_path`): Remote Control writes a `bridge_status` line with the `https://claude.ai/code/session_…` URL once it connects, which can be after the session's first entries. On each hook the server reads up to the first 1 MB until it finds it.
- That line is not a documented interface: if a Claude Code update changes it, the Join button just stops appearing.
- An adopted session gets its URL on its next hook.
- The links open the native app: on a computer as `claude://claude.ai/code/session_…`, which the Claude desktop app handles (without it installed, the link does nothing); on a phone as the https URL, which the Claude app claims as a universal link.

## States

| State | Meaning |
| --- | --- |
| `starting` | launched, waiting for its `SessionStart` |
| `running` | working; any hook event other than the ones below returns a session here |
| `waiting` (`permission`) | a permission prompt is showing: answer it in the Claude app or `tmux attach` |
| `waiting` (`question`) | an `AskUserQuestion` is pending: answer it the same way |
| `idle` | the turn finished (`Stop`); see below |
| `ended` | the session exited or its tmux session is gone; listed for 10 minutes |

An `idle` session shows **finished: close it** with a `Close` button once the skill's work shows on GitHub, otherwise **idle: waiting for input** (a session waiting for you to type; a free session always shows this, since it has no skill to finish):

- plan → plan ready or later, i.e. the plan file was written after the session started;
- work → work review or later;
- refine → the issue closed (split or not planned) or changed on GitHub after the session started (body rewritten or questions commented);
- review → as soon as it is idle, since it runs one turn: idle means it has posted its review or given up.

A finished session is left running so you can still read or follow up in it, and closed with one click.

## Session hooks

Every Claude Code session started from a configured repo runs `devboard-hook` ([`bin/devboard-hook.sh`](../bin/devboard-hook.sh)) on its lifecycle events, registered by the `devboard` plugin's [`hooks/hooks.json`](../../plugin/hooks/hooks.json).

- The plugin comes with devboard and is loaded per session with `--plugin-dir` ([install.md](../../plugin/docs/install.md#the-plugin)), so a plain `claude` session sends no events unless `CLAUDE_CODE_PLUGIN_DIRS` is set.
- That file also holds three hooks that are not devboard's: one approves reads of the plugin's own files, one approves entering a session worktree under `.devboard/worktrees/` ([Worktrees](trackers.md#worktrees)), and a `SessionStart` hook prints the plugin's session rules (`rules/AGENTS.md`) into the session's context.
- Each `devboard-hook` entry runs only when `devboard-hook` is on `PATH`.
- The script posts the hook's JSON payload (stdin) to `http://127.0.0.1:<port>/hooks/<Event>`. `<port>` is `DEVBOARD_PORT` (set by the launcher and `devboard rc`), else the `port` in [`~/.devboard/settings.json`](configuration.md#settings) (under `DEVBOARD_HOME` when set; read with `sed`, so no Bun start on every tool call), else 20000.
- Headers, from the session's environment:
  - `X-Devboard-Issue: $DEVBOARD_ISSUE`: the [issue id](trackers.md#issue-ids) the session was launched for; empty for a session you started yourself;
  - `X-Devboard-Verb: $DEVBOARD_VERB`: `plan`, `work`, `serve`, `refine`, or `review`, or `session` for a [free session](#free-sessions), whose `X-Devboard-Issue` is its number; empty for your own sessions;
  - `X-Devboard-Runner: $DEVBOARD_RUNNER`: the [runner](runners.md) type the launcher started the session with; empty for your own sessions, which are read as the session's stored runner, else Claude Code.

Claude Code's events, which the [runner](runners.md) maps to session states:

| Event | Matcher | Meaning for devboard |
| --- | --- | --- |
| `SessionStart` | — | session is running; payload carries `session_id` |
| `PermissionRequest` | — | a permission prompt is showing: waiting on a human |
| `PreToolUse` | `AskUserQuestion` | a question is pending: waiting on a human |
| `PostToolUse` | — | a tool finished: a question was answered or a permission approved, so the session is working again |
| `Stop` | — | the turn finished: the session is idle (or done) |
| `SessionEnd` | — | the session exited |

An [Antigravity](runners.md#antigravity) session runs the same `devboard-hook` from the plugin's root `hooks.json`, in Antigravity's format, with the plugin folder as the hook's working directory, so it relies on the `DEVBOARD_PORT` the launcher and `rc` set. Its payloads are camelCase, and the runner maps `conversationId`, `toolCall.name`, and `transcriptPath` to `session_id`, `tool_name`, and `transcript_path` before reading them:

| Event | Matcher | Meaning for devboard |
| --- | --- | --- |
| `SessionStart` | — | session is running (fires with the first prompt, not at launch) |
| `PreToolUse` | `ask_question` | a question is pending: waiting on a human |
| `PostToolUse` | `*` | a tool finished: the session is working again |
| `Stop` | — | the turn finished (`terminationReason: "NO_TOOL_CALL"`): the session is idle |

- All payloads carry `session_id`, `cwd`, `hook_event_name`, `permission_mode`, and `transcript_path`; the tool events also carry `tool_name`, `SessionStart` carries `source`, and `SessionEnd` carries `reason`.
- The hook is a no-op when no devboard is listening: `curl --max-time 1`, all output discarded, always exit 0.
- It never prints to stdout, because a `PermissionRequest` or `PreToolUse` hook's stdout is read as a decision; the prompt is always shown as normal.
- The hooks run synchronously (not `async`) so devboard receives `PreToolUse` before the matching `PostToolUse`.

## Launching sessions

The server runs [`bin/devboard-launch.sh`](../bin/devboard-launch.sh), which starts a skill in a detached tmux session (needs `tmux`):

```bash
# tmux session <prefix>-plan-42 running /devboard:p 42; also work, serve, refine, and review
bin/dev/devboard-launch.sh plan 42
# kill <prefix>-plan-42
bin/dev/devboard-launch.sh stop plan 42
```

- Each session is named `<prefix>-<verb>-<issue>`; the script refuses to start one that already exists.
- It runs the command of the board's profile's runner for the verb (the one its `stages` maps the verb to, else its default; Claude Code without a profile) in the repo root, with `DEVBOARD_ISSUE`/`DEVBOARD_VERB`/`DEVBOARD_RUNNER`, `GH_TOKEN`, and every variable the profile's `envFile` sets passed in through `tmux -e`.
  - Claude Code: `claude --permission-mode auto --remote-control <name>` (so the app lists it under that name) plus `--plugin-dir <the bundled plugin>`, the config's `runnerArgs.claude` (a repo can pin the model and effort there, shared with `_rc`) and the runner's `args`.
  - Antigravity: the [`agy` command](runners.md#antigravity), with the plugin copy refreshed first.
- The server hands it, as environment:

  | Variable | Value |
  | --- | --- |
  | `DEVBOARD_ROOT`, `DEVBOARD_PREFIX`, `DEVBOARD_ENV_FILE` | the root, prefix, and env file |
  | `DEVBOARD_PORT` | the server's own port, which the session's hooks post to |
  | `DEVBOARD_CMD` | the session's argv, a JSON array |
  | `DEVBOARD_PROMPT` | the skill command, `/devboard:p 42` for Claude Code |
  | `DEVBOARD_READY` | the regex of the pane line that means the harness is ready for it: `^❯` for Claude Code, `on another device to take over` for Antigravity; empty when the prompt is part of the command |
  | `DEVBOARD_RUNNER` | the runner type |

- It expects the profile's env to be loaded already and fails if `GH_TOKEN` is unset rather than calling `op`, because an unattended launch cannot answer Touch ID.
- It waits up to 30 s for a line matching `DEVBOARD_READY`, types the prompt, and returns.

### Free sessions

```bash
# tmux session <prefix>-session-3, with no prompt
bin/dev/devboard-launch.sh session 3
# kill <prefix>-session-3
bin/dev/devboard-launch.sh stop session 3
```

- The board's **New session** starts one: a session at the repo root with no issue, named `<prefix>-session-<n>`, where `n` is the smallest number no tmux session or live registry entry uses. `session` is not an issue verb, so the name never clashes with `<prefix>-<verb>-<issue>`, and the `<prefix>-` name lets the registry adopt it after a restart.
- It is launched like a ticket session (profile env, bundled plugin, `runnerArgs` and the runner's `args`, the `GH_TOKEN` check) with the runner picked by name, `DEVBOARD_VERB=session` and `DEVBOARD_ISSUE=<n>`.
- `DEVBOARD_PROMPT` is empty, so the script returns as soon as tmux starts, without waiting for `DEVBOARD_READY`; only `session` may have an empty prompt.

These are ordinary interactive sessions:

- Claude Code's are listed in the Claude app under Code and Antigravity's open in the Antigravity app, where permission prompts and questions are answered.
- Or `tmux attach -t <prefix>-plan-42` and detach again with `Ctrl-b` then `d`, which leaves the session running (`Ctrl-c` or `/exit` in the pane would end it).
- `tmux kill-session -t <prefix>-plan-42` is the emergency stop.
