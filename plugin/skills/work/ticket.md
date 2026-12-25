# Work a ticket

`/devboard:work <issue-number>`

Implements the plan `/p <issue>` wrote to this machine's plan folder. Starting work is the approval: the user clicks **Work** on the card, and nothing records it. Everything in [SKILL.md](./SKILL.md) still applies; this file adds the worktree, branch, and PR around it. It ends with an open PR against `main` whose merge is the approval of the work and closes the issue. It never merges and never pushes `main`.

The full lifecycle and guardrails are in [lifecycle.md](../../docs/workflow.md) and [guardrails.md](../../docs/workflow.md#guardrails). Repo specifics come from the repo's workflow settings: run `devboard config workflow` once and use its keys ([workflow-settings.md](../../docs/repo-config.md#workflow-settings)).

## 1. Preconditions

Stop and report if any of these fail. Do not work around them.

```bash
command -v devboard
devboard auth
```

If `devboard` is not on `PATH`, point at [install.md](../../docs/install.md#the-cli). If `devboard auth` exits 1, report the fix it prints.

Issues and PRs are reached only through `devboard issue …` and `devboard pr …` ([devboard's Issue and PR commands](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/cli.md#issue-and-pr-commands)). When one that writes (`pr create`, `pr ready`, `pr edit`, `pr comment`, `pr reply`) exits 3, the repo's code host can't do it: say so in one line, give the user the text and what to do by hand, and carry on.

A session started with `_rc` or from devboard runs as the account in the user's profile; a plain `claude` session uses the user's own account. Either works. The rules are the same for both: push only `<prefix>*` branches, never merge, never push `main`, even when the account could.

Run `devboard branch prefix` on its own and use the printed value, written `<prefix>` below: the config's `branchPrefix`, `claude/` by default. Every branch and `--head` below is built from it.

`devboard pr find <issue> --open` prints the issue's open work PR as JSON (`number`, `url`, `draft`, `branch`), or nothing when there is none; `<pr>` below is its `number`.

Run `devboard plan path <issue>` on its own and use the printed path, written `<plan>` below. Read the whole plan.

- **No file at `<plan>`, and no open work PR** (`devboard pr find <issue> --open` prints nothing): stop, and say to plan the issue on this machine first (**Plan** or **Re-plan** on the card, or `/p <issue>`). Plans live on the machine that wrote them.
- **No file at `<plan>`, but a work PR is open**: resume without the plan, see [Without the plan](#without-the-plan).
- **The plan carries the approach marker** (the line `devboard approach-marker` prints) and its Decisions record no pick yet: ask which approach before starting, and record the pick in the plan's Decisions. If the pick is not the approach the steps were written for, the steps need rewriting first: say so and stop, so the user can click **Re-plan**.
- **A work PR already exists** (`devboard pr find <issue> --open` prints one, or the plan already has ✅ steps): this is a resume, see section 6.

Then claim the issue. If it is assigned only to others (the `assignees` from `devboard issue view <issue>` are not empty and do not include the login `devboard me` prints), someone else may already be working it: stop and ask the user before going on. Otherwise fire the moment, which runs whatever the repo's `devboard.json` maps to it ([devboard's Tracker](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/trackers.md#tracker)):

```bash
devboard track work-started <issue>
```

If `devboard track` prints a failure, say so in one line and carry on: the tracker is a signal to other devs, not a gate.

## 2. Worktree and environment

Run `devboard worktree add work-<issue>` on its own, named `work-<issue>` exactly: devboard reads its presence as work under way. Then make the printed path the session's working directory for everything after (in Claude Code, `EnterWorktree` with `path` set to it; in a harness without such a tool, `cd` there and run every later command from it). It lives under `.devboard/worktrees/` (ignored by git), detached at `origin/main`, and leaves the user's checkout, branch, and uncommitted changes alone. All later steps run inside it; the plan file stays at `<plan>`, outside it.

From the worktree root, run the repo's **Worktree setup** commands. If they fail, stop and report; do not work around them (for example by rendering secrets yourself).

## 3. Branch

Run `devboard branch work <issue> <issue title>` on its own, then switch to the name it prints:

```bash
git switch -c <prefix><issue>-<slug>
```

If the branch already exists on `origin`, this is a resume: `git fetch origin <prefix><issue>-<slug> && git switch -c <prefix><issue>-<slug> origin/<prefix><issue>-<slug>` instead.

## 4. Work the steps

Work the steps as [SKILL.md](./SKILL.md) describes, with these additions per step:

- Commit the step, one commit per step, with the subject the repo's **Commit format** gives for the step title. Without one, that is `#<issue>: (<area>) <step title>`, with `<area>` from the repo's **Commit areas** (drop `(<area>) ` when it has none; see [Commit messages](../../docs/conventions.md#commit-messages)). Tick the step ✅ in `<plan>` once its commit is made; devboard reads progress from the ticks.
- A step that cannot be finished as planned stays unticked; say what is missing and why in its **Notes** in the plan, and in the final PR comment (section 6).
- Rebase onto the latest `main`, then push (section 5).
- Anything **Verify** says the reviewer must know (such as a schema change pushed on their next start) goes in the PR body.

## 5. Push and open the PR

Every push of the work branch, first or later, goes on top of the latest `main`, so the PR always shows the branch as the reviewer will merge it:

```bash
git fetch origin main
git rebase origin/main
git push --force-with-lease -u origin <prefix><issue>-<slug>
```

Resolve conflicts in the rebase rather than merging `main` in; if resolving one would change what a step does, stop and ask. If the rebase pulled in new commits, re-run the **Verify** checks for the touched areas before pushing. `--force-with-lease` only overwrites the branch if nobody else pushed to it since the last fetch.

After the first step is pushed, open the PR (draft, since more steps follow). Write the body to a scratchpad file first so the markdown survives quoting.

```bash
devboard pr create --draft --head <prefix><issue>-<slug> \
  --title "<issue title> (#<issue>)" \
  --body-file <scratchpad>/pr-body.md
```

It prints `id=<pr> url=<url>`.

The body is a short summary, not the plan: the plan stays on the machine and is never copied to GitHub. PR body shape:

```markdown
<two to four sentences: what this changes and why>

Closes #<issue>

<anything the reviewer must know up front, e.g. schema pushed, a decision taken, a step that could not be completed as planned; leave out when there is nothing>
```

`Closes #<issue>` is what links the PR to the issue and closes it when the PR merges into `main`. Update the summary with `devboard pr edit <pr> --body-file <scratchpad>/pr-body.md` as later steps land if it no longer describes the branch.

The terminal line per step is `#<issue> step <n>/<total> done: <title>`, plus the PR link on the first one. Progress shows on the devboard card and plan page from the ticks; no comment goes on the PR per step.

## 6. Finish and stop

When every step is ✅ (or blocked and noted):

1. Run the final checks as [SKILL.md](./SKILL.md) describes. The plan file stays where it is.
2. Rebase and push as in section 5, then mark the PR ready: `devboard pr ready <pr>`. Leave the PR draft if any step is blocked.
3. Post a final PR comment (`devboard pr comment <pr> --body-file <file>`) listing the steps, any blocked step and why, and how to try the branch. End it with a **Try it** section: **Serve** on the issue's devboard card (localhost or remote URL), then the repo's **Try it** commands for running it on your machine, each with its own comment line, in a `bash` block. Include an optional **Try it** command (such as reinstalling dependencies) only when this branch needs it. Without a **Try it** key, name only **Serve**. Then fire `devboard track work-ready <issue>`, after the comment so an automatic review reads it; leave it unfired if any step is blocked.
4. Tell the user in one line, #<issue> ready for review: <PR url>, with the URL bare so it is clickable, plus any blocked step. Then hand off to devboard as [handing-off.md](../../docs/conventions.md#handing-off) describes: link the issue's card and name **Serve**.
   Before that, if the dev stack is already serving this issue, refresh it to the pushed commit as the `serve` skill's [Refresh a running stack](../serve/SKILL.md#refresh-a-running-stack) describes, and add a link to the page the change is on ([Linking the page](../serve/SKILL.md#linking-the-page)), remote and localhost, instead of naming **Serve**.
5. Leave the worktree: return to the repo root (in Claude Code, `ExitWorktree` with `action: "keep"`, since it doesn't remove a worktree entered by path), then run `devboard worktree remove work-<issue>`. The branch is on GitHub, so the local copy is disposable.

Then stop. Do not merge and do not touch `main`. Merging is the user's approval: it closes the issue via `Closes #<issue>`, and the plan stays on the machine as history, so there is nothing for the session to do afterwards.

### Resuming

If a work branch and PR already exist (section 1), make and enter the worktree as in section 2 (`devboard worktree add` reuses one that is still there) and switch to the remote branch as in section 3, run the **Worktree setup** commands, find the first step without ✅ in `<plan>`, read the PR's review feedback (below) for anything the reviewer asked for since, and continue from there. Review feedback on the PR takes priority over unfinished steps: address it first, reply on the threads you addressed, then carry on.

Review feedback lives in three places: conversation comments, reviews, and inline comments on the diff. One command reads all three, as JSON with `comments`, `reviews`, and `inline` (each inline comment with its `id`, `path`, `line`, and `inReplyTo` when it is a reply):

```bash
devboard pr feedback <pr>
```

### Without the plan

A work PR opened from a plan on another machine can still be resumed here. There are no steps to read or tick, so go by the PR alone: recreate the worktree from the remote branch as above and read the PR's body, commits, and review feedback. On a PR that is ready for review, rework it as the next section describes. On a draft, address the feedback there is, then say which work you cannot see is left, since the unfinished steps are in the plan on the machine that wrote it, and leave the PR draft, with `work-ready` unfired. Never write a plan file here to stand in for the missing one.

### Reworking after review

When the PR is already ready for review (every step ✅), the resume is a rework of the reviewer's feedback:

1. Turn the PR back to draft with `devboard pr ready <pr> --undo` before anything else, so the board shows it as being worked.
2. Address the feedback newer than the last push. A change the user asks for in the session counts as review feedback too. When a piece of feedback, on the PR or given in the session, is about [look and feel and leaves the answer open](../design/SKILL.md#when-a-caller-runs-it), run the [design step](../design/SKILL.md) before changing code and build the direction it returns; the session waits on that question, and the PR is already back in draft. Feedback that already names the fix is just done. If the design step says it cannot publish, address the feedback as you would without it. Feedback that would change the plan's scope needs the user, as in [SKILL.md](./SKILL.md); ask rather than redesign.
3. Commit with the blurb `address review: <summary>` in the repo's **Commit format** (by default `#<issue>: (<area>) address review: <summary>`), one commit per distinct fix, verifying per **Verify**.
4. Rebase and push as in section 5, reply on each inline thread you addressed (`devboard pr reply <pr> <id> --body-file <file>`), and post one PR comment (`devboard pr comment <pr> --body-file <file>`) listing what changed, naming any direction picked in the design step with its canvas link (private to its owner unless they share it), and ending with the same **Try it** section as the final comment in section 6. Leave resolving threads to the reviewer.
5. Finish as in section 6: final checks, `devboard pr ready <pr>`, `devboard track work-ready <issue>`, refresh a running `serve-<issue>` stack, one terminal line `#<issue> review addressed: <PR url>` plus the links to the changed page when the stack is up, then leave and remove the worktree as in section 6.
