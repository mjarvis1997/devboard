---
type: Guide
title: Launching
description: How a workflow session is started, which account it acts as, and which permission mode to run it in.
resource: ../skills
tags: [workflow, sessions]
---

# Launching

- Start `claude` at the repo root, or click a stage's button on devboard, which launches the skill in a tmux session (`devboard start`; [the board](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/board.md)). Its sessions are answered in the Claude app like any Remote Control session.

## Account

- Sessions started with `_rc` or from devboard act as the account in your devboard [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/profiles.md), which may be a machine account. No repo key names one.
- A plain `claude` session also works: the skills act through devboard as the account your own `gh` and `git` use.
- Either way the skills follow the same rules: never merge, never push `main` ([Guardrails](guardrails.md)).

## Permission mode

- `auto` is what makes an unattended run practical: a classifier approves routine actions and prompts only when something goes beyond the request, and the prompt can be answered in the app.
- Never `bypassPermissions` on your own machine: it is not isolated, and that mode is meant for containers.
- What `auto` cannot do is in [Limits](limits.md).
