---
type: Reference
title: Previewing a branch
description: Read when trying a devboard change before it is released (bun run preview), or running the board's UI in dev mode.
resource: ../src/cli.ts
tags: [devboard, preview, dev]
---

# Previewing a branch

`bun run preview` runs a branch's devboard from a clone of this repo against a target checkout, to look at a change before it is released.

```bash
# builds the page and serves it on the port after your board's (20001 by default)
bun run --cwd <devboard clone>/devboard preview --root <target checkout>
```

- `--root` defaults to the current directory.
- Reads the target's `devboard.json`, lock dirs, and tmux sessions like your own devboard, but keeps its own sessions file (`~/.devboard/sessions/<owner>/<repo>/preview/`). Hooks still go to your own board's port, so its sessions show only what tmux reports, and it never gets a Join link.
- Runs without `op run` or `caffeinate`, inheriting the profile's env from the shell or session that starts it (with the profile's `secrets: "none"` Bun still loads its `envFile`).
- It is for looking at the change: launch and stop sessions from your own devboard.
- Exits on its own 30 minutes after its last page closes (no open page and no request), so a forgotten preview stops polling GitHub; run it again to bring it back.
- Not listed on [other boards](server.md#other-boards), shows its repo name without a menu, and only prints its URL, without opening the browser.

## UI development

- In `devboard/`, both started from the target repo's checkout so the config is found:
  - `bun run dev:server`: the API on your board port;
  - `bun run dev`: Vite on 4301, proxying `/api` and `/hooks` to `DEVBOARD_PORT`, else 20000.
- With another `port` in your [settings](settings.md), set `DEVBOARD_PORT` for both.
- After changing the page, `bun run build` so `bun run start` serves the new `web/dist`.
