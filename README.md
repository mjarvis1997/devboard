# devboard

An opinionated process for taking a GitHub issue to a merged PR with Claude Code sessions, across repos. [Purpose](./docs/purpose.md) says what it is for and what it leaves out. It has two parts, installed together:

- **[The plugin](./plugin/)**, a Claude Code plugin that comes with the package: the ticket-workflow skills (`/devboard:*`) and the hooks that report sessions to the board. Docs are in [plugin/docs/](./plugin/docs/index.md).
- **[The board](./devboard/docs/devboard.md)**, a laptop-local dashboard that shows each issue's stage and launches and monitors the sessions working it.

## Setup

You need [Bun](https://bun.sh) 1.3 or later and [Claude Code](https://claude.com/claude-code). 1Password and Tailscale are optional. devboard runs on macOS and Linux, both tested in CI; Windows support is planned.

### 1. Install devboard

devboard runs on Bun, so install it with `bun`, not `npm`.

1. Install globally. The same command upgrades it later.

   ```bash
   bun add -g @ragtag-dev/devboard
   ```

2. Add the shell helpers to `~/.zshrc`:

   ```bash
   export GITHUB_USERNAME=<your login>
   eval "$(devboard shell)"
   ```

3. Write a [profile](./devboard/docs/devboard.md#profiles) in `~/.devboard/`: the GitHub token your sessions and boards run with. `devboard rc` and `devboard start` refuse to start without one.

`devboard --version` confirms the install. More in [devboard's Install section](./devboard/docs/devboard.md#install).

That is the whole install: the package carries the plugin, and every session `_rc` or the board starts loads it. `/devboard:dev-help` in such a session lists the skills. [repo-setup.md, section 1](./plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard) covers plain `claude` sessions.

### 2. Set up a repo

At the root of the repo the workflow should run in, start a session with `_rc` and run:

```
/devboard:setup
```

It maps the workflow's moments onto the project board's states, suggests the repo's GitHub settings, and writes the devboard config (per-user by default, so nothing is committed for it, or a committed `devboard.json`), and the `CLAUDE.md` sections, shows the diff before committing, and lists the manual steps left. [repo-setup.md](./plugin/docs/repo-setup.md) describes everything it does. A new project can skip this by starting from the [web-db-factory](https://github.com/aambrioso01/web-db-factory) template.

### 3. Run it

From the repo's root:

```bash
# reports anything still missing
devboard doctor
devboard start
```

Then open the dashboard and work tickets through the [ticket workflow](./plugin/docs/workflow.md).

## Working on this repo

This repo uses its own ticket workflow; see [docs/](./docs/index.md). The files `/devboard:setup` copies into a repo (dev-stack and worktree scripts, the OKF docs check), and the rulesets its report suggests, are in [plugin/templates/](./plugin/templates/).

## License

[Apache 2.0](./LICENSE).
