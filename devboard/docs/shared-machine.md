---
type: Reference
title: Running on a shared machine
description: "Read when running devboard on a Linux machine that several users share and reach from other devices: each user's install, port, host and remoteUrl, an HTTPS proxy, and what is skipped headless."
resource: ../src/settings.ts
tags: [devboard, settings, linux]
---

# Running on a shared machine

devboard runs in each user's own account on a Linux machine that several people share and reach over SSH and HTTPS. Set it up in this order; each part links the page with the detail.

## Each user's own install

- Every user installs devboard in their own account: `bun add -g @ragtag-dev/devboard` ([install.md](install.md)).
- Each account has its own [`~/.devboard`](profiles.md#devboard), holding profiles, plans, settings, the sessions registry and the registry of running boards, so users never see each other's state.
- `export GITHUB_USERNAME=<login>` and `eval "$(devboard shell)"` go in your shell's rc file (`~/.bashrc` on most Linux).
- Sign Claude Code in once per account; Remote Control (the board's **Join** link) needs that sign-in.

## Port and host

- Each user picks their own [`port`](settings.md#port) in `~/.devboard/settings.json` (default 20000): one the machine lets that account use and no other user's board holds. [Previews](preview.md) take `port + 1`.
- One board runs at a time per user; `start` and `rc` refuse a port another checkout's board holds.
- Set [`host`](settings.md#host) to `127.0.0.1` when the board sits behind a forwarder that holds the same port; on Linux a board on `0.0.0.0` can't bind beside one.

## Serving over HTTPS

- Put the board behind a proxy that listens on the same port and forwards to localhost, for example `tailscale serve --bg --https=<port> http://127.0.0.1:<port>`.
- Set [`remoteUrl`](settings.md#remoteurl) (such as `https://<machine>.<tailnet>.ts.net`) so the links devboard prints use it.
- The board has no login: who can open it is up to the proxy and the network's policy ([server.md](server.md#who-can-reach-it)).

## Headless

- `caffeinate` is used only when it exists, so on Linux it is skipped ([starting.md](starting.md#start)).
- The browser isn't opened when `devboard start` or `rc` was launched over SSH.
- The board keeps running in its tmux session `devboard-<prefix>` after the SSH connection closes, until `devboard stop`.

## Check it

- `devboard doctor` shows the port and where it came from, the preview port, the host, and whether another checkout's board holds the port ([doctor.md](doctor.md)).
- Plans live in the account that wrote them, so plan and work an issue from the same account ([plans.md](plans.md)).
