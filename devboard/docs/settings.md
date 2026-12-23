---
type: Reference
title: Settings
description: Read when setting the board's port, its listening address, or the URL other devices reach this machine at (~/.devboard/settings.json).
resource: ../src/settings.ts
tags: [devboard, settings]
---

# Settings

`~/.devboard/settings.json` (under `DEVBOARD_HOME` when that is set) holds your per-user settings ([`src/settings.ts`](../src/settings.ts)); it is optional, and with no file devboard uses the defaults.

Running on a machine several users share: [shared-machine.md](shared-machine.md).

```jsonc
{
  // the scheme and host other devices reach this machine at; default none
  "remoteUrl": "https://box.example.ts.net",
  // the board's port, 1 to 65534; previews run on the next one; default 20000
  "port": 20000,
  // where the board and previews listen: "0.0.0.0" (every address, the default) or "127.0.0.1"
  "host": "0.0.0.0"
}
```

An unknown key, invalid JSON, a `remoteUrl` with a port or path, or a `port` that is not a whole number from 1 to 65534 is an error naming the file, in every command that reads it.

## port

- The board's port, for every repo: `start`, `rc`, `stop`, `link`, `doctor`, the server, and the [session hook](sessions.md#session-hooks) all read it.
- [`devboard preview`](preview.md) runs on `port + 1`.
- `DEVBOARD_PORT` overrides it for one run.
- Per user rather than per repo because it only has to differ between the users of one machine: users of a shared machine each pick their own, and a machine that only allows some ports can pick one of those.
- One board runs at a time until a single server serves every repo; `start` and `rc` refuse a port that another checkout's board holds.

## host

- `127.0.0.1` when the board sits behind a forwarder, such as `tailscale serve --https=<port> http://127.0.0.1:<port>`, that holds the same port on the tailnet address.
- On Linux a board on `0.0.0.0` can't bind beside such a forwarder: the server stops with `port <port> is in use on 0.0.0.0` and names this setting. macOS lets both bind, so a Mac rarely needs it.
- Behind a forwarder every request reaches the board from `127.0.0.1`, so who can open the board is decided by the forwarder and the tailnet policy, not by the server's address check ([server.md](server.md#who-can-reach-it)).
- Only these two values are allowed, since the session hooks always post to `127.0.0.1`.

## remoteUrl

- The address in the links devboard prints for other devices: the `remote` line from `start`, `preview`, and `rc`; `remote=` from `link` and `serving`.
- A scheme (`http` or `https`) and host, no port or path; a trailing `/` is fine.
- devboard appends each board's or dev server's own port: `devboard link 7` prints `remote=https://box.example.ts.net:20000/#7`.
- Set, it replaces the tailnet URL, with or without Tailscale. Unset, `remote` is the tailnet URL over plain http, and absent without Tailscale.
- The proxy behind it is yours to set up: devboard assumes it listens on the same port as each board and dev server and forwards to that port on localhost, for example `tailscale serve --bg --https=20000 http://localhost:20000` for a board on 20000.
- The page's own links (the [repo switcher](board.md) and the served app's link) still use the host the page was opened on.
