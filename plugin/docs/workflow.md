---
type: Guide
title: Claude ticket workflow
description: How Claude takes a GitHub issue from filed to a reviewed PR through the plan and work stages, and the guardrails around it.
resource: ../skills
tags: [workflow]
---

# Claude ticket workflow

Claude takes a GitHub issue from filed to "PR ready for review" in two stages, plan and work, each published as a PR. Tailscale is optional: the tailnet URLs below appear only with it running, and everything works on localhost without it. The same skills run from the laptop terminal or from a phone or another device through the Claude app's Remote Control; only how you launch the session differs. Plans and progress are read on GitHub, where markdown and checklists render; the session itself only needs a trigger and short answers. The detailed instructions are the `devboard` plugin's skills: [`issue`](../skills/issue/SKILL.md), [`refine`](../skills/refine/SKILL.md), [`p`](../skills/p/SKILL.md) (planning) (ticket mode: [ticket.md](../skills/p/ticket.md)), [`work`](../skills/work/SKILL.md) (ticket mode: [ticket.md](../skills/work/ticket.md)), [`serve`](../skills/serve/SKILL.md), [`no-plan`](../skills/no-plan/SKILL.md), [`design`](../skills/design/SKILL.md) (the [design step](#design-step)), and [`scout`](../skills/scout/SKILL.md), which proposes evidence-backed findings for the Backlog ([scout.md](./scout.md)).

The skills are invoked as `/devboard:<skill>`, except the planning skill, which is named `p` and typed `/p` (its qualified name is `/devboard:p`); the name `plan` would lose to Claude Code's built-in `/plan` (plan mode). A bare `/<skill>` reaches the plugin unless something else already has the name, such as a repo's own skill, so the docs and skills write the others qualified, and devboard's launcher always sends qualified names.

Everything particular to one repo (worktree setup, how to verify, commit areas, how to run a branch) lives in the **Ticket workflow** section of that repo's `CLAUDE.md`; [repo-setup.md](./repo-setup.md) lists the keys and how to install the plugin, and [`/devboard:setup`](../skills/setup/SKILL.md) does that setup in a new repo.

`plan` and `work` also run without a ticket: `/p` alone writes a plan folder locally, and `/devboard:work plans/todo/<folder>` works it in the current checkout. Giving them an issue number is what switches on the worktree, branch, and PR flow below.

A truly small edit with nothing to decide (moving a label, a copy tweak) can skip the issue and plan: `/devboard:no-plan <description>` makes it in a worktree on `claude/<slug>`, opens a ready PR without `Closes`, and serves it on request. Anything with an open scope or implementation question goes through `/devboard:issue` instead.

`/devboard:dev-help` prints a one-screen summary of these skills and the flow. When you add or rename a workflow skill, update that list in [`dev-help`](../skills/dev-help/SKILL.md) too.

## Lifecycle

Before the two stages there is a ticket. File it by hand, or run `/devboard:issue <description>` to turn a short request into a small, well-scoped one: the [`issue`](../skills/issue/SKILL.md) skill files only what was asked and checks in before adding any adjacent scope, so the plan that follows starts tight. A vague ticket waits in Backlog until `/devboard:refine <issue>` settles it: the [`refine`](../skills/refine/SKILL.md) skill questions you until no product question (what, for whom, how big, what's out, whether at all) is open, then rewrites the body with its decisions and moves it to To Do, splits it, or closes it as not planned. It leaves the *how* to the plan.

1. **Launch** a session from the repo root (see [Launching](#launching)).
2. **Plan**: run `/p <issue>`. Claude moves the issue to `In Progress` on the project board, writes a plan folder in the `plan` skill layout, pushes it on `claude/plan-<issue>`, opens a plan PR, posts the overview as a comment on the issue, and moves the issue to `In Review`. The session ends with a one-paragraph summary and links.
3. **Review the plan on GitHub.** Leave line comments or request changes on the plan PR; run `/p <issue>` again to re-plan against that feedback. When Decisions offers alternatives, say which one before merging; a visual decision is not left for this, since the [design step](#design-step) settles it on a canvas before the plan is written. **Merging the plan PR is the approval.** It does not close the issue. To reject the plan instead, close the PR unmerged; devboard then stops the plan session and moves the issue back to `To Do`.
4. **Work**: run `/devboard:work <issue>`. Claude refuses if the plan PR is still open. Otherwise it moves the issue back to `In Progress`, works the steps in order on `claude/<issue>-<slug>`, one commit per step, rebasing onto the latest `main` before every push (force-pushing with lease when the rebase rewrote it), ticks each step ✅ in the plan overview, opens a draft PR after the first step, comments on the PR as each step lands, moves the plan folder to `plans/done/` once every step is done, and marks the PR ready and the issue `In Review` at the end. The session prints one line per step; a question that needs you stops the run until you answer.
5. **Try it**: run `/devboard:serve <issue>`. Claude checks the branch out in a `serve-<issue>` worktree, starts the dev servers in the background with the `up` command from the repo's `devboard.json`, and replies with the URLs: the app on localhost at the laptop, and on the tailnet host from another device. `/devboard:serve stop` tears them down. While a stack is up, a `/devboard:work` run that pushes a fix or review change to that branch refreshes it in place and replies with a link to the page the change is on, so you don't need to re-run serve. Each step's **Verification** section in the plan is written to be checkable this way. (Or check out the branch and run it yourself, with the repo's **Try it** commands.)
6. **Review and merge the work PR on GitHub.** To have Claude change something, leave line comments or request changes and run `/devboard:work <issue>` again: it turns the PR back to draft, addresses the review in new commits (open look-and-feel feedback first gets directions to pick from, in the [design step](#design-step)), replies on the threads, and marks the PR ready again. Merging is the approval. The PR body carries `Closes #<issue>`, so GitHub links the PR to the issue and closes the issue on merge, and the plan folder is already in `plans/done/` on the branch. Nothing is left to do afterwards; if a step is blocked, the PR stays draft and the plan stays in `plans/todo/` until a follow-up run finishes it.

### Project board status

The Status column of the GitHub project named in the repo's `devboard.json` shows who has a ticket, so two devs do not pick up the same one. `Backlog` holds stubs that still need refining; `To Do` means a ticket is ready to plan, and is where devboard offers `Plan`. The skills set it with `devboard status` ([devboard.md](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md)): `In Progress` while a session is planning or working the issue, `In Review` while a plan PR or a ready work PR waits for a human. Between merging the plan PR and running `/devboard:work` the issue stays `In Review`. Before claiming an issue, a session stops and asks if it is already `In Progress` (or, for `/p`, `In Review`) and the run is not a re-plan or resume. Setting it needs a token with the `project` scope and access to the project; if it fails the session says so and carries on.

Where to read what:

| Thing | Where |
| --- | --- |
| The plan | plan PR (`claude/plan-<issue>`) and the overview comment on the issue |
| Progress on the work | the work PR's step comments and the ✅ checklist in the branch's overview |
| The branch, running | the URL `/devboard:serve` replies with |
| A design question's directions | the canvas link in the session's question, and afterwards wherever the pick was recorded (the rework PR comment, the plan's Decisions, the issue's Decisions) |
| A question or permission prompt from Claude | the session, in the terminal or in the Claude app (Remote Control, listed under Code) |
| Every issue's stage, what is waiting on you, live sessions, who holds the test DB or dev servers | devboard ([devboard.md](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md)) |

### Traces

devboard reads each issue's stage from what the skills leave on GitHub: the board Status, the `claude/plan-<issue>` and `claude/<issue>-<slug>` branch names, the approach marker in a plan PR's body, and `Step <n>/<total> done:` comments on a work PR. The skills write all of them through the `devboard` helpers (`status`, `branch`, `approach-marker`, `step`), never by hand, so writer and reader share one formatter.

## Design step

When the open question is how something looks, the [`design`](../skills/design/SKILL.md) skill answers it with pictures instead of a guess: it publishes a design canvas artifact, private to its owner, with two to four distinct directions drawn as static mockups from the repo's own tokens (colours, type, spacing) in their relevant states, then asks in the session which to build. It returns the pick and the canvas link, and never edits code.

It runs on its own, without asking first, wherever a look-and-feel question is open and the feedback does not already name the fix: in `work`'s rework after review, before code changes; in `p`, before the steps are written; and in `refine`, as one of its question rounds. Each records the pick with the canvas link where it already writes: the rework PR comment, the plan's Decisions, the refined issue's Decisions. It can also be typed, as `/devboard:design <element and goal>`. A session that cannot publish artifacts says so in one line and the calling skill carries on as it would without the step; there is no other output format.

## Commit messages

Every commit the `plan` and `work` ticket flows write has the subject `#<issue>: (<area>) <blurb>`, so `git log` shows which part of the repo it touched. The areas and how to derive them from the staged paths are the repo's **Commit areas**; without that key the subject is `#<issue>: <blurb>`. `/devboard:no-plan` uses `(<area>) <blurb>`, with no issue.

Examples:

- `#144: (backend) Record ui_click events`
- `#149: (backend) address review: use the query builder`
- `#148: (plan) Report achievement completion on the admin stats dashboard`
- `#140: (plan) mark plan done`

## Launching

Start `claude` at the repo root, or click a stage's button on devboard, which launches the skill in a tmux session (`devboard start`; [devboard.md](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md)). Its sessions are answered in the Claude app like any Remote Control session. Sessions started with `_rc` or from devboard act as the account in your devboard [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#profiles), which may be a machine account; a plain `claude` session also works, with `gh` and `git` acting as your own account, and the skills follow the same "never merge, never push `main`" rules regardless.

### Handing off

A skill that finishes a stage of an issue hands the next stage to devboard instead of naming the next skill, so each stage starts in a clean session. Its last reply runs `devboard link <issue>` and gives the URLs it prints (`local=` and `tailnet=`, bare and labelled), which open devboard with that issue's card highlighted, and names the card's button for the next stage: **Refine**, or **Ready** then **Plan**, after `issue`, **Plan** after `refine`, **Work** (once the plan PR is merged) or **Re-plan** after `p`, **Serve** after `work`. If `devboard link` fails (devboard is older than 0.5.0 or not installed), it names the button only. It never suggests running the next skill in the same session.

`auto` mode is what makes an unattended run practical: a classifier approves routine actions and prompts only when something goes beyond the request, and the prompt can be answered in the app. Do not use `bypassPermissions` on a laptop: it is not an isolated machine, and that mode is meant for containers.

## Guardrails

- **Session identity.** Each developer's profile says which account their sessions run as; no repo names one. A machine account should be a collaborator with a token that reaches the repo and its project only, and it cannot approve its own PRs.
- **`main` protection.** Require a PR with an approving review on `main`, with an empty bypass list, so the bot cannot merge or push `main` directly ([`templates/ruleset-main.json`](../templates/ruleset-main.json); [repo-setup.md](./repo-setup.md#5-github-repo-settings)). The skills' "never merge, never push `main`" rules are convention on top of that.
- **Plan first.** Work only starts from a plan whose PR a human merged, so a vague planning run wastes little and the work stage never starts from a raw ticket. Approval is always a merge: the plan PR merge approves the plan, the work PR merge approves the work. There is no separate sign-off step and no message to send afterwards.
- **Worktrees.** Each ticket run happens in a Claude Code worktree under `.claude/worktrees/`, so it never switches or dirties the laptop's checkout, and it is removed after the push.
- **Permission mode.** `auto` approves routine actions and prompts for anything else. Never `bypassPermissions` on a laptop.

## Limits

- **Shared dev resources.** Worktrees share the laptop's ports and any shared database, so two runs testing at once can collide, and a serve stack holds the app's ports until `/devboard:serve stop`. A repo that has such a resource says in **Verify** how sessions take turns (for example a lock script).
- **`auto` mode cannot edit `.claude/`.** The classifier treats skill and settings edits as self-modification, even for files the same session created. A plan that touches skill files or `.claude/settings.json` must be worked attended, in `acceptEdits` or default mode.
- **Worktree sessions refuse git they can't trace.** Inside an `EnterWorktree` worktree, Claude Code refuses any command that may run git in a form it can't verify stays in that worktree: git inside `$(…)` or backticks, values from shell variables, heredocs, `sh -c` of a computed string, and long multi-line scripts. Run git and helpers like `devboard branch` as plain commands, one value at a time, and use the printed value literally in the next command; put anything longer in a repo script, as **Worktree setup** does ([repo-setup.md](./repo-setup.md#3-add-a-ticket-workflow-section-to-claudemd)).
- **`auto` mode blocks `sed -i` under a read block.** With `permissions.blockReadsOutsideWorkingDirectories` on, Claude Code can't tell which files an in-place `sed`, `perl -i` or similar rewrite touches, so it denies or prompts for it wherever it runs. Make file edits, such as ticking a step ✅, with the Edit tool.
- **A read block covers the plugin's files too.** With `permissions.blockReadsOutsideWorkingDirectories` on, Claude Code refuses reads of the plugin's own skill files, docs, and templates in every mode, and the plugin's hook that approves them ([repo-setup.md](./repo-setup.md#1-the-plugin-comes-with-devboard)) cannot approve past it.
- **Plain http on a tailnet is not a secure context.** Features needing `crypto.randomUUID`, the clipboard, or service workers need HTTPS (for example Tailscale Serve) when tried from another device.
