# devboard

An opinionated process for taking a GitHub issue to a merged PR with Claude Code sessions, across repos. It ships one fixed method (refine, plan, work, try, review), keeps no state of its own beyond what the skills leave on GitHub, and leaves the approvals to a person: starting work approves the plan, and merging approves the work. [Purpose](./docs/purpose.md) says what it is for and what it leaves out.

It has two parts, installed together as one package:

- **[The plugin](./plugin/)**: the ticket-workflow skills (`/devboard:*`) and the hooks that report sessions to the board.
- **[The board](./devboard/)**: a dashboard on your machine that shows each issue's stage, and launches and monitors the sessions working it.

To get started, follow the [setup guide](./docs/guides/setup.md). devboard runs on macOS and Linux, both tested in CI; Windows support is planned. All the docs start at [docs/index.md](./docs/index.md).

## Docs

Generated from the indexes of `docs/`; regenerate it with `bun plugin/templates/okf/okf.ts tree docs` from the repo root.

<!-- okf-tree: generated from docs/; run `bun test/okf.ts tree` to update -->
```
docs/
├─ guides/                       # Setting devboard up, using it day to day, and what each feature does.
│  ├─ setup.md                   # Install devboard, give it a profile, set up a repo, and start the board for the first time.
│  ├─ github.md                  # Give your sessions their own GitHub account and token, and apply the rulesets and repo settings that keep them off main.
│  ├─ daily-usage.md             # Start and stop the board, start your own session, and take a ticket from Backlog to a merged PR.
│  └─ features.md                # What each part of devboard does, with a link to its reference page.
├─ purpose.md                    # What devboard is for, the principles that define it, and what it deliberately does not do.
└─ dev/                          # How this repo runs the devboard ticket workflow on itself.
   ├─ claude-ticket-workflow.md  # How this repo uses the devboard plugin's ticket workflow, and its commit message areas.
   └─ claude-github.md           # Which GitHub account Claude Code sessions act as in this repo, and what that account needs.
```
<!-- /okf-tree -->

## License

[Apache 2.0](./LICENSE).
