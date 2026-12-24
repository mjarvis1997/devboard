---
type: Reference
title: Guardrails
description: What keeps workflow sessions safe - session identity, main protection, plan-first approval, and worktrees.
resource: ../skills
tags: [workflow, safety]
---

# Guardrails

- **Session identity.** Each developer's profile says which account their sessions run as; no repo names one ([Launching](launching.md)). A machine account should be a collaborator with a token that reaches the repo and its project only, and it cannot approve its own PRs.
- **`main` protection.** Require a PR with an approving review on `main`, with an empty bypass list, so the bot cannot merge or push `main` directly ([`templates/ruleset-main.json`](../templates/ruleset-main.json); [repo settings](repo-setup.md#5-github-repo-settings)). The skills' "never merge, never push `main`" rules are convention on top of that.
- **Plan first.** Work only starts from a plan a human read and approved by clicking **Work**, so a vague planning run wastes little and work never starts from a raw ticket.
  - The Work click approves the plan; the PR merge approves the work. Neither leaves a record beyond the work starting and the PR merging.
  - There is no separate sign-off step and no message to send afterwards.
- **Worktrees.** Each ticket run happens in a worktree under `.devboard/worktrees/`, made by `devboard worktree add` and removed by `devboard worktree remove` after the push ([devboard's Worktrees](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/worktrees.md)), so it never switches or dirties the machine's checkout.
- **Permission mode.** `auto`, never `bypassPermissions` on your own machine ([Launching](launching.md#permission-mode)).
