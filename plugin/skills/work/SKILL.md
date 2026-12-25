---
name: work
description: Implement a plan from the per-user plan folder (`devboard plan dir`), step by step, ticking steps ✅ in the plan file. With an issue number it runs the ticket flow instead: checks this machine has the issue's plan, works in a `work-<issue>` worktree on a `<prefix><issue>-<slug>` branch (`claude/` by default), and opens a PR with a short summary that closes the issue on merge. Use when the user runs `/devboard:work <issue-number>` or `/devboard:work <plan file>` (or `/work …`), or asks to implement or work a plan, ticket, or issue.
---

# Work a plan

`/devboard:work <plan file>` or `/devboard:work <issue-number>`

Implements a plan in the [`plan`](../p/SKILL.md) skill format: one markdown file in the per-user plan folder. Read the whole plan before touching code, and apply the `plan` skill's tracking rules throughout. Run `devboard config workflow` once and use its keys ([Workflow settings](../../docs/repo-config.md#workflow-settings)).

## Which mode

- **Issue number** (or "work ticket/issue #N"): the ticket flow. Follow [ticket.md](./ticket.md); the rest of this file is the shared core it builds on.
- **Plan file**: a path, or a file name or slug in the folder `devboard plan dir` prints. Work it in the current checkout, on the current branch. If its Context links an issue (`Issue: [#<n> ...]`) and the user did not say which they want, ask once whether to run the ticket flow for that issue instead.

In local mode, if the current branch is `main`, ask before starting whether to create a branch. Leave commits to the user unless they ask; then make one commit per step with the step title as the message. The plan's ticks are outside the checkout, so never part of a commit.

## Working the steps

Take the steps in order, starting from the first one without ✅ in the plan's Steps checklist. For each step:

1. Re-read the step's section and do the tasks it lists, nothing more. If a step is wrong or impossible as written, do not improvise a different design: finish what can be finished, note the problem in the step's **Notes**, and ask the user if a decision is needed. A change of scope needs the user, not a silent rewrite.
2. Verify per the repo's **Verify**: the narrowest check that covers the change, only when the change can affect it. A step is not done until those checks pass.
3. Update any doc the change affects: a doc that now disagrees with the code is a bug in the step. When `docs/index.md` declares `okf_version`, keep the bundle current as [OKF](../../docs/okf.md#keeping-it-current) says.
4. Tick the step ✅ in the plan's Steps checklist (`- [✅] [3. ...](#step-3)`) with the Edit tool ([Editing files](../../docs/conventions.md#editing-files)).
5. Tell the user one line: `step <n>/<total> done: <title>`. Keep output short; the user may be on a phone.

Do not start the dev servers; serving is `/devboard:serve`. A stack already serving this branch is refreshed after pushing, as the `serve` skill's [Refresh a running stack](../serve/SKILL.md#refresh-a-running-stack) describes, with a link to the page being tried.

## Finishing

When every step is ✅ (or blocked and noted):

1. Run the full relevant checks from **Verify** one last time, for every area the plan touched.
2. Leave the plan file where it is, as history.
3. Report in a line or two: what is done, anything blocked, and how to try it (the repo's **Try it**, or `/devboard:serve` for a device).
