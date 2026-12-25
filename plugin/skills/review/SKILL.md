---
name: review
description: Review an issue's ready work PR and post one GitHub comment review on it - inline comments on the diff, each a blocker or a suggestion, plus a summary headed by its verdict, approved or changes requested - through `devboard pr review`. Reads the PR in a `review-<issue>` worktree at the PR head; never commits, pushes, approves, requests changes, or turns the PR back to draft. Use when the user runs `/devboard:review <issue-number>` (or `/review <issue-number>`), when the board's **Review** button or `autoReview` starts it, or when asked to review the work PR of an issue.
---

# Review a work PR

`/devboard:review <issue-number>`

Reviews the work PR `/devboard:work` opened for an issue and posts one comment review on it: inline comments on lines of the diff, each marked a blocker or a suggestion, and a summary headed by its verdict: approved when there are no blockers, changes requested otherwise. It reads; it never changes the branch. On GitHub the review is always a comment review, never an approval or a change request, and the verdict is only words, since the PR's author is usually the same account and GitHub refuses those on your own PR. A human reads it and follows with **Re-work** or a merge, as with any review ([Review](../../docs/workflow.md#review)).

It often runs unattended, started by the board's **Review** button or by the profile's `autoReview` when the work session marks the PR ready. So it asks nothing: a question that needs a person is a blocker in the review, so the verdict is changes requested until someone answers it.

Repo specifics come from the repo's workflow settings: run `devboard config workflow` once and use its **Verify** and **Docs** keys ([workflow-settings.md](../../docs/repo-config.md#workflow-settings)).

## 1. Preconditions

```bash
command -v devboard
devboard auth
```

If `devboard` is not on `PATH`, stop and point at [install.md](../../docs/install.md#the-cli). If `devboard auth` exits 1, stop and report the fix it prints.

Run `devboard pr find <issue> --open` on its own. It prints the issue's open work PR as JSON (`number`, `url`, `draft`, `branch`), or nothing. Stop with one line if it prints nothing ("nothing to review: #<issue> has no open work PR") or if `draft` is true ("nothing to review: the PR is a draft"). `<pr>` and `<branch>` below are its `number` and `branch`.

## 2. Worktree

Run `devboard worktree add review-<issue> origin/<branch>` on its own. It fetches, then adds `.devboard/worktrees/review-<issue>` detached at the PR's head, or prints an existing one unchanged. Make the printed path the session's working directory for everything after (in Claude Code, `EnterWorktree` with `path` set to it; in a harness without such a tool, `cd` there and run every later command from it). Then, whether the worktree is new or left from an earlier review (`worktree add` doesn't say, and doesn't fetch for an existing one), refresh both refs the diff reads and move it to the PR's head: `git fetch origin main <branch> && git reset --hard origin/<branch>`.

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

Give each finding one category:

- **Blocker**: must be fixed before merging. A bug, a requirement of the issue or plan not met, scope it doesn't ask for, a broken repo rule, a failing check, or a question only a person can settle.
- **Suggestion**: worth doing but fine to merge without, such as a missing test for an edge case, a clearer name, or a small simplification.

When unsure, it is a suggestion. The verdict follows from the categories alone: **approved** when there are no blockers, **changes requested** when there is at least one.

## 5. Write the review

The summary, in a file or on stdin:

- Its first line is the verdict as a heading, exactly one of:
  - `## ✅ Approved`
  - `## ❌ Changes requested`
- Then a line counting the findings, such as `2 blockers, 3 suggestions`, or `No findings.`
- Then a `### Blockers` section and a `### Suggestions` section, each a list, most important first, each finding a line or two. Leave a section out when it is empty. A finding that sits on a line of the diff goes inline and its list item here is a short pointer to it (`path:line` and a few words), so every finding is listed under its category.
- Then whether the checks were run and passed.

The inline comments, as a JSON array in a file inside the worktree (such as `.devboard-review.json`; it goes away with the worktree):

```json
[
  { "path": "src/a.ts", "line": 42, "body": "**Blocker:** This returns before the lock is released." },
  { "path": "src/b.ts", "startLine": 10, "line": 14, "body": "**Suggestion:** These lines duplicate parseX in src/c.ts." }
]
```

- `line` is the line in the new file (`"side": "LEFT"` for a removed line, in the old file); `startLine` makes the comment span `startLine` to `line`.
- Each `body` starts with its category in bold, `**Blocker:**` or `**Suggestion:**`, matching the summary.
- Only lines inside the diff's hunks can take a comment. Anything else goes in the summary.

## 6. Post

```bash
devboard pr review <pr> --body-file - --comments-file .devboard-review.json <<'EOF'
## ❌ Changes requested

1 blocker, 1 suggestion

### Blockers

- `src/a.ts:42`: returns before the lock is released.

### Suggestions

- `src/b.ts:10`: duplicates parseX in src/c.ts.

Checks: `bun test` passed.
EOF
```

- It prints `<pr> reviewed (<k> inline comments)`.
- Exit 1 saying a comment must be on a line in the PR's diff: move the comments you are not sure of into the summary, under their category, and post once more. If that fails too, post with no comments file.
- Exit 3: the code host can't post reviews. Post the summary and the inline comments, each with its path and line, as one PR comment with `devboard pr comment <pr> --body-file -`, and say so.
- Exit 1 on a bad comments file names the comment: fix it and post again.

## 7. Finish

Never commit, push, approve, request changes, edit the PR body, or mark the PR draft: the review is the whole output.

Leave the worktree: return to the repo root (in Claude Code, `ExitWorktree` with `action: "keep"`, since it doesn't remove a worktree entered by path), then run `devboard worktree remove review-<issue>`.

Print one line, `#<issue> reviewed: <PR url> (<approved | changes requested>, <b> blockers, <s> suggestions)`, with the URL bare so it is clickable, and stop.
