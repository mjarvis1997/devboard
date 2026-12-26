---
type: Reference
title: Starting and stopping
description: Read when starting the board (devboard start), starting your own session (devboard rc, _rc), or stopping the board (devboard stop).
resource: ../src/rc.ts
tags: [devboard, start, rc]
---

# Starting and stopping

`devboard start` runs a repo's board in the background, `devboard rc` starts your own agent session (and the board if needed), and `devboard stop` stops the board.

Tailscale is optional: with it running, devboard also prints and links a tailnet URL for other devices; without it everything works on localhost. To reach the machine another way, such as over HTTPS through a proxy, set [`remoteUrl`](configuration.md#remoteurl).

## start

From the root of a repo with a [`devboard.json`](configuration.md), committed or per-user:

```bash
# starts the board in tmux, opens it in the browser, and returns once it serves, printing the local and remote URLs
devboard start
```

What it does ([`src/cli.ts`](../src/cli.ts)), in the terminal first, so errors show where you typed:

- **Username**: from `GITHUB_USERNAME` (the claim), falling back to a personal `gh` keyring login if you have one.
- **Profile**: runs as one of your [profiles](configuration.md#profiles): `DEVBOARD_PROFILE`, else your default; refuses to start with none.
  - `secrets: "op"`: the server runs under one `op run --env-file=<envFile>`, so the server's `gh` and every session it launches act as the profile's account without another Touch ID prompt.
  - `secrets: "none"`: Bun loads its `envFile` (if set) as plain values.
- **Page build**: builds the page when run from a source checkout whose `web/dist` is missing or older than its sources.
- **Port**: the `port` in your [settings](configuration.md#settings) (default 20000; `DEVBOARD_PORT` overrides it for one run). Every repo's board uses that one port, so one board runs at a time. When the port is already taken, `start` stops before binding and says by what: another repo's board names its checkout (from the [registry of running boards](server.md#other-boards)), or this checkout's board is already serving.
- **Output**: a bold headline (`devboard for <root> · as <login> · profile "<name>"`), then the URLs in a column, `local` (`http://localhost:20000`) and `remote`, the URL for other devices: [`remoteUrl`](configuration.md#remoteurl) with the port when set, else the tailnet URL (`http://<machine>.<tailnet>.ts.net:20000`) when Tailscale is installed (`tailscale` on `PATH` or the macOS app). Plain http is fine for a dashboard. A dim hint names `devboard stop` and the `tmux attach` command; `rc` and `preview` print the same shape, colored on a terminal ([Output](cli.md#output)).
- **Awake**: runs under `caffeinate -is` when `caffeinate` exists (macOS), keeping the machine awake for the sessions.

Then it runs the server in the repo root, in the background:

- In the detached tmux session `devboard-<prefix>`, the same one [`rc`](#rc) uses; waits up to 2 minutes for it to answer (long enough for op's Touch ID prompt), prints the URLs and returns.
- Exits 1 early if the session ends before the board serves ("the board exited before serving; run devboard start --foreground to see why"), or if `tmux` is not installed.
- The board keeps running after the terminal or SSH connection closes, until [`devboard stop`](#stop); `tmux attach -t devboard-<prefix>` shows its log.
- This checkout's board already serving: says so, prints the URLs and exits 0. Another checkout's board, or anything else, on the port: exits 1 as above.
- `devboard start --foreground` runs the board in the terminal instead, stopped with Ctrl-C, for watching its log or running it under your own supervisor; there an already-serving board of this checkout also exits 1.

Opening the browser ([`src/open.ts`](../src/open.ts)): once it is serving, the board opens in the default browser at its local URL, unless a devboard page on the machine reconnects within a few seconds (so a restart adds no second tab) or the launch came over SSH. SSH is read from the launching shell's environment, so inside tmux it is whoever started that tmux session that counts, not who is attached to it now.

## rc

`devboard rc [--no-devb] [--profile <name>] [claude args…]` (`_rc`) starts your own session ([`src/rc.ts`](../src/rc.ts)). It replaces each repo's own `claude-remote.sh`.

1. **Profile**: the session and the board it starts both run as one of your [profiles](configuration.md#profiles): `--profile`, else `DEVBOARD_PROFILE`, else your default. Nothing in the repo says which account that is; with no profile `rc` refuses to start and says how to create one.
2. **Access**: [checks the token reaches the repo](configuration.md#repo-access).
3. **Board**: brings this repo's board up, unless `--no-devb` or this checkout's board is already serving on the [settings](configuration.md#settings) `port`.
   - A board already serving is left as it is, whichever profile it runs as, and not opened in the browser.
   - When the port holds another checkout's board, or anything else, `rc` stops with the same message as `start`, since the session's hooks would reach the wrong repo's board.
   - Launched [the same way as `start`](#start): `devboard start --foreground` in the detached tmux session `devboard-<prefix>`, outside `<prefix>-*` so the board doesn't adopt it. It keeps running after the session ends, until [`devboard stop`](#stop). `rc` waits up to 2 minutes for it and prints its URLs; a board that can't start or exits before serving is a warning, and `rc` goes on to the session. It opens in the browser the same way.
4. **Session**: runs the profile's default [runner](runners.md), at the repo root:
   - Claude Code: `claude --permission-mode auto --remote-control --plugin-dir <the bundled plugin>` plus the repo's `runnerArgs.claude`, the runner's `args`, and your args. Later args win, so a one-off `--model` or `--effort` beats both pins.
   - Antigravity: the [`agy` command](runners.md#antigravity) without its log file.
   - `secrets: "op"`: under `op run --env-file=<envFile> --no-masking`; `secrets: "none"`: `envFile` loaded as plain values; under `caffeinate -is` when there is one.
   - Exports `DEVBOARD_PORT`, so the session's hooks reach this repo's board, and `DEVBOARD_PROFILE`, so a devboard started from the session runs as the same profile.
   - Always the default runner; the profile's `stages` are for the board's launches.

Outside a set-up repo (`_rc` works from any workspace):

- In a checkout with no `devboard.json`, committed or per-user, or outside a git checkout: the same session with no board, no `DEVBOARD_PORT`, and nothing written to the repo ([Profiles](configuration.md#profiles)).
- With no profiles file either: says what's missing and how to set it up. At a terminal it offers to start `claude --plugin-dir <the bundled plugin> /devboard:setup` at the repo root, as you rather than a profile, since setup changes repo and board settings a profile's token often can't; without a terminal it prints the command.
- A `devboard.json` that exists but is invalid is still an error, not a reason to fall back.

## stop

`devboard stop`, run in the repo's checkout, kills the tmux session `devboard-<prefix>` that `rc` or `devboard start` started and says so ([`src/rc.ts`](../src/rc.ts)).

- No board running: says so.
- Stops only the board: ticket sessions (`<prefix>-<verb>-<issue>`) and the dev servers keep running.
- A board run with `devboard start --foreground` is stopped with Ctrl-C; `stop` leaves it alone, reports it, and exits 1.
- Exits 1, with a warning, when the port still answers 5 seconds after the session was killed.
- When the board on the port is another checkout's, says which and kills nothing, since that board's tmux session may share this repo's name.
