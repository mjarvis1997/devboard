---
type: Guide
title: Features
description: What each part of devboard does, with a link to its reference page.
resource: ../../devboard/src/server.ts
tags: [guide, features]
---

# Features

devboard is a Claude Code plugin (the ticket-workflow skills) plus a board that shows and drives them. Why it works the way it does: [purpose](../purpose.md).

## The board

A dashboard on your machine for one repo: **Waiting on you** (what needs a person), **Stations** (the test database and dev servers), **Sessions** (every session the board started), the **Pipeline** (your issues, one lane per stage, with the button for the next stage), **Teammates**, **Recently completed** and **Backlog**. An issue's stage comes from GitHub and this machine, never a field set by hand. Reference: [the board](../../devboard/docs/board.md), [pipeline stages](../../devboard/docs/board.md#pipeline).

## Plan page

Each planned issue has a page that renders its plan, read-only, and updates as a work session ticks its steps. Plans are files on the machine that wrote them, never pushed. Reference: [plans](../../devboard/docs/trackers.md#plans).

## Cat room

`/pets` shows the same live state as a cozy room: each issue is a cat at the spot for its stage, a bubble over a cat means its session needs you, and the page meows when one does. Reference: [cat room](../../devboard/docs/cat-room.md).

## Activity

The grid icon in the header opens a heatmap of every PR merged into the repo in the last 30 days. Reference: [the board](../../devboard/docs/board.md#the-page).

## Stations

Shared resources a repo's scripts lock, such as the test database and dev servers. The board shows who holds each and which issue is served; **Stop serving** tears the dev servers down. Reference: [server](../../devboard/docs/server.md#stations).

## Sessions and Join

Every button starts a skill in its own tmux session. The board follows each through the plugin's hooks, shows whether it is working or waiting, closes it once its skill is done, and **Join** opens it in the Claude app. Reference: [sessions](../../devboard/docs/sessions.md).

## Profiles and runners

A profile picks the GitHub account sessions act as, per developer, and its runners pick the agent harness: Claude Code by default, or the Antigravity CLI, per stage if you like. Reference: [profiles](../../devboard/docs/configuration.md#profiles), [runners](../../devboard/docs/sessions.md#runners).

## Previews

To try a change to devboard itself before it is released, run a branch's board against any checkout. Reference: [previewing a branch](../../devboard/docs/install.md#previewing-a-branch).

## Several repos

One board server serves every repo you run `devboard start` in, each at its own `/<owner>/<repo>/` URL. The repo name in the header is a menu of them, with a count of the sessions waiting on you in each, and removes a repo you no longer want. Reference: [server](../../devboard/docs/server.md#several-repos).

## Trackers

At each workflow moment the skills run `devboard track`, which moves the issue on the project board, comments, or assigns, as the repo's config maps it. GitHub is the only tracker for now. Reference: [trackers](../../devboard/docs/trackers.md).

## Doctor

`devboard doctor` checks the machine and repo and prints the fix for anything missing. Reference: [doctor](../../devboard/docs/cli.md#doctor).
