---
type: Guide
title: Review
description: How /devboard:review posts a comment review on a ready work PR, why it never approves or requests changes, and how a profile's stages.review and autoReview pick its runner and start it.
resource: ../skills/review
tags: [workflow, review]
---

# Review

[`/devboard:review <issue>`](../skills/review/SKILL.md) reviews the issue's open, ready work PR and posts one comment review on it: inline comments on lines of the diff, and a summary headed by its verdict, `✅ Approved` or `❌ Changes requested`, that lists every finding under **Blockers** or **Suggestions**. It approves only when there are no blockers; on GitHub the review is still a comment review, so the verdict is words. It posts through `devboard pr review` ([devboard's cli](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/cli.md#issue-and-pr-commands)).

- **Comment only.** The PR's author is usually the profile's own account, and GitHub doesn't let an account approve or request changes on its own PR, so the review never does either. The board's `changes requested` badge stays tied to human reviews.
- **Read only.** It reads the PR in a `review-<issue>` worktree detached at the PR's head, can run the repo's **Verify** checks there, and removes the worktree at the end. It never commits, pushes, or turns the PR back to draft.
- **Unattended.** It asks nothing, since the board often starts it with nobody watching; a question for a person goes in the review as a blocker, so the verdict is changes requested until someone answers it.
- **After it.** A human reads the review and follows with **Re-work** (the work skill addresses review feedback first) or merges, as with any review.

## Which runner, and when

- The board's review sessions run the profile's `stages.review` runner, so reviews can run under another harness than planning and coding, such as Antigravity ([devboard's profiles](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/profiles.md)).
- The **Review** button on a Work review card of your own starts one on demand.
- The profile's `autoReview` starts one when the work skill marks the PR ready: `once` on a work PR's first ready, `always` after every ready, `off` (the default) never. The trigger is the work skill's `devboard track work-ready` reaching a running board, so a PR marked ready by hand on GitHub starts nothing; use **Review** then.
