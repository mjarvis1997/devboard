---
type: Reference
title: Upgrading
description: Read when upgrading devboard across a version that needs a change to your config, profiles, or scripts.
resource: ../src/config.ts
tags: [devboard, upgrade]
---

# Upgrading

Versions that need something from you when you upgrade past them:

| Version | Change | What to do |
| --- | --- | --- |
| 0.28 | every `devboard.json` declares its tracker and code host; `project` moves into the tracker | replace `"project": "<board title>"` with `"issues": { "kind": "github", "project": "<board title>" }` and add `"code": { "kind": "github" }` ([configuration.md](configuration.md)). Until then devboard stops with an error that shows the change. |
| 0.31 | `claudeArgs` is gone | in `devboard.json`, replace `"claudeArgs": [...]` with `"runnerArgs": { "claude": [...] }` ([configuration.md](configuration.md)); in a profile in `~/.devboard/profiles.json`, with `"runners": { "claude": { "type": "claude", "args": [...] } }` ([profiles.md](profiles.md)). Until then devboard stops with an error that shows the change. |
| 0.36 | the sessions registry and the registry of running boards moved from the temp folder to `~/.devboard` ([sessions.md](sessions.md), [server.md](server.md#other-boards)) | nothing: the old files are ignored, sessions still in tmux show as `running` until their next hook, and a board still running an older devboard doesn't show in the repo switcher until it is restarted. |
| 0.37 | the URL for other devices that `devboard link`, `serving`, `start`, `preview`, and `rc` print is `remote` (`remote=` / `remote:`), not `tailnet` | a script that reads `tailnet=` must read `remote=`. It holds the tailnet URL as before, or the [`remoteUrl` setting](settings.md) when that is set. |
| 0.38 | the board port moved out of `devboard.json` into your [settings](settings.md) | remove `port` from every `devboard.json`, committed and per-user; to keep that number set `"port"` in `~/.devboard/settings.json` on each machine you use. Until then devboard stops with an error that shows the change. Without a `port` setting, boards move to 20000 and previews to 20001, so bookmarked board URLs change. |
| 0.44 | `start`, `preview`, and `rc` label their URLs `local` and `remote` in a column, without a colon; `devboard config` prints `Config from <path>` (or `Config: GitHub defaults, no devboard.json`) instead of `file=<path>`; `devboard init` prints `Wrote <path>` and a hint instead of the bare path ([Output](cli.md#output)) | a script that reads `remote:`, `file=`, or `init`'s path must read the new lines. `serving` and `link` print `remote=` and `local=` as before |
