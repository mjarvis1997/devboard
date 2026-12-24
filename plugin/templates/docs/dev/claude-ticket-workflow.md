---
type: Guide
title: Claude ticket workflow
description: How this repo uses the devboard plugin's ticket workflow, and its commit message areas.
tags: [dev, claude, workflow]
---

# Claude ticket workflow

The skills (issue, refine, plan, work, no-plan, serve) and devboard's hooks come from the `devboard` plugin, which comes with devboard ([repo-setup.md](https://github.com/mjarvis1997/devboard/blob/main/plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard)). Its docs cover the [lifecycle](https://github.com/mjarvis1997/devboard/blob/main/plugin/docs/lifecycle.md), [tracker moments](https://github.com/mjarvis1997/devboard/blob/main/plugin/docs/tracker-moments.md), [launching](https://github.com/mjarvis1997/devboard/blob/main/plugin/docs/launching.md), and [guardrails](https://github.com/mjarvis1997/devboard/blob/main/plugin/docs/guardrails.md). The repo settings the skills read are the `workflow` keys of the repo's devboard config: `devboard config workflow` prints them, and `devboard config set workflow.<key> "<value>"` changes one ([repo-setup.md](https://github.com/mjarvis1997/devboard/blob/main/plugin/docs/repo-setup.md#3-the-workflow-settings)). Sessions run as the account in each developer's devboard profile ([Claude + GitHub](/dev/claude-github.md)), and serving uses the [background dev stack](/guides/dev-stack.md).

# Commit messages

Every commit the `work` ticket flow writes has the subject `#<issue>: (<area>) <blurb>`, the default `workflow.commitFormat`.

Areas:

* `<package>`: one per `packages/` folder (`backend`, `frontend`, `shared`).
* `deploy`: `.github/`, `Dockerfile`, and production config.
* `dev`: anything else (`docs/`, `bin/dev/`, `.claude/`, root config).

Derive the area from `git diff --cached --name-only`. `packages/<name>/` gives `<name>`, and the paths above give `deploy` or `dev`. Join several areas with `/` in the order listed.

Examples:

* `#12: (backend) Add the orders table`
* `#12: (backend/frontend) Show orders on the account page`
