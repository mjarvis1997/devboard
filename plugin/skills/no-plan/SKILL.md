---
name: no-plan
description: Make a truly small, fully specified edit with no GitHub issue and no plan, following the work and serve conventions (worktree, `<prefix><slug>` branch with the configured prefix, rebase, push, PR, optional serve). Refuses anything with open questions about scope or implementation and points to `/devboard:issue` instead. Use when the user runs `/devboard:no-plan <description>` or `/no-plan <description>`, or asks for a quick edit as its own PR without an issue or plan.
---

# Small edit, no plan

`/devboard:no-plan <description>`

For quick edits whose scope and implementation are already obvious, such as moving a label, tweaking copy or styling, or a one-file fix. It runs the [`work`](../work/SKILL.md) ticket flow ([ticket.md](../work/ticket.md)) minus the issue, the plan, and the tracker moments. Repo specifics come from the repo's workflow settings: run `devboard config workflow` once and use its keys ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#3-the-workflow-settings)).

## 1. Gate

Before touching anything, read the code the request points at and decide whether it is truly small:

- one clear change, a handful of files, no schema, API, or dependency change;
- no product question open (what, for whom, how it should look or behave);
- no implementation choice that the user would plausibly want a say in.

If any of these fail, stop. In one or two lines, say what is unsettled and suggest `/devboard:issue <description>` so it goes through issue → refine → plan → work. Do not ask scope questions here or quietly pick an answer; the issue flow exists for that.

## 2. Worktree and branch

Run `devboard branch prefix` on its own and use the printed value, written `<prefix>` below: the config's `branchPrefix`, `claude/` by default (also with no config).

Run `devboard worktree add no-plan-<slug>` on its own, where `<slug>` is a short kebab-case name for the change, then make the printed path the session's working directory for everything after (in Claude Code, `EnterWorktree` with `path` set to it; in a harness without such a tool, `cd` there and run every later command from it). From its root:

```bash
git switch -c <prefix><slug>
```

Then run the repo's **Worktree setup** commands. If they fail, stop and report, as in ticket.md section 2.

## 3. Make the edit

Do what was asked and nothing else. Verify per the repo's **Verify**, and update any doc the change affects. When the repo's docs are an OKF bundle (`docs/index.md` declares `okf_version`; [okf.md](${CLAUDE_PLUGIN_ROOT}/docs/okf.md)), keep each touched page's frontmatter valid, list a new page in its folder's `index.md`, and add a bullet under today's `## YYYY-MM-DD` at the top of `docs/log.md`. If the README has a generated docs tree, run `bun test/okf.ts tree`.

Commit with the subject the repo's **Commit format** gives outside a ticket. Without one, that is `(<area>) <blurb>`: the [Commit messages](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md#commit-messages) convention, with the repo's **Commit areas**, without the `#<issue>:` prefix. Usually one commit.

## 4. Push and open the PR

Rebase onto the latest `main` and push as ticket.md section 5 describes, then open a ready (not draft) PR, writing the body to a scratchpad file first:

```bash
devboard pr create --head <prefix><slug> --title "<short title>" --body-file <scratchpad>/pr-body.md
```

It prints `id=<pr> url=<url>`. If it exits 3, the repo's code host can't open PRs: give the user the branch, title, and body to open it by hand.

Body: one short paragraph on what changed and where, then one line on what was run to verify it. No `Closes` line, since there is no issue.

Then leave the worktree: return to the repo root (in Claude Code, `ExitWorktree` with `action: "keep"`, since it doesn't remove a worktree entered by path), then run `devboard worktree remove no-plan-<slug>`. Delete the local branch with `git branch -D <prefix><slug>`, so a later `/devboard:serve` can check it out fresh; it lives on GitHub. Never merge and never push `main`.

## 5. Serve and report

If a stack is already serving this branch, refresh it as the `serve` skill's [Refresh a running stack](../serve/SKILL.md#refresh-a-running-stack) describes. If the user asked to serve it, run the [`serve`](../serve/SKILL.md) skill with the branch name. Otherwise end by offering `/devboard:serve <prefix><slug>`.

Reply in a line or two: the PR as a link and, when served, links to the page the change is on (see the `serve` skill's [Linking the page](../serve/SKILL.md#linking-the-page)).

For review changes later, run `/devboard:no-plan` again naming the PR: reuse its branch in a fresh worktree (`git switch -c <prefix><slug> origin/<prefix><slug>`, with `<prefix>` from `devboard branch prefix`), commit `(<area>) address review: <summary>`, rebase, push, and reply on the threads you addressed, as ticket.md's [Reworking after review](../work/ticket.md#reworking-after-review) describes minus the draft and board steps.
