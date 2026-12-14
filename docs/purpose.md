---
type: Reference
title: Purpose
description: What devboard is for, the principles that define it, and what it deliberately does not do.
tags: [purpose, scope]
---

# Purpose

devboard is an opinionated process for taking an issue to a merged PR with Claude Code sessions. The [plugin](../plugin/docs/index.md)'s skills are the process; [the board](../devboard/docs/devboard.md) shows where every issue stands in it, what is waiting on a person, and launches the session for the next stage.

Use this page to decide whether a proposed feature belongs here. A change that strengthens a principle below is in scope. One that weakens a principle or crosses a bound needs this page changed first, on purpose.

# Where it sits

Tools for working with coding agents fall into three layers:

1. **Harness**: turns a model into an agent, with tools and an execution loop. Claude Code and the Antigravity CLI, reached through devboard's [runner seam](../devboard/docs/devboard.md#runners).
2. **Client**: where a person starts, steers, and reviews agent sessions. The Claude app, a terminal, or an app such as T3 Code.
3. **Process**: which work an agent picks up, in what stages, and where a person approves.

devboard is the third layer. It relies on a harness and a client that already exist and does not rebuild either.

# Principles

- **Opinionated process.** devboard ships one method, not parts to build your own: refine a vague issue, write the plan, approve it by starting work, work the plan one commit per step, try the branch, review. The stages are fixed in code ([workflow.md](../plugin/docs/workflow.md)). A repo supplies its specifics, such as how to test and run it; it does not redefine the stages.
- **Stateless.** The issue tracker and code host are the record. Every issue's stage is derived from what the skills leave there: branch names, PR state, status, and comments. devboard keeps no workflow state of its own, so a board can be stopped, restarted, or run by a second developer and show the same thing. What the board does keep locally (the last known state of live sessions) is a disposable cache. The exception is plans: unworked and finished plans live on the planner's machine, in a per-user folder, so a second developer's board does not see them (it shows a ready plan only by its status), and a wiped laptop loses them. Today the tracker and code host are both GitHub.
- **Merge is the approval.** A person approves the work by merging its PR. The plan is approved by clicking **Work**, which starts the work session and records nothing else. There is no other sign-off. Sessions never merge and never push `main`.

# Bounds

devboard will not become:

- **A chat client.** Conversations, permission prompts, and diffs stay in the client. The board launches and stops sessions and reports their state, and links to the place where each one is answered.
- **A hosted or shared service.** Each developer runs their own board on their own machine. Developers share only what is on the tracker and code host, where the issue's assignee is the claim.

# Open

These describe devboard today and are not bounds:

- Claude Code and the Antigravity CLI are its runners today; another harness is a new runner behind the [runner seam](../devboard/docs/devboard.md#runners).
- It reads and moves issues only as far as its stages need; browsing and triage happen in the tracker.
