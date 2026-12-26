---
type: Guide
title: Claude + GitHub
description: Which GitHub account Claude Code sessions act as in this repo, and what that account needs.
tags: [dev, claude, github]
---

# Claude + GitHub

Claude Code sessions started with `_rc` (`devboard rc`) or from devboard act on GitHub as the account in your devboard [profile](../../devboard/docs/configuration.md#profiles), kept in `~/.devboard/` on your machine. The repo names no account: each developer chooses their own, and nothing about it is committed here.

# What the account needs

- **Write** on this repo, as a collaborator or through its organization. `_rc` accepts a pending invitation when it starts.
- **Write** on this repo's project board, to move issues on it.

A **machine account** (a separate GitHub account of yours) keeps Claude's reach apart from your own: it reaches only the repos it is invited to. Its classic PAT needs the `repo`, `read:org`, `project`, and `workflow` scopes: `project` moves issues on the board, and `workflow` lets it push branches that change `.github/workflows/`. Fine-grained PATs can't reach repos where the account is only a collaborator, so the invites are what limit its reach. [A profile's token](../../devboard/docs/configuration.md#a-profiles-token) covers the other kinds of token.

# Token delivery

The profile's env file holds the token as `GH_TOKEN=<token>`, with `secrets: "none"` (the default) and the file readable only by you (`chmod 600`). To keep it off disk, use 1Password: `secrets: "op"` and an `op://` reference that `op run` resolves at launch. Either way the file routes git over HTTPS with `gh` as the only credential helper, so pushes use that token, and for a machine account sets it as committer while the author stays your own git identity. Plain `gh` and `git` in other terminals keep your personal login and SSH key.

```bash
# start a session as your profile (eval "$(devboard shell)" in ~/.zshrc provides _rc)
_rc

# check the whole setup; inside _rc its GitHub checks run as the profile's account
devboard doctor
```

# Rotating the token

Create a new token for the account with the same scopes, save it where the profile's env file reads it (the file itself, or the same 1Password item), and revoke the old one. Nothing in the repo or the profile changes.
