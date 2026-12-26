---
type: Guide
title: Daily usage
description: Start and stop the board, start your own session, and take a ticket from Backlog to a merged PR.
resource: ../../devboard/web/src/App.tsx
tags: [guide, usage]
---

# Daily usage

Once a repo is [set up](setup.md), a day with devboard is: start the board, move tickets through it with its buttons, and answer sessions when they need you.

## Start and stop the board

- `devboard start` (or `_devboard`) in the repo starts the board in the background and prints a local URL and, with Tailscale or a `remoteUrl` setting, one for your phone. It keeps running after you close the terminal.
- `devboard stop` stops it; ticket sessions and dev servers keep running.
- One board server serves every repo you run `devboard start` in, on your port (a per-user setting in `~/.devboard/settings.json`). Switch repos from the repo name in the header. `devboard stop` stops it for all of them, and the next `devboard start` brings them all back.

Details: [start and stop](../../devboard/docs/cli.md#start), [settings](../../devboard/docs/configuration.md#settings).

## Your own session

`_rc` starts a Claude Code session in the repo as your profile's account, with Remote Control on so you can follow it from the Claude app, starting the repo's board first if needed. Use it for anything that isn't a ticket button: `/devboard:issue` to file an issue, `/devboard:no-plan` for a tiny edit, or plain questions.

## A ticket, start to finish

1. **Assign.** Click **Assign to me** on an issue in Backlog. Assigning is what puts an issue on your board, in To Do.
2. **Refine** (optional). If the issue is vague, click **Refine**. The session asks you questions, then rewrites the issue. Once it has, the card shows only **Plan**.
3. **Plan.** Click **Plan**. The session writes a plan to a file on this machine (nothing is pushed) and the card moves to Plan ready. Read it on the card's `plan` page; **Re-plan** to change it, or close the issue as not planned to drop it.
4. **Work.** Clicking **Work** approves the plan. The session works the steps on a draft PR, the card shows its progress, and when it is done the PR is marked ready and the card moves to Work review.
5. **Serve** (optional). Click **Serve** to run the branch's dev servers and try it, then **Stop serving**.
6. **Review.** Review the PR on GitHub. To have Claude change something, leave comments and click **Re-work**. Otherwise merge it: the issue closes and the card moves to Recently completed.

The workflow behind these buttons: [the plugin's workflow](../../plugin/docs/workflow.md). Every button and what it needs: [the board](../../devboard/docs/board.md).

## Waiting on you

**Waiting on you** lists everything that needs a person: a plan to read, a PR to review, and any session showing a permission prompt or asking a question. Answer sessions in the Claude app (each row links to its session, as does **Join**) or with `tmux attach -t <session>`; the board itself is not a chat client.

## Closing sessions

When a session's work shows on GitHub, it reads **finished: close it**. **Close** ends only the Claude process; the PR, issue and transcript stay. Leaving it open allows follow-ups but blocks starting the same skill on that issue again.

## Upgrading

Run `bun add -g @ragtag-dev/devboard` again. A few versions need a change to your config or profiles: devboard stops with an error showing it, and [upgrading](../../devboard/docs/install.md#upgrading) lists them.
