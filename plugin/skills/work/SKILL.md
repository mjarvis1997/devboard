---
name: work
description: Implement a plan from the per-user plan folder (`devboard plan dir`), step by step, ticking steps ✅ in the plan file. With an issue number it runs the ticket flow instead: checks this laptop has the issue's plan, works in a `work-<issue>` worktree on a `<prefix><issue>-<slug>` branch (`claude/` by default), and opens a PR with a short summary that closes the issue on merge. Use when the user runs `/devboard:work <issue-number>` or `/devboard:work <plan file>` (or `/work …`), or asks to implement or work a plan, ticket, or issue.
---

# Work a plan

`/devboard:work <plan file>` or `/devboard:work <issue-number>`

Implements a plan written in the [`plan`](../p/SKILL.md) skill format: one markdown file in the per-user plan folder. Read the whole plan before touching code, and apply the `plan` skill's tracking rules throughout. Repo specifics come from the repo's workflow settings: run `devboard config workflow` once and use its keys, or, when it exits 1, the `## Ticket workflow` section of the repo's `CLAUDE.md` ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#3-the-workflow-settings)).

## Which mode

- **Issue number** (or "work ticket/issue #N"): the ticket flow. Follow [ticket.md](./ticket.md); the rest of this file is the shared core it builds on.
- **Plan file**: a path, or a file name or slug in the folder `devboard plan dir` prints. Work it in the current checkout, on the current branch. If its Context links an issue (`Issue: [#<n> ...]`) and the user did not say which they want, ask once whether to run the ticket flow for that issue instead.

In local mode, if the current branch is `main`, ask before starting whether to create a branch. Leave commits to the user unless they ask for them; when they do, make one commit per step with the step title as the message. The plan file is outside the checkout, so its ticks are never part of a commit.

## Working the steps

Take the steps in order, starting from the first one without ✅ in the plan's Steps checklist. For each step:

1. Re-read the step's section. Do the tasks it lists, and nothing that is not in the plan. If a step turns out to be wrong or impossible as written, do not improvise a different design: finish what can be finished, note the problem in the step's **Notes**, and ask the user if a decision is needed. A plan change that alters scope needs the user, not a silent rewrite.
2. Verify per the repo's **Verify**: run the narrowest check that covers the change, and only when the change can affect it. A step is not done until the checks **Verify** requires for what it touched pass.
3. Update any doc the change affects, per the repo's `CLAUDE.md`. The plan was written against the docs, so a doc that now disagrees with the code is a bug in the step. When the repo's docs are an OKF bundle (`docs/index.md` declares `okf_version`; [okf.md](${CLAUDE_PLUGIN_ROOT}/docs/okf.md)), keep each touched page's frontmatter valid, list a new page in its folder's `index.md`, and add a bullet under today's `## YYYY-MM-DD` at the top of `docs/log.md`. If the README has a generated docs tree, run `bun test/okf.ts tree`.
4. Tick the step ✅ in the plan's Steps checklist (`- [✅] [3. ...](#step-3)`) with the Edit tool, not `sed -i` (see [Limits](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md#limits)).
5. Tell the user one line: `step <n>/<total> done: <title>`. Keep terminal output short; the user may be following from a phone over Remote Control.

Do not start the dev servers as part of working a plan; serving a branch is `/devboard:serve`. The exception is a stack already serving this branch: after pushing, refresh it as the `serve` skill's [Refresh a running stack](../serve/SKILL.md#refresh-a-running-stack) describes and link the page being tried.

## Finishing

When every step is ✅ (or blocked and noted):

1. Run the full relevant checks from **Verify** one last time, for every area the plan touched.
2. Leave the plan file where it is; a finished plan stays in the plan folder as history.
3. Report in a line or two: what is done, anything blocked, and how to try it (the repo's **Try it**, or `/devboard:serve` for a device).
