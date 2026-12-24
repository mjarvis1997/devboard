---
type: Guide
title: Lifecycle
description: The workflow skills and how they are invoked, the six stages from plan to merged PR, running without a ticket, and where to read each thing.
resource: ../skills
tags: [workflow]
---

# Lifecycle

Claude takes a GitHub issue from filed to "PR ready for review" in two stages, plan and work. The plan is a local file on the planner's machine, read on devboard's plan page; only the work is published, as one PR.

- Tailscale is optional: tailnet URLs appear only with it running; everything works on localhost without it.
- The same skills run from the machine's terminal or from a phone or another device through the Claude app's Remote Control; only the launch differs ([Launching](launching.md)).
- Plans and progress are read on devboard (the plan page renders the markdown and its checklist), the work on GitHub; the session only needs a trigger and short answers.
- Everything particular to one repo lives in the `workflow` object of its `devboard.json`, committed or per-user, read with `devboard config workflow` ([Workflow settings](workflow-settings.md)). [`/devboard:setup`](../skills/setup/SKILL.md) sets a new repo up.

## Skills

| Skill | Typed as | Does |
| --- | --- | --- |
| [`issue`](../skills/issue/SKILL.md) | `/devboard:issue <description>` | Files a small, well-scoped issue: only what was asked, and checks in before adding adjacent scope |
| [`refine`](../skills/refine/SKILL.md) | `/devboard:refine <issue>` | Questions you until no product question (what, for whom, how big, what's out, whether at all) is open; rewrites the body with its decisions and marks it refined, splits it, or closes it as not planned. Leaves the *how* to the plan |
| [`p`](../skills/p/SKILL.md) (ticket mode: [ticket.md](../skills/p/ticket.md)) | `/p <issue>` | Plans |
| [`work`](../skills/work/SKILL.md) (ticket mode: [ticket.md](../skills/work/ticket.md)) | `/devboard:work <issue>` | Works the plan |
| [`review`](../skills/review/SKILL.md) | `/devboard:review <issue>` | Posts a comment review on the ready work PR, started by hand, by the card's **Review** button, or by the profile's `autoReview` ([Review](review.md)) |
| [`serve`](../skills/serve/SKILL.md) | `/devboard:serve <issue>` | Runs the branch |
| [`no-plan`](../skills/no-plan/SKILL.md) | `/devboard:no-plan <description>` | A truly small edit without issue or plan |
| [`design`](../skills/design/SKILL.md) | `/devboard:design <element and goal>` | The [design step](design-step.md) |
| [`dev-help`](../skills/dev-help/SKILL.md) | `/devboard:dev-help` | One-screen summary of the skills and flow. Update its list when you add or rename a workflow skill |

- Skills are typed `/devboard:<skill>`, except planning: `p`, typed `/p` (qualified `/devboard:p`), since `plan` would lose to Claude Code's built-in `/plan`.
- A bare `/<skill>` reaches the plugin unless something else has the name (such as a repo's own skill), so docs and skills write the others qualified, and devboard's launcher always sends qualified names.

## Without a ticket

- `/p` alone writes a plan file to the per-user plan folder (`devboard plan dir`); `/devboard:work <plan file>` works it in the current checkout. An issue number is what switches on the board, worktree, branch, and PR flow.
- `/devboard:no-plan <description>`: an edit with nothing to decide (moving a label, a copy tweak) in a worktree on `<prefix><slug>`, a ready PR without `Closes`, served on request. Anything with an open scope or implementation question goes through `/devboard:issue`.

## Stages

Before them, a ticket: filed by hand or by `/devboard:issue`. A vague ticket waits in Backlog until `/devboard:refine` settles it.

1. **Launch** a session from the repo root ([Launching](launching.md)).
2. **Plan**: `/p <issue>` fires `plan-started`, writes the plan at `devboard plan path <issue>` (`plan` skill format), fires `plan-ready`. Nothing is pushed, no PR. Ends with a one-paragraph summary and the plan page's URLs.
3. **Read the plan on devboard.** The card sits in Plan ready with a `plan` link, on localhost or the tailnet. To change it, **Re-plan** (or `/p <issue>` again) and answer in the session. Alternatives in Decisions are picked when work starts; a visual decision is settled earlier by the [design step](design-step.md). To drop the idea, close the issue as not planned.
4. **Work**: **Work** (the approval) or `/devboard:work <issue>`.
   - Refuses with no plan file on this machine and no open work PR (an open one can be resumed or reworked from its review feedback without the plan); asks for the pick first if the plan offers approaches.
   - Fires `work-started`, works the steps in order on `<prefix><issue>-<slug>`, one commit per step, rebasing onto the latest `main` before every push (force-with-lease when the rebase rewrote it).
   - Ticks each step ✅ in the local plan file (devboard reads progress from the ticks), opens a draft PR with a short summary after the first step, marks it ready and fires `work-ready` at the end.
   - Prints one line per step; a question stops the run until you answer.
5. **Try it**: `/devboard:serve <issue>` checks the branch out in a `serve-<issue>` worktree, starts the servers in the background with the `up` command from `devboard.json`, and replies with the URLs (localhost at the machine, the tailnet host from another device). `/devboard:serve stop` tears them down. While a stack is up, a `/devboard:work` push to that branch refreshes it and links the changed page. Each step's **Verification** is written to be checked this way. Or check the branch out and use the repo's **Try it** commands.
6. **Review and merge on GitHub.** Optionally first `/devboard:review <issue>` (or **Review** on the card, or the profile's `autoReview`) posts a comment review with a verdict ([Review](review.md)). For changes, leave line comments or request changes and run `/devboard:work <issue>` again: it turns the PR back to draft, addresses the review in new commits (open look-and-feel feedback goes through the [design step](design-step.md) first), replies on the threads, and marks it ready. Merging is the approval; `Closes #<issue>` closes the issue. The plan stays in the plan folder as history, linked from the done card. A blocked step leaves the PR draft and the step unticked until a follow-up run.

## Where to read what

| Thing | Where |
| --- | --- |
| The plan | devboard's plan page (the card's `plan` link, or the URL `/p` replies with), on the machine that planned it |
| Progress on the work | the step bar on the card and the ✅ checklist on the plan page |
| The branch, running | the URL `/devboard:serve` replies with |
| A design question's directions | the canvas link in the session's question, then wherever the pick was recorded (the rework PR comment, the plan's Decisions, the issue's Decisions) |
| A question or permission prompt from Claude | the session, in the terminal or in the Claude app (Remote Control, listed under Code) |
| Every issue's stage, what waits on you, live sessions, who holds the test DB or dev servers | devboard ([the board](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/board.md)) |
