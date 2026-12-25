---
name: no-plan
description: Make a truly small, fully specified edit with no GitHub issue and no plan, following the work and serve conventions (worktree, `<prefix><slug>` branch with the configured prefix, rebase, push, PR, optional serve). Refuses anything with open questions about scope or implementation and points to `/devboard:issue` instead. Use when the user runs `/devboard:no-plan <description>` or `/no-plan <description>`, or asks for a quick edit as its own PR without an issue or plan.
---

# Small edit, no plan

`/devboard:no-plan <description>`

For quick edits whose scope and implementation are already obvious, such as moving a label, tweaking copy or styling, or a one-file fix. It runs the [`work`](../work/SKILL.md) ticket flow ([ticket.md](../work/ticket.md)) minus the issue, the plan, and the tracker moments, under the same [Session conventions](../../docs/conventions.md). Run `devboard config workflow` once and use its keys ([Workflow settings](../../docs/repo-config.md#workflow-settings)).

## 1. Gate

Before touching anything, read the code the request points at and decide whether it is truly small:

- one clear change, a handful of files, no schema, API, or dependency change;
- no product question open (what, for whom, how it should look or behave);
- no implementation choice that the user would plausibly want a say in.

If any fails, stop: say in one or two lines what is unsettled and suggest `/devboard:issue <description>`. Do not ask scope questions here or quietly pick an answer; the issue flow exists for that.

## 2. Worktree and branch

Run `devboard branch prefix` on its own and use the printed value as `<prefix>`.

Run `devboard worktree add no-plan-<slug>` on its own, with `<slug>` a short kebab-case name for the change, and enter it as [Worktrees](../../docs/conventions.md#worktrees) describes. From its root:

```bash
git switch -c <prefix><slug>
```

Then run **Worktree setup**; if it fails, stop and report.

## 3. Make the edit

Do what was asked and nothing else. Verify per the repo's **Verify**, and update any doc the change affects; when `docs/index.md` declares `okf_version`, keep the bundle current as [OKF](../../docs/okf.md#keeping-it-current) says.

Commit, usually once, with the subject the repo's **Commit format** gives outside a ticket: by default `(<area>) <blurb>` ([Commit messages](../../docs/conventions.md#commit-messages)).

## 4. Push and open the PR

Rebase onto the latest `main` and push as ticket.md section 5 describes, then open a ready (not draft) PR, with the body in a scratchpad file:

```bash
devboard pr create --head <prefix><slug> --title "<short title>" --body-file <scratchpad>/pr-body.md
```

It prints `id=<pr> url=<url>`. If it exits 3, give the user the branch, title, and body to open it by hand.

Body: one short paragraph on what changed and where, then one line on what was run to verify it. No `Closes` line, since there is no issue.

Then [leave the worktree](../../docs/conventions.md#worktrees), run `devboard worktree remove no-plan-<slug>`, and delete the local branch with `git branch -D <prefix><slug>` so a later `/devboard:serve` can check it out fresh. Never merge and never push `main`.

## 5. Serve and report

If a stack is already serving this branch, refresh it as the `serve` skill's [Refresh a running stack](../serve/SKILL.md#refresh-a-running-stack) describes. If the user asked to serve it, run the [`serve`](../serve/SKILL.md) skill with the branch name. Otherwise end by offering `/devboard:serve <prefix><slug>`.

Reply in a line or two: the PR as a link and, when served, links to the changed page ([Linking the page](../serve/SKILL.md#linking-the-page)).

For review changes later, run `/devboard:no-plan` again naming the PR: reuse its branch in a fresh worktree (`git switch -c <prefix><slug> origin/<prefix><slug>`, with `<prefix>` from `devboard branch prefix`), commit `(<area>) address review: <summary>`, rebase, push, and reply on the threads you addressed, as ticket.md's [Reworking after review](../work/ticket.md#reworking-after-review) describes minus the draft and board steps.
