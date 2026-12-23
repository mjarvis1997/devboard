---
type: Guide
title: Background dev stack
description: bin/dev/dev-stack.sh runs the dev servers in the background, for /devboard:serve and other devices on the tailnet.
resource: ../../bin/dev/dev-stack.sh
tags: [dev, serve, tailnet]
---

# Background dev stack

`bin/dev/dev-stack.sh` runs the same processes as `mprocs` in the background, from whichever checkout it is run in. `/devboard:serve` uses it through `devboard.json`'s `stations.servers` to serve a branch from a `serve-<issue>` worktree, but it is plain dev tooling.

```bash
# stop anything a previous `up` started, start the stack from this checkout, print the URL
bin/dev/dev-stack.sh up

# stop what `up` started; shared services (the database) stay up
bin/dev/dev-stack.sh down
```

* State lives in `${TMPDIR}/<app>-dev-stack/`. That covers the pid files, one log per process, and `servers.lock` (`pid`, `issue`, `branch`, `since`, `root`), which devboard reads to show what is being served.
* Serving is last-one-wins: `up` stops the previous stack first. If one of the stack's ports is held by something it didn't start, such as your own `mprocs`, it refuses without killing anything.

# From another device

This part needs Tailscale; without it the stack works the same on localhost and there is no tailnet URL.

The frontend dev server must listen on all interfaces and accept `.ts.net` hosts (for Vite, `server.host: true` and `allowedHosts: ['.ts.net']` in `vite.config.ts`). Then, with Tailscale on the machine running it and on the device, the app is at `http://<machine>.<tailnet>.ts.net:<app port>`. The first time, macOS may ask to allow incoming connections for `bun`. Anything that needs a secure context (OAuth redirects other than localhost, the clipboard, service workers) works only on the machine running it.
