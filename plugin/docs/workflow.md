---
type: Guide
title: Claude ticket workflow
description: How Claude takes a GitHub issue from filed to a reviewed PR through a local plan and a work PR, and the guardrails around it.
resource: ../skills
tags: [workflow]
---

# Claude ticket workflow

Claude takes a GitHub issue from filed to "PR ready for review" in two stages, plan and work. The plan is a local file on the planner's laptop, read on devboard's plan page; only the work is published, as one PR. Tailscale is optional: the tailnet URLs below appear only with it running, and everything works on localhost without it. The same skills run from the laptop terminal or from a phone or another device through the Claude app's Remote Control; only how you launch the session differs. Plans and progress are read on devboard, where the plan page renders the markdown and its checklist, and the work on GitHub; the session itself only needs a trigger and short answers. The detailed instructions are the `devboard` plugin's skills: [`issue`](../skills/issue/SKILL.md), [`refine`](../skills/refine/SKILL.md), [`p`](../skills/p/SKILL.md) (planning) (ticket mode: [ticket.md](../skills/p/ticket.md)), [`work`](../skills/work/SKILL.md) (ticket mode: [ticket.md](../skills/work/ticket.md)), [`serve`](../skills/serve/SKILL.md), [`no-plan`](../skills/no-plan/SKILL.md), and [`design`](../skills/design/SKILL.md) (the [design step](#design-step)).

The skills are invoked as `/devboard:<skill>`, except the planning skill, which is named `p` and typed `/p` (its qualified name is `/devboard:p`); the name `plan` would lose to Claude Code's built-in `/plan` (plan mode). A bare `/<skill>` reaches the plugin unless something else already has the name, such as a repo's own skill, so the docs and skills write the others qualified, and devboard's launcher always sends qualified names.

Everything particular to one repo (worktree setup, how to verify, commit areas, how to run a branch) lives in the `workflow` object of that repo's `devboard.json`, committed or per-user, which the skills read with `devboard config workflow`. [repo-setup.md](./repo-setup.md#3-the-workflow-settings) lists the keys and how to install the plugin, and [`/devboard:setup`](../skills/setup/SKILL.md) does that setup in a new repo.

`plan` and `work` also run without a ticket: `/p` alone writes a plan file to the same per-user plan folder (`devboard plan dir`), and `/devboard:work <plan file>` works it in the current checkout. Giving them an issue number is what switches on the board, the worktree, the branch, and the PR flow below.

A truly small edit with nothing to decide (moving a label, a copy tweak) can skip the issue and plan: `/devboard:no-plan <description>` makes it in a worktree on `<prefix><slug>`, opens a ready PR without `Closes`, and serves it on request. Anything with an open scope or implementation question goes through `/devboard:issue` instead.

`/devboard:dev-help` prints a one-screen summary of these skills and the flow. When you add or rename a workflow skill, update that list in [`dev-help`](../skills/dev-help/SKILL.md) too.

## Lifecycle

Before the two stages there is a ticket. File it by hand, or run `/devboard:issue <description>` to turn a short request into a small, well-scoped one: the [`issue`](../skills/issue/SKILL.md) skill files only what was asked and checks in before adding any adjacent scope, so the plan that follows starts tight. A vague ticket waits in Backlog until `/devboard:refine <issue>` settles it: the [`refine`](../skills/refine/SKILL.md) skill questions you until no product question (what, for whom, how big, what's out, whether at all) is open, then rewrites the body with its decisions and marks it refined, splits it, or closes it as not planned. It leaves the *how* to the plan.

1. **Launch** a session from the repo root (see [Launching](#launching)).
2. **Plan**: run `/p <issue>`. Claude fires `plan-started`, writes the plan as one markdown file at `devboard plan path <issue>` (in the `plan` skill format), and fires `plan-ready`. Nothing is pushed and no PR is opened. The session ends with a one-paragraph summary and the plan page's URLs.
3. **Read the plan on devboard.** The card sits in Plan ready with a `plan` link to the plan page, on localhost or over the tailnet. To change it, click **Re-plan** (or run `/p <issue>` again): the session asks what to change, and you answer in the session. When Decisions offers alternatives, the pick is given when work starts; a visual decision is not left for this, since the [design step](#design-step) settles it on a canvas before the plan is written. To drop the idea, close the issue as not planned.
4. **Work**: click **Work**, which is the approval, or run `/devboard:work <issue>`. Claude refuses if there is no plan file for the issue on this laptop and no work PR is open (an open work PR can be resumed or reworked from its review feedback without the plan), and asks for the pick first if the plan offers approaches. It fires `work-started`, works the steps in order on `<prefix><issue>-<slug>`, one commit per step, rebasing onto the latest `main` before every push (force-pushing with lease when the rebase rewrote it), ticks each step ✅ in the local plan file (devboard reads progress from the ticks), opens a draft PR with a short summary after the first step, and marks the PR ready and fires `work-ready` at the end. The session prints one line per step; a question that needs you stops the run until you answer.
5. **Try it**: run `/devboard:serve <issue>`. Claude checks the branch out in a `serve-<issue>` worktree, starts the dev servers in the background with the `up` command from the repo's `devboard.json`, and replies with the URLs: the app on localhost at the laptop, and on the tailnet host from another device. `/devboard:serve stop` tears them down. While a stack is up, a `/devboard:work` run that pushes a fix or review change to that branch refreshes it in place and replies with a link to the page the change is on, so you don't need to re-run serve. Each step's **Verification** section in the plan is written to be checkable this way. (Or check out the branch and run it yourself, with the repo's **Try it** commands.)
6. **Review and merge the work PR on GitHub.** To have Claude change something, leave line comments or request changes and run `/devboard:work <issue>` again: it turns the PR back to draft, addresses the review in new commits (open look-and-feel feedback first gets directions to pick from, in the [design step](#design-step)), replies on the threads, and marks the PR ready again. Merging is the approval. The PR body carries `Closes #<issue>`, so GitHub links the PR to the issue and closes the issue on merge. The plan stays in the plan folder as history, still linked from the done card. Nothing is left to do afterwards; if a step is blocked, the PR stays draft and the step stays unticked until a follow-up run finishes it.

### Tracker moments

The skills never set a board column by name. At named moments they run `devboard track <moment> <issue>`: `filed` (an issue filed by `/devboard:issue`, or a refine split that still needs refining), `refined` (ready to plan), `plan-started` and `plan-ready` (`/p`), `work-started` and `work-ready` (`/devboard:work`). What each does, such as moving the project's Status, commenting, or assigning, is the repo's `tracker` mapping in `devboard.json`, and with no mapping nothing is written ([devboard.md › Tracker](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#tracker)). `/devboard:setup` builds the mapping from the board's own states; this repo's, for example, keeps a Status column in step: `Backlog`, `To Do`, `In Progress` from the start of planning until the work PR is ready, and `In Review` while that PR waits for a human (a ready plan leaves it `In Progress`). devboard doesn't read any of it: an open issue is on the board once it is assigned, and an issue assigned only to another dev shows under Teammates ([devboard.md](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#pipeline-stages)).

The claim is the assignee, not a column. `/p` stops and asks if the issue is assigned to others and not to you, or has an open work PR and the run is not a re-plan; `/devboard:work` asks if it is assigned only to others; `/devboard:refine` refuses once a work PR or a local plan file exists. A failed tracker action is reported in one line and the session carries on: a `move` needs a token with the `project` scope and access to the project.

Where to read what:

| Thing | Where |
| --- | --- |
| The plan | devboard's plan page (the card's `plan` link, or the URL `/p` replies with), on the laptop that planned it |
| Progress on the work | the step bar on the card and the ✅ checklist on the plan page |
| The branch, running | the URL `/devboard:serve` replies with |
| A design question's directions | the canvas link in the session's question, and afterwards wherever the pick was recorded (the rework PR comment, the plan's Decisions, the issue's Decisions) |
| A question or permission prompt from Claude | the session, in the terminal or in the Claude app (Remote Control, listed under Code) |
| Every issue's stage, what is waiting on you, live sessions, who holds the test DB or dev servers | devboard ([devboard.md](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md)) |

### Traces

devboard reads each issue's stage from the assignee, the `<prefix><issue>-<slug>` work branch and its PR (`<prefix>` is the config's `branchPrefix`, `claude/` by default), and the local plan file: whether it exists, its ticks, and the approach marker in its Decisions. The skills write them through the `devboard` helpers (`branch work`, `branch prefix`, `approach-marker`, `plan path`), never by hand, so writer and reader share one formatter, and fire tracker moments with `devboard track`.

## Design step

When the open question is how something looks, the [`design`](../skills/design/SKILL.md) skill answers it with pictures instead of a guess: it publishes a design canvas artifact, private to its owner, with two to four distinct directions drawn as static mockups from the repo's own tokens (colours, type, spacing) in their relevant states, then asks in the session which to build. It returns the pick and the canvas link, and never edits code.

It runs on its own, without asking first, wherever a look-and-feel question is open and the feedback does not already name the fix: in `work`'s rework after review, before code changes; in `p`, before the steps are written; and in `refine`, as one of its question rounds. Each records the pick with the canvas link where it already writes: the rework PR comment, the plan's Decisions, the refined issue's Decisions. It can also be typed, as `/devboard:design <element and goal>`. A session that cannot publish artifacts says so in one line and the calling skill carries on as it would without the step; there is no other output format.

## Commit messages

By default every commit the `work` ticket flow writes has the subject `#<issue>: (<area>) <blurb>`, so `git log` shows which part of the repo it touched. The areas and how to derive them from the staged paths are the repo's **Commit areas**; without that key the subject is `#<issue>: <blurb>`. `/devboard:no-plan` uses `(<area>) <blurb>`, with no issue. A repo whose **Commit format** (`workflow.commitFormat`) states another rule uses that rule instead; its default, which `devboard init` writes, is this convention.

Examples:

- `#144: (backend) Record ui_click events`
- `#149: (backend) address review: use the query builder`

## Launching

Start `claude` at the repo root, or click a stage's button on devboard, which launches the skill in a tmux session (`devboard start`; [devboard.md](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md)). Its sessions are answered in the Claude app like any Remote Control session. Sessions started with `_rc` or from devboard act as the account in your devboard [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#profiles), which may be a machine account; a plain `claude` session also works, with the skills acting through devboard as the account your own `gh` and `git` use, and the skills follow the same "never merge, never push `main`" rules regardless.

### Handing off

A skill that finishes a stage of an issue hands the next stage to devboard instead of naming the next skill, so each stage starts in a clean session. Its last reply runs `devboard link <issue>` and gives the URLs it prints (`local=` and `remote=`, bare and labelled), which open devboard with that issue's card highlighted, and names the card's button for the next stage: **Refine** or **Plan** (once the issue is assigned, which puts it on the board) after `issue`, **Plan** after `refine`, **Work** (which approves the plan) or **Re-plan** after `p`, with the plan page's URLs from `devboard link --plan <issue>`, **Serve** after `work`. If `devboard link` fails (devboard is older than 0.5.0 or not installed), it names the button only. It never suggests running the next skill in the same session.

`auto` mode is what makes an unattended run practical: a classifier approves routine actions and prompts only when something goes beyond the request, and the prompt can be answered in the app. Do not use `bypassPermissions` on a laptop: it is not an isolated machine, and that mode is meant for containers.

## Guardrails

- **Session identity.** Each developer's profile says which account their sessions run as; no repo names one. A machine account should be a collaborator with a token that reaches the repo and its project only, and it cannot approve its own PRs.
- **`main` protection.** Require a PR with an approving review on `main`, with an empty bypass list, so the bot cannot merge or push `main` directly ([`templates/ruleset-main.json`](../templates/ruleset-main.json); [repo-setup.md](./repo-setup.md#5-github-repo-settings)). The skills' "never merge, never push `main`" rules are convention on top of that.
- **Plan first.** Work only starts from a plan a human read and approved by clicking **Work**, so a vague planning run wastes little and the work stage never starts from a raw ticket. The Work click approves the plan and the work PR merge approves the work; neither leaves a record beyond the work starting and the PR merging. There is no separate sign-off step and no message to send afterwards.
- **Worktrees.** Each ticket run happens in a worktree under `.devboard/worktrees/`, made by `devboard worktree add` and removed by `devboard worktree remove` after the push ([devboard.md › Worktrees](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#worktrees)), so it never switches or dirties the laptop's checkout.
- **Permission mode.** `auto` approves routine actions and prompts for anything else. Never `bypassPermissions` on a laptop.

## Limits

- **Shared dev resources.** Worktrees share the laptop's ports and any shared database, so two runs testing at once can collide, and a serve stack holds the app's ports until `/devboard:serve stop`. A repo that has such a resource says in **Verify** how sessions take turns (for example a lock script).
- **`auto` mode cannot edit `.claude/`.** The classifier treats skill and settings edits as self-modification, even for files the same session created. A plan that touches skill files or `.claude/settings.json` must be worked attended, in `acceptEdits` or default mode.
- **Worktree sessions refuse git they can't trace.** In Claude Code, a session inside a worktree it entered with `EnterWorktree` refuses any command that may run git in a form it can't verify stays in that worktree: git inside `$(…)` or backticks, values from shell variables, heredocs, `sh -c` of a computed string, and long multi-line scripts. Run git and helpers like `devboard branch` as plain commands, one value at a time, and use the printed value literally in the next command; put anything longer in a repo script, as **Worktree setup** does ([repo-setup.md](./repo-setup.md#3-add-a-ticket-workflow-section-to-claudemd)).
- **`auto` mode blocks `sed -i` under a read block.** With `permissions.blockReadsOutsideWorkingDirectories` on, Claude Code can't tell which files an in-place `sed`, `perl -i` or similar rewrite touches, so it denies or prompts for it wherever it runs. Make file edits, such as ticking a step ✅, with the Edit tool.
- **A read block covers the plugin's files too.** With `permissions.blockReadsOutsideWorkingDirectories` on, Claude Code refuses reads of the plugin's own skill files, docs, and templates in every mode, and the plugin's hook that approves them ([repo-setup.md](./repo-setup.md#1-the-plugin-comes-with-devboard)) cannot approve past it.
- **Plans live on the planner's laptop.** The plan folder is per user and outside the checkout, so another dev's board shows a plan-ready card without its plan, and a wiped laptop loses unworked and finished plans. Board-launched and `_rc` sessions run in auto mode, which edits plans there without asking; a plain `claude` session in another mode asks before each edit.
- **Plain http on a tailnet is not a secure context.** Features needing `crypto.randomUUID`, the clipboard, or service workers need HTTPS (for example Tailscale Serve) when tried from another device; set devboard's [`remoteUrl`](../../devboard/docs/devboard.md#settings) so the printed links use it.
