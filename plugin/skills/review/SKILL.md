---
name: review
description: Review an issue's ready work PR and post one GitHub comment review on it - inline comments on the diff plus a summary whose first line gives the verdict in words - through `devboard pr review`. Reads the PR in a `review-<issue>` worktree at the PR head; never commits, pushes, approves, requests changes, or turns the PR back to draft. Use when the user runs `/devboard:review <issue-number>` (or `/review <issue-number>`), when the board's **Review** button or `autoReview` starts it, or when asked to review the work PR of an issue.
---

# Review a work PR

`/devboard:review <issue-number>`

Reviews the work PR `/devboard:work` opened for an issue and posts one comment review on it: inline comments on lines of the diff, and a summary whose first line is a verdict in words. It reads; it never changes the branch. The review is always a comment review, never an approval or a change request, since the PR's author is usually the same account and GitHub refuses those on your own PR. A human reads it and follows with **Re-work** or a merge, as with any review ([Review](../../docs/review.md)).

It often runs unattended, started by the board's **Review** button or by the profile's `autoReview` when the work session marks the PR ready. So it asks nothing: anything that needs a person goes in the review, with the verdict "needs a human decision".

Repo specifics come from the repo's workflow settings: run `devboard config workflow` once and use its **Verify** and **Docs** keys ([workflow-settings.md](../../docs/workflow-settings.md)).

## 1. Preconditions

```bash
command -v devboard
devboard auth
```

If `devboard` is not on `PATH`, stop and point at [install.md](../../docs/install.md#the-cli). If `devboard auth` exits 1, stop and report the fix it prints.

Run `devboard pr find <issue> --open` on its own. It prints the issue's open work PR as JSON (`number`, `url`, `draft`, `branch`), or nothing. Stop with one line if it prints nothing ("nothing to review: #<issue> has no open work PR") or if `draft` is true ("nothing to review: the PR is a draft"). `<pr>` and `<branch>` below are its `number` and `branch`.

## 2. Worktree

Run `devboard worktree add review-<issue> origin/<branch>` on its own. It fetches, then adds `.devboard/worktrees/review-<issue>` detached at the PR's head, or prints an existing one unchanged. Make the printed path the session's working directory for everything after (in Claude Code, `EnterWorktree` with `path` set to it; in a harness without such a tool, `cd` there and run every later command from it). An existing worktree is from an earlier review, and `worktree add` did not fetch for it: refresh both refs the diff reads and move it to the PR's head with `git fetch origin main <branch> && git reset --hard origin/<branch>`.

Run the repo's **Worktree setup** commands only if you will run the **Verify** checks.

## 3. Read

- The issue: `devboard issue view <issue>`, for what was asked and its Decisions.
- The plan, when this machine has it: the file `devboard plan path <issue>` prints. Its Scope, Decisions, and steps are what the PR should do. Without it, go by the issue and the PR body.
- Earlier feedback: `devboard pr feedback <pr>`, so the review doesn't repeat what a reviewer already said or ask for what a later commit already fixed.
- The change: `git diff origin/main...HEAD` and `git log --oneline origin/main..HEAD`, then the surrounding code of whatever the diff touches.
- The repo's rules: its agent instructions (such as `CLAUDE.md` or `AGENTS.md`) and the docs the **Docs** key names.

## 4. Review

Look for, in this order:

1. Correctness: bugs, edge cases, and anything that doesn't do what the issue and plan ask, or does more than they ask.
2. Broken repo rules: conventions from the agent instructions and docs, such as comment style, doc updates in the same change, or a version bump.
3. Missing tests for new behaviour, and docs that now disagree with the code.

Optionally run the **Verify** checks for the areas the diff touches, and report a failure as a finding with its output.

Only raise what you would defend: a finding names the problem and why it matters, and suggests a fix when one is clear. Leave out style preferences the repo's rules don't state.

## 5. Write the review

The summary, in a file or on stdin:

- Its first line is the verdict, one of `Verdict: ready to merge`, `Verdict: needs changes`, or `Verdict: needs a human decision`.
- Then a short list of the findings, most important first, each a line or two. Findings that sit on a line of the diff go inline instead and are only counted here.
- Then whether the checks were run and passed.

The inline comments, as a JSON array in a file inside the worktree (such as `.devboard-review.json`; it goes away with the worktree):

```json
[
  { "path": "src/a.ts", "line": 42, "body": "This returns before the lock is released." },
  { "path": "src/b.ts", "startLine": 10, "line": 14, "body": "These lines duplicate parseX in src/c.ts." }
]
```

- `line` is the line in the new file (`"side": "LEFT"` for a removed line, in the old file); `startLine` makes the comment span `startLine` to `line`.
- Only lines inside the diff's hunks can take a comment. Anything else goes in the summary.

## 6. Post

```bash
devboard pr review <pr> --body-file - --comments-file .devboard-review.json <<'EOF'
Verdict: needs changes

- ...
EOF
```

- It prints `<pr> reviewed (<k> inline comments)`.
- Exit 1 saying a comment must be on a line in the PR's diff: move the comments you are not sure of into the summary and post once more. If that fails too, post with no comments file.
- Exit 3: the code host can't post reviews. Post the summary and the inline comments, each with its path and line, as one PR comment with `devboard pr comment <pr> --body-file -`, and say so.
- Exit 1 on a bad comments file names the comment: fix it and post again.

## 7. Finish

Never commit, push, approve, request changes, edit the PR body, or mark the PR draft: the review is the whole output.

Leave the worktree: return to the repo root (in Claude Code, `ExitWorktree` with `action: "keep"`, since it doesn't remove a worktree entered by path), then run `devboard worktree remove review-<issue>`.

Print one line, `#<issue> reviewed: <PR url> (<verdict>)`, with the URL bare so it is clickable, and stop.
