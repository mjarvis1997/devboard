---
type: Guide
title: Claude ticket workflow
description: How this repo uses the devboard plugin's ticket workflow, and its commit message areas.
resource: ../../CLAUDE.md
tags: [dev, claude, workflow]
---

# Claude ticket workflow

The skills (issue, refine, design, plan, work, no-plan, serve, scout) and devboard's hooks come from the `devboard` plugin, which comes with devboard ([repo-setup.md](../../plugin/docs/repo-setup.md#1-the-plugin-comes-with-devboard)). Its [workflow.md](../../plugin/docs/workflow.md) covers the lifecycle, board Status, launching, and guardrails. The repo settings the skills read are in the **Ticket workflow** section of [CLAUDE.md](../../CLAUDE.md). Sessions run as the account in each developer's devboard profile ([Claude + GitHub](/dev/claude-github.md)). There are no dev servers to serve; a devboard change is tried with a [branch preview](../../devboard/docs/devboard.md#previewing-a-branch).

# Commit messages

Every commit the `work` ticket flow writes has the subject `#<issue>: (<area>) <blurb>`.

Areas:

* `plugin`: `plugin/`.
* `devboard`: `devboard/`.
* `dev`: anything else (`docs/`, `.claude/`, `.claude-plugin/`, `.github/`, root config).

Derive the area from `git diff --cached --name-only`. `plugin/` gives `plugin`, `devboard/` gives `devboard`, and other paths give `dev`. Join several areas with `/` in the order listed.

Examples:

* `#12: (devboard) Show the served branch on its card`
* `#12: (plugin/devboard) Hand serve off to a devboard button`
