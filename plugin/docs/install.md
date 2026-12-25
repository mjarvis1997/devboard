---
type: Reference
title: Install
description: How the plugin reaches a session - the devboard CLI on PATH, the plugin coming with the package, CLAUDE_CODE_PLUGIN_DIRS, the managed-settings fallback, old installed copies, and the shell helpers.
resource: ../../devboard/src/plugin.ts
tags: [setup, install]
---

# Install

The devboard package carries the plugin, so installing devboard is the whole install. `/devboard:setup` sets a repo up; what it writes is in [Setup output](setup-output.md).

## The CLI

- The ticket flows write their GitHub traces (tracker moments, branch names) through the `devboard` CLI, so it must be on `PATH`; the skills stop if it is not. Install: devboard's [Install](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/install.md).
- The dashboard is optional: the skills only need the CLI, and the hooks do nothing when no devboard is listening.
- Each dev, once per machine (once per account on a shared one), adds `eval "$(devboard shell)"` and `export GITHUB_USERNAME=<login>` to `~/.zshrc`, and writes a [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/profiles.md) ([Launching](conventions.md#account-and-main)). That gives `_rc` (a session as the profile, with the repo's board started first), `_devboard`, `_check`, and `_reset` in every repo, so a repo needs no launcher script or aliases. Then `devboard doctor` in the repo shows what is left.

## The plugin

- No `claude plugin install`, no marketplace. Every session `_rc` (`devboard rc`) or the board starts loads it with `claude --plugin-dir <the package's plugin folder>`, so a session runs the skills and hooks of the devboard version on the machine. The skills update when devboard is upgraded; there is no plugin auto-update.
- A plain `claude` session does not load it. For every Claude Code session on the machine (Claude Code 2.1.280 or later), add to `~/.zshrc` (`devboard plugin-dir` prints the folder):

  ```bash
  export CLAUDE_CODE_PLUGIN_DIRS="$(devboard plugin-dir)"
  ```

- The repo's `.claude/settings.json` does not declare the plugin. A copy installed earlier with `claude plugin install` is no longer needed: remove it with the uninstall command `devboard doctor` prints, or both copies load and every hook event is sent twice. `/devboard:setup` removes a repo's old entries.
- `devboard doctor` checks that the package has the plugin, that the repo declares none, and that no installed copy is left.

## Managed settings

Where an organization's managed settings turn off loading a plugin from a folder (`disableSideloadFlags`), install it from this repo's marketplace file: `claude plugin marketplace add mjarvis1997/devboard`, then `claude plugin install devboard@ragtag-dev`. Untested: what Claude Code does with `--plugin-dir` under that setting is not known, and `devboard doctor` will report the installed copy.
