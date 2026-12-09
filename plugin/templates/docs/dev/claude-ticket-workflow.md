---
type: Guide
title: Claude ticket workflow
description: How this repo uses the devboard plugin's ticket workflow, and its commit message areas.
resource: ../../CLAUDE.md
tags: [dev, claude, workflow]
---

# Claude ticket workflow

The skills (issue, refine, plan, work, no-plan, serve, scout) and devboard's hooks come from the `devboard` plugin, which comes with devboard ([repo-setup.md](https://github.com/mjarvis1997/devboard/blob/main/plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard)). Its [workflow.md](https://github.com/mjarvis1997/devboard/blob/main/plugin/docs/workflow.md) covers the lifecycle, board Status, launching, and guardrails. The repo settings the skills read are in the **Ticket workflow** section of [CLAUDE.md](../../CLAUDE.md). Sessions run as the account in each developer's devboard profile ([Claude + GitHub](/dev/claude-github.md)), and serving uses the [background dev stack](/guides/dev-stack.md).

# Commit messages

Every commit the `plan` and `work` ticket flows write has the subject `#<issue>: (<area>) <blurb>`.

Areas:

* `<package>`: one per `packages/` folder (`backend`, `frontend`, `shared`).
* `deploy`: `.github/`, `Dockerfile`, and production config.
* `dev`: anything else outside `plans/` (`docs/`, `bin/dev/`, `.claude/`, root config).
* `plan`: a commit that only touches `plans/`.

Derive the area from `git diff --cached --name-only`. `packages/<name>/` gives `<name>`, and the paths above give `deploy` or `dev`. `plans/` counts only when nothing else is staged. Join several areas with `/` in the order listed, so a step that also ticks `OVERVIEW.md` is labelled by its code.

Examples:

* `#12: (backend) Add the orders table`
* `#12: (backend/frontend) Show orders on the account page`
* `#7: (plan) Order history`
* `#7: (plan) mark plan done`
