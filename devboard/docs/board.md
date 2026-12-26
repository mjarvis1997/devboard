---
type: Reference
title: The board
description: Read when working on or explaining the board's page and plan page, a ticket's path through the board's buttons, or how several devs share issues.
resource: ../web/src/App.tsx
tags: [devboard, board, ui]
---

# The board

The board is a dashboard on your machine for the [ticket workflow](../../plugin/docs/workflow.md): it shows each open issue's stage, which sessions are live and what they are blocked on, and launches sessions running the plugin's skills (`/devboard:refine`, `/devboard:p`, `/devboard:work`, `/devboard:serve`). GitHub stays the record; the board is the control plane and the monitor.

## The page

Waiting on you, Stations, and Sessions share the top row (60/20/20 on a laptop). Pipeline, Teammates, Recently completed, and Backlog fold behind the caret on their heading.

- **Repo name and switcher**: the header shows the repo's name (the checkout's directory name) beside the devboard title. When other devboards are running on this machine the name is a menu of them, by name; picking one opens that board's main page in the same tab, on the host the page was opened on, so it works on localhost and over the tailnet. With no other board running it is plain text. How boards find each other: [Other boards](server.md#other-boards).
- **Activity**: the grid icon at the top right, on the devboard title's row, opens a heatmap of every PR merged into the repo in the last 30 days (work and any other branch), one square per local day, greener with more merges (0 / 1 / 2–3 / 4–5 / 6+). Hovering a square previews that day's PRs by title; clicking or tapping pins it.
- **Cat room**: the cat-face icon beside Activity opens [`/pets`](cat-room.md).
- **Waiting on you** (top, loudest): every plan ready to read, work review, and session waiting on a permission prompt or question, each with the link or place that resolves it. A work review is left out while its review session works on the PR (the card shows `reviewing`), and comes back once the session goes idle.
  - A plan-ready row links `plan` to the plan page when this machine has the plan, a work-review row its `PR #n`; a row notes an approach to choose, changes requested, and merge conflicts.
  - Grouped under the owner's avatar and GitHub username: you first, then other devs alphabetically, then unclaimed. Your devboard's sessions are yours; a review belongs to the issue's first assignee.
  - Prompts and questions are answered in the Claude app (Remote Control, listed under Code; a waiting session's row links straight to it) or with `tmux attach -t <session>`; devboard is not a chat client.
- **Stations**: the test DB holder and its queue, and which issue the dev servers are serving, with the app URL on the host you opened devboard on and a `Stop serving` button ([server.md](server.md#stations)).
- **Sessions**: every `<prefix>-*` session, its state, last hook event, a **Join** button that opens it in the Claude app (once its Remote Control URL is known; see [sessions.md](sessions.md)), and a stop button. For a session whose [runner](runners.md) has no Join link, **Join** copies `tmux attach -t <session>` instead, and its tooltip shows the command; the waiting row for it says to answer with that command alone.
  - **New session** beside the heading starts a [free session](sessions.md#free-sessions) at the repo root, not tied to an issue and with no prompt: join it to type `/devboard:issue …` or a question. Several can run at once. When the board's [profile](configuration.md#profiles) has two or more runners, a dropdown beside it picks the runner (its default first); the browser remembers the last pick.
- **Pipeline**: your open issues, one column per in-flight stage ([pipeline.md](pipeline.md)); `done` has its own section, and teammates' issues their own. The lanes are To Do, Planning, Plan ready (`plan_review`), Working, and Work review.
  - Cards show the claim (assignee avatar), labels, step progress from the plan file's ticks (a segmented bar on Working cards, one segment per plan step, the current one pulsing while a session runs; `k/n` on Work review), badges (`reviewing` while a review session works on the ready work PR, `choose approach`, `changes requested`, `merge conflict` when the open work PR conflicts with `main`), links to the issue, its plan page (`plan`, whenever this machine has the plan file, done cards included), and its work PR, and any live session with **Join** leading the buttons once its Remote Control URL is known.
  - Actions for the stage:

    | Button | When | Does |
    | --- | --- | --- |
    | `Refine` | to do, not refined on this machine | launches `/devboard:refine` |
    | `Plan` | to do | launches `/devboard:p` |
    | `Work` | plan ready, with the plan file on this machine and no plan session still busy | approves the plan and starts the work session |
    | `Re-plan` | plan ready, no live work session | the session asks what to change |
    | `Resume` | working, no live session | resumes the work session |
    | `Review` | work review on your own issue, no review session working | launches `/devboard:review`, under the profile's `stages.review` runner: it posts a comment review with a verdict on the work PR. An idle review session is replaced |
    | `Re-work` | work review, no live work session, no review session working | the session addresses the work PR's review comments on its draft, then marks it ready again |
    | `Serve` | working, work review | serves the branch ([server.md](server.md#serving)) |
    | `Stop serving` | while serving | [server.md](server.md#serving) |
    | `Stop <verb>` | live refine, plan, work, or review session | kills the session |

  - A refusal shows inline on the card; replacing another issue's dev servers asks to confirm.
- **Plan page** (`/plan/<id>`): the issue's plan file rendered read-only, on localhost or over the tailnet.
  - Header: `← board` back to the card, the issue link and title, its stage, `steps k/n`, and when the file last changed.
  - Ticks show as checkboxes, the Steps checklist links jump to each `## Step <n>` section, and outside links open in a new tab.
  - Raw HTML in the plan is shown as text, since plans quote issue text and the page is served on the tailnet.
  - Re-reads the plan whenever the board sees its ticks change, so a work session's progress shows without a reload.
  - Without a plan file on this machine it says so: plans live on the machine that planned them.
- **Teammates**: open issues assigned only to other devs (`teammate`), in two columns, with their assignee avatar and work PR link and no launch buttons; open even when empty. A teammate's issue is theirs to plan and work, so it stays out of the lanes.
- **Recently completed**: the 10 most recently completed issues (closed, or work PR merged), newest first, in two columns, each card saying when it completed. Kept out of the Pipeline so the done pile doesn't crowd the stages still moving.
- **Backlog**: the open issues nobody is assigned to, from the poll's 100 most recently updated open issues, most recently updated first, in two columns, each with its labels and age; open when there are any. **Assign to me** assigns the issue to you with the profile's token ([`/api/assign`](server.md#launching-claims-and-release)), and it moves into your To Do lane. Backlog issues are not in a lane, the Waiting-on-you strip, or the cat room.

## Happy path

1. Click **Assign to me** on an issue in Backlog (or assign yourself on GitHub): assigning is what puts an open issue on the board, in To Do. To settle it first, click **Refine** on its card: the session asks you its questions (answer in the Claude app; they show in Waiting on you), then rewrites the issue. **Refine** shows only until the issue is refined on this machine; to refine it again, run `/devboard:refine <n>` in a terminal. Click **Plan** on its card. The session writes the plan to this machine's [plan folder](trackers.md#plans); nothing is pushed. The card moves to Plan ready and shows in Waiting on you. The session then reads **finished: close it**: click **Close**.
2. Read the plan on the board's plan page (the card's `plan` link). To change it, click **Re-plan**: the session asks what to change (answer in the Claude app or the terminal) and rewrites the file. To drop the idea, close the issue as not planned.
3. **Work** approves the plan. The session works the steps on a draft PR, ticking them in the plan file (progress `k/n` on the card), then marks it ready; the card moves to Work review. If the plan offers approaches, the session asks for the pick first. **Close** the session.
4. Optionally **Serve** to try the branch (the URL is in the Dev servers station and the serve session's reply), then **Stop serving** when you are done.
5. Review the work PR on GitHub. For a first pass, click **Review** on the card (or set `autoReview` in your [profile](configuration.md#profiles)): a session posts a comment review with its verdict while the card shows `reviewing`, then reads **finished: close it**. To have Claude change something, leave comments (or request changes) and click **Re-work**: the session turns the PR back to draft (the card moves to Working), addresses the review, and marks it ready again. Otherwise merge it; the issue closes and the card moves to Recently completed.

- Closing a finished session only ends the Claude process and its tmux window; the PR, the issue, and the transcript are unaffected, and no other action is needed.
- Leaving it open lets you ask it follow-ups, but blocks launching the same skill on that issue again (a re-plan needs the plan session closed first).
- The plan file stays in the plan folder after the work PR merges, and the done card still links it.

## Another dev

- Each dev runs their own devboard on their own machine; there is no shared server. GitHub is the only shared state.
- The assignee is both the claim and what puts an open issue on the board (devboard refuses to launch on someone else's); the work PR gives the later stages. devboard doesn't read `Status`.
- An issue assigned only to another dev shows in **Teammates**, not the lanes. Since their sessions, locks, and plan files are not visible, it sits in To Do until their work PR opens, then moves to Working or Work review (which the Waiting-on-you strip groups under them).
- An open issue nobody is assigned to shows in every dev's **Backlog**, for anyone to take.

## Follow-ups

- A pixel-art room view of the same `/api/state` (sessions at stations, the test-DB queue, a wave for waiting-on-you), as a third page alongside the main board and the [cat room](cat-room.md).
- HTTPS and push notifications for waiting-on-you, through Tailscale Serve.
