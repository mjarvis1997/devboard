---
type: Guide
title: Workflow
description: The skills and stages from ticket to merged PR, launching, guardrails, review, the design step, and limits.
resource: ../skills
tags: [workflow]
---

# Workflow

Claude takes a GitHub issue from filed to "PR ready for review" in two stages, plan and work. The plan is a local file on the planner's machine, read on devboard's plan page; only the work is published, as one PR. devboard ([the board](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/board.md)) shows every issue's stage and live sessions. Repo specifics are in the `workflow` object of its `devboard.json` ([Workflow settings](repo-config.md#workflow-settings)), and the rules every skill shares in [Session conventions](conventions.md).

## Skills

| Skill | Does |
| --- | --- |
| [`/devboard:issue <description>`](../skills/issue/SKILL.md) | Files a small issue: only what was asked |
| [`/devboard:refine <issue>`](../skills/refine/SKILL.md) | Settles the product questions (what, for whom, how big, whether at all), then marks the issue refined, splits it, or closes it; leaves the *how* to the plan |
| [`/p <issue>`](../skills/p/SKILL.md) | Plans ([ticket mode](../skills/p/ticket.md)) |
| [`/devboard:work <issue>`](../skills/work/SKILL.md) | Works the plan ([ticket mode](../skills/work/ticket.md)) |
| [`/devboard:review <issue>`](../skills/review/SKILL.md) | Posts a comment [review](#review) on the ready work PR |
| [`/devboard:serve <issue>`](../skills/serve/SKILL.md) | Runs the branch |
| [`/devboard:no-plan <description>`](../skills/no-plan/SKILL.md) | A truly small edit without issue or plan |
| [`/devboard:design <element and goal>`](../skills/design/SKILL.md) | The [design step](#design-step) |
| [`/devboard:dev-help`](../skills/dev-help/SKILL.md) | Lists the skills; update it when you add or rename one |

Planning is `/p` (qualified `/devboard:p`), since `plan` would lose to Claude Code's built-in `/plan`. Docs, skills and devboard's launcher write the others qualified, since a bare `/<skill>` loses to any other skill of that name.

## Without a ticket

`/p` alone writes a plan to the per-user plan folder (`devboard plan dir`), and `/devboard:work <plan file>` works it in the current checkout, with no board, worktree or PR. `/devboard:no-plan <description>` makes an edit with nothing to decide as a ready PR on `<prefix><slug>`, without `Closes`; anything with an open question goes through `/devboard:issue`.

## Stages

First a ticket, filed by hand or by `/devboard:issue`; a vague one waits in Backlog until `/devboard:refine` settles it.

1. **Launch** a session from the repo root ([Launching](#launching)).
2. **Plan**: `/p <issue>` writes the plan at `devboard plan path <issue>` and replies with the plan page's URLs. Nothing is pushed.
3. **Read the plan** from the card's `plan` link; **Re-plan** to change it, or close the issue as not planned. Alternatives in Decisions are picked when work starts; a visual question is settled earlier by the [design step](#design-step).
4. **Work**: **Work** (the approval) or `/devboard:work <issue>` needs the plan on this machine, or an open work PR to resume. It commits each step on `<prefix><issue>-<slug>`, rebased onto `main` before every push, ticks it ✅ in the plan (the card's step bar), opens a draft PR after the first, and marks it ready at the end.
5. **Try it**: `/devboard:serve <issue>` runs the repo's `up` command in a `serve-<issue>` worktree and replies with the URLs; `/devboard:serve stop` tears it down, and a work push refreshes it. Or use the repo's **Try it** commands.
6. **Review and merge on GitHub**, optionally after `/devboard:review <issue>`. For changes, comment and run `/devboard:work <issue>` again: it turns the PR back to draft, addresses the feedback in new commits, replies on the threads, and marks it ready. Merging is the approval and closes the issue; the plan stays as history. A blocked step leaves the PR draft.

## Where to read what

| Thing | Where |
| --- | --- |
| The plan | devboard's plan page (the card's `plan` link, or the URL `/p` replies with), on the machine that planned it |
| Progress on the work | the step bar on the card and the ✅ checklist on the plan page |
| The branch, running | the URL `/devboard:serve` replies with |
| A design question's directions | the canvas link in the session's question, then wherever the pick was recorded (the rework PR comment, the plan's Decisions, the issue's Decisions) |
| A question or permission prompt | the session, in the terminal or in the Claude app (Remote Control, under Code) |
| Every issue's stage, what waits on you, live sessions, who holds the test DB or dev servers | devboard ([the board](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/board.md)) |

## Launching

Start `claude` at the repo root, or click a stage's button on devboard, which runs the skill in a tmux session. Answer its questions in the terminal or, from another device, the Claude app's Remote Control; Tailscale is optional. The account it acts as is in [Account and main](conventions.md#account-and-main).

Run it in `auto` mode, where a classifier approves routine actions and prompts only beyond the request; never `bypassPermissions` on your own machine, since that mode is meant for containers.

## Guardrails

- **Session identity.** A profile's machine account should be a collaborator whose token reaches only the repo and its project; it cannot approve its own PRs.
- **`main` protection.** A ruleset requiring an approving review on `main`, with an empty bypass list, keeps the bot from merging or pushing `main` ([Repo settings](setup.md#repo-settings)). The skills' "never merge, never push `main`" is convention on top.
- **Plan first.** Work starts only from a plan a human approved by clicking **Work**; the merge approves the work. There is no other sign-off.
- **Worktrees.** Each ticket run has its own [worktree](conventions.md#worktrees), so it never touches the machine's checkout.

## Review

[`/devboard:review <issue>`](../skills/review/SKILL.md) posts one comment review on the issue's ready work PR through `devboard pr review`: inline comments on the diff, and a summary headed `✅ Approved` or `❌ Changes requested` listing every finding under **Blockers** or **Suggestions**. It approves only with no blockers.

- **Comment only.** The author is usually the profile's own account, which GitHub won't let approve or request changes, so the verdict is words and the board's `changes requested` badge stays tied to human reviews.
- **Read only.** It reads the PR in a `review-<issue>` worktree, may run **Verify**, and never commits or pushes.
- **Unattended.** It asks nothing; a question for a person is a blocker. A human follows with **Re-work** or merges.

The board runs reviews with the profile's `stages.review` runner, which may be another harness ([devboard's profiles](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/configuration.md#profiles)). **Review** on your own card starts one, and the profile's `autoReview` starts one when `devboard track work-ready` reaches a running board: `once` on a PR's first ready, `always`, or `off` (the default). A PR marked ready by hand starts nothing.

## Design step

When an open question is how something looks, the [`design`](../skills/design/SKILL.md) skill publishes a private design canvas with two to four directions drawn from the repo's own tokens, asks which to build, and returns the pick and the canvas link. It never edits code. A session that cannot publish artifacts says so and the caller carries on without it. Callers run it unasked whenever the feedback does not already name the fix, and record the pick with the link:

| Caller | When | Pick recorded in |
| --- | --- | --- |
| `work` | rework after review, before code changes | the rework PR comment |
| `p` | before the steps are written | the plan's Decisions |
| `refine` | as one of its question rounds | the refined issue's Decisions |

## Limits

The limits that change how a skill writes commands are in [Session conventions](conventions.md#shell-commands-in-a-worktree).

### Shared dev resources

Worktrees share the machine's ports and any shared database, so two runs testing at once can collide, and a serve stack holds its ports until stopped. A repo with such a resource says in **Verify** how sessions take turns.

### auto mode cannot edit .claude

The classifier treats skill and settings edits as self-modification, so a plan that touches skill files or `.claude/settings.json` must be worked attended, in `acceptEdits` or default mode.

### Read block covers the plugin

With `permissions.blockReadsOutsideWorkingDirectories` on, Claude Code refuses reads of the plugin's skills, docs and templates in every mode, and the plugin's [read-approval hook](install.md#hooks) cannot approve past it.

### Plans live on one machine

The plan folder is per user and outside the checkout, so another dev's board shows a plan-ready card without its plan, and a wiped machine loses its plans. A plain `claude` session outside `auto` mode asks before each plan edit.

### Plain http is not a secure context

`crypto.randomUUID`, the clipboard and service workers need HTTPS (for example Tailscale Serve) when tried from another device. Set devboard's [`remoteUrl`](../../devboard/docs/configuration.md#remoteurl) so printed links use it.
