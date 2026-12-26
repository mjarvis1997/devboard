# Work a ticket

`/devboard:work <issue-number>`

Implements the plan `/p <issue>` wrote to this machine's plan folder. Starting work is the approval: the user clicks **Work** on the card. Everything in [SKILL.md](./SKILL.md) applies; this file adds the worktree, branch, and PR. It ends with an open PR against `main` whose merge approves the work and closes the issue. The flow is in [Workflow](../../docs/workflow.md); the shared rules, in [Session conventions](../../docs/conventions.md). Run `devboard config workflow` once and use its keys ([Workflow settings](../../docs/repo-config.md#workflow-settings)).

## 1. Preconditions

Stop and report if any of these fail; do not work around them.

```bash
command -v devboard
devboard auth
```

Handle a failure, and any `devboard issue …`/`devboard pr …` write that exits 3, as [Preconditions](../../docs/conventions.md#preconditions) says. Push only `<prefix>*` branches, never merge, never push `main` ([Account and main](../../docs/conventions.md#account-and-main)). Run `devboard branch prefix` on its own and use the printed value as `<prefix>`.

`devboard pr find <issue> --open` prints the issue's open work PR as JSON (`number`, `url`, `draft`, `branch`), or nothing; `<pr>` below is its `number`. Run `devboard plan path <issue>` on its own and use the printed path as `<plan>`. Read the whole plan.

- **No file at `<plan>`, and no open work PR**: stop, and say to plan the issue on this machine first (**Plan** or **Re-plan** on the card, or `/p <issue>`).
- **No file at `<plan>`, but a work PR is open**: resume without it, see [Without the plan](#without-the-plan).
- **The plan carries the approach marker** (the line `devboard approach-marker` prints) and its Decisions record no pick: ask which approach and record the pick in Decisions. If the pick is not the approach the steps were written for, say the steps need rewriting and stop, so the user can click **Re-plan**.
- **A work PR already exists**, or the plan has ✅ steps: this is a resume, see [Resuming](#resuming).

Then claim the issue: if it is assigned only to others, stop and ask the user ([Claims](../../docs/conventions.md#claims)). Otherwise fire the moment ([Moments](../../docs/conventions.md#moments)):

```bash
devboard track work-started <issue>
```

## 2. Worktree and environment

Run `devboard worktree add work-<issue>` on its own, named exactly that, and enter it as [Worktrees](../../docs/conventions.md#worktrees) describes. From its root, run the repo's **Worktree setup**; if it fails, stop and report, and don't work around it (for example by rendering secrets yourself). All later steps run inside it; `<plan>` stays outside it.

## 3. Branch

Run `devboard branch work <issue> <issue title>` on its own, then switch to the name it prints:

```bash
git switch -c <prefix><issue>-<slug>
```

If the branch already exists on `origin`, this is a resume: `git fetch origin <prefix><issue>-<slug> && git switch -c <prefix><issue>-<slug> origin/<prefix><issue>-<slug>` instead.

## 4. Work the steps

Work the steps as [SKILL.md](./SKILL.md) describes, and for each step:

- Commit it, one commit per step, with the subject the repo's [**Commit format**](../../docs/conventions.md#commit-messages) gives for the step title. Tick the step ✅ in `<plan>` once its commit is made.
- A step that cannot be finished as planned stays unticked; say what is missing and why in its **Notes** and in the final PR comment.
- Rebase onto the latest `main`, then push (section 5).
- Anything **Verify** says the reviewer must know (such as a schema change pushed on their next start) goes in the PR body.

## 5. Push and open the PR

Every push of the work branch goes on top of the latest `main`, so the PR shows the branch as it will merge:

```bash
git fetch origin main
git rebase origin/main
git push --force-with-lease -u origin <prefix><issue>-<slug>
```

Resolve conflicts in the rebase rather than merging `main` in; if resolving one would change what a step does, stop and ask. If the rebase pulled in new commits, re-run the **Verify** checks for the touched areas before pushing.

After the first step is pushed, open a draft PR, with the body in a scratchpad file so the markdown survives quoting:

```bash
devboard pr create --draft --head <prefix><issue>-<slug> \
  --title "<issue title> (#<issue>)" \
  --body-file <scratchpad>/pr-body.md
```

It prints `id=<pr> url=<url>`. The body is a short summary, never the plan, which stays on the machine:

```markdown
<two to four sentences: what this changes and why>

Closes #<issue>

<anything the reviewer must know up front, e.g. schema pushed, a decision taken, a step that could not be completed as planned; leave out when there is nothing>
```

`Closes #<issue>` links the PR and closes the issue on merge. When later steps make the summary stale, update it with `devboard pr edit <pr> --body-file <scratchpad>/pr-body.md`.

The terminal line per step is `#<issue> step <n>/<total> done: <title>`, plus the PR link on the first. Progress shows on the card from the ticks; no comment goes on the PR per step.

## 6. Finish and stop

When every step is ✅ (or blocked and noted):

1. Run the final checks as [SKILL.md](./SKILL.md) describes.
2. Rebase and push as in section 5, then `devboard pr ready <pr>`, unless a step is blocked.
3. Post a final PR comment (`devboard pr comment <pr> --body-file <file>`) listing the steps, any blocked step and why, and ending with a **Try it** section: **Serve** on the issue's devboard card, then the repo's **Try it** commands, each with its own comment line, in a `bash` block (an optional one, such as reinstalling dependencies, only when this branch needs it; without a **Try it** key, name only **Serve**). Then fire `devboard track work-ready <issue>`, after the comment so an automatic review reads it, unless a step is blocked.
4. Tell the user in one line, `#<issue> ready for review: <PR url>`, with the URL bare, plus any blocked step. If a `serve-<issue>` stack is up, refresh it as the `serve` skill's [Refresh a running stack](../serve/SKILL.md#refresh-a-running-stack) describes and link the changed page ([Linking the page](../serve/SKILL.md#linking-the-page)); otherwise [hand off](../../docs/conventions.md#handing-off) to **Serve**.
5. [Leave the worktree](../../docs/conventions.md#worktrees) and run `devboard worktree remove work-<issue>`.

Then stop. Do not merge and do not touch `main`; the merge closes the issue, and the plan stays on the machine as history.

### Resuming

When a work branch and PR exist, make and enter the worktree as in section 2 (`devboard worktree add` reuses one still there), switch to the remote branch as in section 3, and find the first step without ✅. Review feedback on the PR comes before unfinished steps: address it, reply on the threads you addressed, then carry on. One command reads conversation comments, reviews, and inline comments as JSON with `comments`, `reviews`, and `inline` (each inline comment with its `id`, `path`, `line`, and `inReplyTo` for a reply):

```bash
devboard pr feedback <pr>
```

### Without the plan

A work PR opened from a plan on another machine can be resumed by the PR alone: recreate the worktree from the remote branch and read the PR's body, commits, and feedback. On a ready PR, rework it as below. On a draft, address the feedback, say that the unfinished steps are in the plan on the machine that wrote it, and leave the PR draft with `work-ready` unfired. Never write a plan file here to stand in for the missing one.

### Reworking after review

When the PR is already ready for review (every step ✅), the resume reworks the reviewer's feedback:

1. Turn the PR back to draft with `devboard pr ready <pr> --undo` first, so the board shows it being worked.
2. Address the feedback newer than the last push; a change the user asks for in the session counts too. When feedback is about [look and feel and leaves the answer open](../design/SKILL.md#when-a-caller-runs-it), run the [design step](../design/SKILL.md) before changing code and build the direction it returns; if it cannot publish, go on without it. Feedback that names the fix is just done; feedback that would change the plan's scope needs the user.
3. Commit each distinct fix with the blurb `address review: <summary>` in the repo's **Commit format**, verifying per **Verify**.
4. Rebase and push as in section 5, reply on each inline thread you addressed (`devboard pr reply <pr> <id> --body-file <file>`), and post one PR comment listing what changed, naming any design direction picked with its canvas link (private to its owner unless shared), and ending with the same **Try it** section as in section 6. Leave resolving threads to the reviewer.
5. Finish as in section 6: final checks, `devboard pr ready <pr>`, `devboard track work-ready <issue>`, refresh a running `serve-<issue>` stack, one line `#<issue> review addressed: <PR url>` plus the changed page's links when the stack is up, then leave and remove the worktree.
