---
type: Guide
title: Workflow
description: The workflow skills and the stages from ticket to merged PR, running without a ticket, launching a session, the guardrails, the review and design steps, and the known limits.
resource: ../skills
tags: [workflow]
---

# Workflow

Claude takes a GitHub issue from filed to "PR ready for review" in two stages, plan and work. The plan is a local file on the planner's machine, read on devboard's plan page; only the work is published, as one PR. Sessions run from the machine's terminal or another device through the Claude app's Remote Control; Tailscale is optional. Repo specifics are in the `workflow` object of its `devboard.json` ([Workflow settings](workflow-settings.md)), and the rules every skill shares in [Session conventions](conventions.md).

## Skills

| Skill | Typed as | Does |
| --- | --- | --- |
| [`issue`](../skills/issue/SKILL.md) | `/devboard:issue <description>` | Files a small issue: only what was asked |
| [`refine`](../skills/refine/SKILL.md) | `/devboard:refine <issue>` | Settles the product questions (what, for whom, how big, whether at all), then marks the issue refined, splits it, or closes it; leaves the *how* to the plan |
| [`p`](../skills/p/SKILL.md) (ticket mode: [ticket.md](../skills/p/ticket.md)) | `/p <issue>` | Plans |
| [`work`](../skills/work/SKILL.md) (ticket mode: [ticket.md](../skills/work/ticket.md)) | `/devboard:work <issue>` | Works the plan |
| [`review`](../skills/review/SKILL.md) | `/devboard:review <issue>` | Posts a comment review on the ready work PR ([Review](#review)) |
| [`serve`](../skills/serve/SKILL.md) | `/devboard:serve <issue>` | Runs the branch |
| [`no-plan`](../skills/no-plan/SKILL.md) | `/devboard:no-plan <description>` | A truly small edit without issue or plan |
| [`design`](../skills/design/SKILL.md) | `/devboard:design <element and goal>` | The [design step](#design-step) |
| [`dev-help`](../skills/dev-help/SKILL.md) | `/devboard:dev-help` | Lists the skills; update it when you add or rename one |

Planning is `/p` (qualified `/devboard:p`), since `plan` would lose to Claude Code's built-in `/plan`. Docs, skills and devboard's launcher write the others qualified, since a bare `/<skill>` loses to any other skill of that name.

## Without a ticket

`/p` alone writes a plan to the per-user plan folder (`devboard plan dir`), and `/devboard:work <plan file>` works it in the current checkout; an issue number is what switches on the board, worktree, branch and PR. `/devboard:no-plan <description>` makes an edit with nothing to decide as a ready PR on `<prefix><slug>`, without `Closes`; anything with an open question goes through `/devboard:issue`.

## Stages

First a ticket, filed by hand or by `/devboard:issue`; a vague one waits in Backlog until `/devboard:refine` settles it.

1. **Launch** a session from the repo root ([Launching](#launching)).
2. **Plan**: `/p <issue>` writes the plan at `devboard plan path <issue>` and replies with the plan page's URLs. Nothing is pushed.
3. **Read the plan** from the card's `plan` link; **Re-plan** to change it, or close the issue as not planned. Alternatives in Decisions are picked when work starts; a visual question is settled earlier by the [design step](#design-step).
4. **Work**: **Work** (the approval) or `/devboard:work <issue>` needs the plan file on this machine, or an open work PR to resume. It works the steps on `<prefix><issue>-<slug>`, one commit each, rebased onto the latest `main` before every push, ticking each ✅ in the plan, opens a draft PR after the first, and marks it ready at the end.
5. **Try it**: `/devboard:serve <issue>` runs the repo's `up` command in a `serve-<issue>` worktree and replies with the URLs; `/devboard:serve stop` tears it down, and a work push refreshes it. Each step's **Verification** is checked this way, or with the repo's **Try it** commands.
6. **Review and merge on GitHub**, optionally after `/devboard:review <issue>`. For changes, comment and run `/devboard:work <issue>` again: it turns the PR back to draft, addresses the feedback in new commits, replies on the threads, and marks it ready. Merging is the approval and closes the issue; the plan stays as history. A blocked step leaves the PR draft.

## Where to read what

| Thing | Where |
| --- | --- |
| The plan and its progress | devboard's plan page and the card's step bar, on the planning machine |
| The branch, running | the URLs `/devboard:serve` replies with |
| A design question's directions | the canvas link in the session's question |
| A question or permission prompt | the session, in the terminal or the Claude app (Remote Control, under Code) |
| Every issue's stage, live sessions, who holds shared resources | devboard ([the board](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/board.md)) |

## Launching

Start `claude` at the repo root, or click a stage's button on devboard, which runs the skill in a tmux session answered in the Claude app. The account it acts as is in [Account and main](conventions.md#account-and-main).

Run it in `auto` mode, where a classifier approves routine actions and prompts only beyond the request; never `bypassPermissions` on your own machine, since that mode is meant for containers.

## Guardrails

- **Session identity.** A profile's machine account should be a collaborator whose token reaches only the repo and its project; it cannot approve its own PRs.
- **`main` protection.** A ruleset requiring an approving review on `main`, with an empty bypass list, keeps the bot from merging or pushing `main` ([Repo settings](repo-settings.md)). The skills' "never merge, never push `main`" is convention on top.
- **Plan first.** Work starts only from a plan a human approved by clicking **Work**; the merge approves the work. There is no other sign-off.
- **Worktrees.** Each ticket run has its own [worktree](conventions.md#worktrees), so it never touches the machine's checkout.

## Review

[`/devboard:review <issue>`](../skills/review/SKILL.md) posts one comment review on the issue's ready work PR through `devboard pr review`: inline comments on the diff, and a summary headed `✅ Approved` or `❌ Changes requested` listing every finding under **Blockers** or **Suggestions**. It approves only with no blockers.

- **Comment only.** The author is usually the profile's own account, which GitHub won't let approve or request changes, so the verdict is words and the board's `changes requested` badge stays tied to human reviews.
- **Read only.** It reads the PR in a `review-<issue>` worktree, may run **Verify**, and never commits or pushes.
- **Unattended.** It asks nothing; a question for a person is a blocker. A human follows with **Re-work** or merges.

The board runs reviews with the profile's `stages.review` runner, which may be another harness such as Antigravity ([devboard's profiles](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/profiles.md)). **Review** on your own Work review card starts one. The profile's `autoReview` starts one when the work skill's `devboard track work-ready` reaches a running board: `once` on a PR's first ready, `always` on every ready, `off` (the default) never. A PR marked ready by hand starts nothing.

## Design step

When an open question is how something looks, the [`design`](../skills/design/SKILL.md) skill publishes a private design canvas with two to four directions drawn from the repo's own tokens, asks which to build, and returns the pick and the canvas link. It never edits code. A session that cannot publish artifacts says so and the caller carries on without it. Callers run it unasked whenever the feedback does not already name the fix, and record the pick with the link:

| Caller | When | Pick recorded in |
| --- | --- | --- |
| `work` | rework after review, before code changes | the rework PR comment |
| `p` | before the steps are written | the plan's Decisions |
| `refine` | as one of its question rounds | the refined issue's Decisions |

## Limits

The two limits that change how a skill writes commands are in [Session conventions](conventions.md#shell-commands-in-a-worktree).

### Shared dev resources

Worktrees share the machine's ports and any shared database, so two runs testing at once can collide, and a serve stack holds its ports until stopped. A repo with such a resource says in **Verify** how sessions take turns.

### auto mode cannot edit .claude

The classifier treats skill and settings edits as self-modification, so a plan that touches skill files or `.claude/settings.json` must be worked attended, in `acceptEdits` or default mode.

### Read block covers the plugin

With `permissions.blockReadsOutsideWorkingDirectories` on, Claude Code refuses reads of the plugin's skills, docs and templates in every mode, and the plugin's [read-approval hook](hooks.md#hooks) cannot approve past it.

### Plans live on one machine

The plan folder is per user and outside the checkout, so another dev's board shows a plan-ready card without its plan, and a wiped machine loses its plans. A plain `claude` session outside `auto` mode asks before each plan edit.

### Plain http is not a secure context

`crypto.randomUUID`, the clipboard and service workers need HTTPS (for example Tailscale Serve) when tried from another device. Set devboard's [`remoteUrl`](../../devboard/docs/settings.md) so printed links use it.
