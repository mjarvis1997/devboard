# Work a ticket

`/devboard:work <issue-number>`

Implements a plan that `/p <issue>` wrote and a human approved by merging the plan PR. Everything in [SKILL.md](./SKILL.md) still applies; this file adds the worktree, branch, and PR around it. It ends with an open PR against `main` whose merge is the approval: it closes the issue and lands the plan folder already in `plans/done/`. It never merges and never pushes `main`.

The full lifecycle and guardrails are in [workflow.md](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md). Repo specifics come from the **Ticket workflow** section of the repo's `CLAUDE.md` ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md)).

## 1. Preconditions

Stop and report if any of these fail. Do not work around them.

```bash
gh auth status
command -v devboard
```

If `devboard` is not on `PATH`, point at [repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#2-install-devboard).

A session started with `_rc` or from devboard runs as the account in the user's profile; a plain `claude` session uses the user's own account. Either works. The rules are the same for both: push only `claude/*` branches, never merge, never push `main`, even when the account could.

Resolve the plan folder: the folder under `plans/todo/` on `origin/main` whose `OVERVIEW.md` Context section links the issue (`Issue: [#<issue> ...](...)`):

```bash
git fetch origin main
git grep -l "Issue: \[#<issue> " origin/main -- 'plans/todo/*/OVERVIEW.md'
```

Then, with `<plan-branch>` from `devboard branch plan <issue>`:

- **No plan folder on `origin/main`**: stop. If it only exists on an unmerged `<plan-branch>`, the plan is unreviewed (next bullet). Otherwise say to run `/p <issue>` first.
- **Plan PR still open** (`gh pr list --head <plan-branch> --state open`): stop and point at the PR. Merging it is the approval; an open PR means the plan has not been approved.
- **A work PR already exists** (`gh pr list --head 'claude/<issue>-' --state open`, or the overview on that branch already has ✅ steps): this is a resume, see section 6.

Then claim the issue on the project board named in `devboard.json` so other devs can see it is taken. `devboard status <issue>` prints its current Status. `In Review` is expected here (the plan PR left it there). If it is `In Progress` and this is not a resume, someone else may already be working it: stop and ask the user before going on. Otherwise:

```bash
devboard status <issue> "In Progress"
```

If it fails (for example the token lacks the `project` scope), say so in one line and carry on: the status is a signal to other devs, not a gate.

## 2. Worktree and environment

Enter a worktree with the `EnterWorktree` tool, named `work-<issue>`. It lives under `.claude/worktrees/` (gitignored), branches from `origin/main`, and leaves the user's checkout, branch, and uncommitted changes alone. All later steps run inside it.

From the worktree root, run the repo's **Worktree setup** commands. If they fail, stop and report; do not work around them (for example by rendering secrets yourself).

## 3. Branch

Run `devboard branch work <issue> <slug>` on its own, then switch to the name it prints:

```bash
git switch -c claude/<issue>-<slug>
```

`<slug>` is the plan folder's slug (the part after the date), so the branch is `claude/<issue>-<slug>`. If the branch already exists on `origin`, this is a resume: `git fetch origin claude/<issue>-<slug> && git switch -c claude/<issue>-<slug> origin/claude/<issue>-<slug>` instead.

## 4. Work the steps

Work the steps as [SKILL.md](./SKILL.md) describes, with these additions per step:

- Commit the step, one commit per step, message `#<issue>: (<area>) <step title>`, with `<area>` from the repo's **Commit areas** (drop `(<area>) ` when it has none; see [Commit messages](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md#commit-messages)). Commit the `OVERVIEW.md` ✅ with the step it marks, so the branch's overview always matches the code on it.
- A step that cannot be finished as planned stays unchecked; say what is missing and why in that step's PR comment (section 5).
- Rebase onto the latest `main`, then push and report progress (section 5).
- Anything **Verify** says the reviewer must know (such as a schema change pushed on their next start) goes in the PR body.

## 5. Report progress where it renders

Every push of the work branch, first or later, goes on top of the latest `main`, so the PR always shows the branch as the reviewer will merge it:

```bash
git fetch origin main
git rebase origin/main
git push --force-with-lease -u origin claude/<issue>-<slug>
```

Resolve conflicts in the rebase rather than merging `main` in; if resolving one would change what a step does, stop and ask. If the rebase pulled in new commits, re-run the **Verify** checks for the touched areas before pushing. `--force-with-lease` only overwrites the branch if nobody else pushed to it since the last fetch.

After the first step is pushed, open the PR (draft, since more steps follow). Write the body to a scratchpad file first so the markdown survives quoting.

```bash
gh pr create --draft --base main --head claude/<issue>-<slug> \
  --title "<issue title> (#<issue>)" \
  --body-file <scratchpad>/pr-body.md
```

PR body shape:

```markdown
Implements #<issue> following the reviewed plan in [plans/todo/<folder>](https://github.com/<owner>/<repo>/blob/claude/<issue>-<slug>/plans/todo/<folder>/OVERVIEW.md) (plan PR: #<plan pr>).

Closes #<issue>

Steps land as separate commits; the overview checklist on this branch shows which are done (✅). Each step's **Verification** section says how to check it. Once every step is done the plan folder moves to `plans/done/` on this branch, so merging closes the issue and files the plan in one go.

<one paragraph: anything the reviewer must know up front, e.g. schema pushed, a decision taken, a step that could not be completed as planned>
```

`Closes #<issue>` is what links the PR to the issue and closes it when the PR merges into `main`. Get `<owner>/<repo>` from `gh repo view --json nameWithOwner -q .nameWithOwner`.

Then, as each step reaches ✅, push and post a short comment on the PR. Write two to four lines to a scratchpad file, on what changed, what was run to verify it, and anything the reviewer should look at, with a link to the step file on the branch. Then:

```bash
devboard step <pr> <n> <total> "<step title>" < <scratchpad>/step-<n>.md
```

It posts the comment with the first line `Step <n>/<total> done: <step title>`, which devboard reads for step progress, followed by the file's lines.

The terminal line per step is `#<issue> step <n>/<total> done: <title>`, plus the PR link on the first one. Put the detail in the PR comments, not the terminal.

## 6. Finish and stop

When every step is ✅ (or blocked and reported):

1. Run the final checks and move the plan folder as [SKILL.md](./SKILL.md) describes; commit the move as `#<issue>: (plan) mark plan done`.
2. Rebase and push as in section 5, then mark the PR ready: `gh pr ready <pr>`, and move the issue to `In Review` with `devboard status <issue> "In Review"`. Leave the PR draft and the issue `In Progress` if any step is blocked, and say so in a final comment.
3. Post a final PR comment listing the steps and how to try the branch. End it with a **Try it** section: **Serve** on the issue's devboard card (localhost or tailnet URL), then the repo's **Try it** commands for running it on the laptop, each with its own comment line, in a `bash` block. Include an optional **Try it** command (such as reinstalling dependencies) only when this branch needs it. Without a **Try it** key, name only **Serve**.
4. Tell the user in one line, #<issue> ready for review: <PR url>, with the URL bare so it is clickable, plus any blocked step. Then hand off to devboard as [workflow.md](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md#handing-off) describes: link the issue's card and name **Serve**.
   Before that, if the dev stack is already serving this issue, refresh it to the pushed commit as the `serve` skill's [Refresh a running stack](../serve/SKILL.md#refresh-a-running-stack) describes, and add a link to the page the change is on ([Linking the page](../serve/SKILL.md#linking-the-page)), tailnet and localhost, instead of naming **Serve**.
5. Leave the worktree with `ExitWorktree` using `action: "remove"`. The branch is on GitHub, so the local copy is disposable; the tool will ask for `discard_changes: true` because the commits are not on `main`, and that is expected.

Then stop. Do not merge and do not touch `main`. Merging is the user's approval: it closes the issue via `Closes #<issue>` and lands the plan in `plans/done/`, so there is nothing for the session to do afterwards.

### Resuming

If a work branch and PR already exist (section 1), recreate the worktree from the remote branch, run the **Worktree setup** commands, read the overview on that branch to find the first step without ✅, read the PR's review feedback (below) for anything the reviewer asked for since, and continue from there. Review feedback on the PR takes priority over unfinished steps: address it first, reply on the threads you addressed, then carry on.

Review feedback lives in three places, and `gh pr view --comments` misses the inline ones, so read all three:

```bash
gh pr view <pr> --comments
gh api 'repos/{owner}/{repo}/pulls/<pr>/reviews'
gh api 'repos/{owner}/{repo}/pulls/<pr>/comments'
```

### Reworking after review

When the PR is already ready for review (every step ✅, plan folder in `plans/done/`), the resume is a rework of the reviewer's feedback:

1. Turn the PR back to draft with `gh pr ready <pr> --undo` before anything else, so the board shows it as being worked.
2. Address the feedback newer than the last push. A change the user asks for in the session counts as review feedback too. When a piece of feedback, on the PR or given in the session, is about [look and feel and leaves the answer open](../design/SKILL.md#when-a-caller-runs-it), run the [design step](../design/SKILL.md) before changing code and build the direction it returns; the session waits on that question, and the PR is already back in draft. Feedback that already names the fix is just done. If the design step says it cannot publish, address the feedback as you would without it. Feedback that would change the plan's scope needs the user, as in [SKILL.md](./SKILL.md); ask rather than redesign.
3. Commit as `#<issue>: (<area>) address review: <summary>` (one commit per distinct fix), verifying per **Verify**. The plan folder stays in `plans/done/`.
4. Rebase and push as in section 5, reply on each inline thread you addressed (`gh api 'repos/{owner}/{repo}/pulls/<pr>/comments/<id>/replies' -f body=...`), and post one PR comment listing what changed, naming any direction picked in the design step with its canvas link (private to its owner unless they share it), and ending with the same **Try it** section as the final comment in section 6. Leave resolving threads to the reviewer.
5. Finish as in section 6: final checks, `gh pr ready <pr>`, issue to `In Review`, refresh a running `serve-<issue>` stack, one terminal line `#<issue> review addressed: <PR url>` plus the links to the changed page when the stack is up, then `ExitWorktree`.
