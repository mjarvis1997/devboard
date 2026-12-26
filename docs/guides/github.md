---
type: Guide
title: GitHub account and settings
description: Give your sessions their own GitHub account and token, and apply the rulesets and repo settings that keep them off main.
resource: ../../plugin/templates
tags: [guide, github]
---

# GitHub account and settings

These are the steps you do by hand in GitHub. Neither part is required: sessions can act as your own account, and a solo repo works without the rulesets. `devboard doctor` tells you which are missing.

## 1. Give your sessions an account

Which GitHub account your sessions run as is your choice, kept in your devboard [profile](../../devboard/docs/configuration.md#profiles) and nowhere in the repo. A machine account keeps Claude's GitHub access apart from yours and lets the `main` ruleset apply to it. You do this once per developer, not per repo; `/devboard:setup` checks the access.

1. Create a GitHub account for your sessions. Its email can be a `+` alias of yours.
2. Invite it to the repo as a collaborator with **Write**. `_rc` accepts the invite the next time it starts there.
3. Give it **Write** on the project board (the board's **Manage access**).
4. Signed in as that account, create a classic PAT with `repo`, `read:org`, `project`, and `workflow`. Fine-grained PATs can't reach repos where the account is only a collaborator. Save it where your profile's env file reads it.
5. Write a profile whose env file holds `GH_TOKEN`, git over HTTPS with the inherited credential helpers cleared and `gh` as the only one, and the account as committer with its noreply email; the author stays your own git identity. The plain form needs nothing else: `secrets: "none"` (the default) and the token itself in a file only you can read (`chmod 600`). With 1Password the token stays off disk: `secrets: "op"` and an `op://` reference in the file. The [profiles reference](../../devboard/docs/configuration.md#profiles) has the file.
6. Describe what the account needs in this repo in `docs/dev/claude-github.md`, from the [template](../../plugin/templates/docs/dev/claude-github.md).

Check it by running `devboard doctor` inside `_rc`.

## 2. Repo settings

A repo admin does these; `/devboard:setup` only suggests them. What each one enforces: [repo settings](../../plugin/docs/setup.md#repo-settings).

1. **Protect `main`.** In the repo's **Settings → Rules → Rulesets → New ruleset → Import a ruleset**, choose [`ruleset-main.json`](../../plugin/templates/ruleset-main.json). To make CI a required check, first append [`ruleset-required-check.json`](../../plugin/templates/ruleset-required-check.json) to its `rules`, with your CI job's name.
2. **Keep the bot on its branches** (optional, only when everyone who merges is an admin). Edit the `exclude` pattern in [`ruleset-bot-branches.json`](../../plugin/templates/ruleset-bot-branches.json) if your branch prefix isn't `claude/`, then import it the same way.
3. **Delete merged branches.** In **Settings → General**, turn on **Automatically delete head branches**.
4. **Board view.** In the project board, add a Board view grouped by Status. The built-in "Item closed" workflow can stay as it is.
