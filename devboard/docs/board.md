---
type: Reference
title: The board and its pipeline
description: Read when working on or explaining the board's page and plan page, a ticket's path through the board's buttons, how several devs share issues, how the server polls GitHub and derives an issue's stage, the /api/state snapshot, or the GraphQL rate-limit budget.
resource: ../web/src/App.tsx
tags: [devboard, board, ui, pipeline, api]
---

# The board and its pipeline

The board is a dashboard on your machine for the [ticket workflow](../../plugin/docs/workflow.md): each open issue's stage, which sessions are live and what blocks them, and buttons that launch sessions running the plugin's skills (`/devboard:refine`, `/devboard:p`, `/devboard:work`, `/devboard:serve`). GitHub stays the record; the board is the control plane and monitor.

## The page

Waiting on you, Stations, and Sessions share the top row (60/20/20 on a laptop). Pipeline, Teammates, Recently completed, and Backlog fold behind the caret on their heading.

- **URLs**: each repo's board is at `/<owner>/<repo>/` on your board server (`/local/<name>/` without a GitHub origin), its plan pages at `…/plan/<issue>` and the cat room at `…/pets`; `/` goes to the repo opened last ([Several repos](server.md#several-repos)).
- **Repo name and switcher**: the header shows the repo's name (the checkout's directory name) beside the devboard title, as a menu of every repo on the board server, refreshed every 5 s from `/_devboard/repos`.
  - The current repo has a ✓. Each repo with sessions wanting you (waiting on a permission or a question, or an idle plan session whose plan is done) has an amber count, and the button shows the total of the other repos'.
  - A repo whose checkout is gone, or whose config fails to load, shows `gone` or `failed` in dim text, with the error as its tooltip; it has no board to open, so it is no link, but **×** still removes it.
  - Picking a repo opens its board in the same tab, on the host the page was opened on, so it works on localhost and over the tailnet.
  - **×** removes a repo from the board after a confirm: its polls stop and it is forgotten, but its sessions keep running. Removing the current one goes to `/`. `devboard start` in its checkout adds it back.
- **Activity**: the grid icon at the top right, on the title's row, opens a heatmap of every PR merged into the repo in the last 30 days (work and any other branch), one square per local day, greener with more merges (0 / 1 / 2–3 / 4–5 / 6+). Hovering a square previews that day's PRs by title; clicking or tapping pins it.
- **Cat room**: the cat-face icon beside Activity opens [`/pets`](cat-room.md).
- **Waiting on you** (top, loudest): every plan ready to read, work review, and session waiting on a permission prompt or question, each with the link or place that resolves it. A work review is left out while its review session works on the PR (the card shows `reviewing`), and returns once the session goes idle.
  - A plan-ready row links `plan` to the plan page when this machine has the plan, a work-review row its `PR #n`; rows note an approach to choose, changes requested, and merge conflicts.
  - Grouped under the owner's avatar and GitHub username: you first, other devs alphabetically, then unclaimed. Your devboard's sessions are yours; a review belongs to the issue's first assignee.
  - Prompts and questions are answered in the Claude app (Remote Control, under Code; a waiting session's row links to it) or with `tmux attach -t <session>`; devboard is not a chat client.
- **Stations**: the test DB holder and its queue, and which issue the dev servers serve, with the app URL on the host you opened devboard on and a `Stop serving` button ([server.md](server.md#stations)).
- **Sessions**: every `<prefix>-*` session, its state, last hook event, a **Join** button opening it in the Claude app (once its Remote Control URL is known; [sessions.md](sessions.md)), and a stop button. For a [runner](sessions.md#runners) with no Join link, **Join** copies `tmux attach -t <session>`, its tooltip shows the command, and the waiting row says to answer with that command alone.
  - **New session** beside the heading starts a [free session](sessions.md#free-sessions) at the repo root, tied to no issue and with no prompt: join it to type `/devboard:issue …` or a question. Several can run at once. When the board's [profile](configuration.md#profiles) has two or more runners, a dropdown picks the runner (its default first); the browser remembers the last pick.
- **Pipeline**: your open issues, one column per in-flight stage ([Stages](#stages)): To Do, Planning, Plan ready (`plan_review`), Working, and Work review. `done` and teammates' issues have their own sections.
  - Cards show the claim (assignee avatar), labels, step progress from the plan file's ticks (on Working cards a segmented bar, one segment per step, the current one pulsing while a session runs; `k/n` on Work review), badges (`reviewing` while a review session works on the ready work PR, `choose approach`, `changes requested`, `merge conflict` when the open work PR conflicts with `main`), links to the issue, its plan page (`plan`, whenever this machine has the plan file, done cards included), and its work PR, and any live session with **Join** leading the buttons once its Remote Control URL is known.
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
  - Ticks show as checkboxes, Steps checklist links jump to each `## Step <n>`, and outside links open in a new tab.
  - Raw HTML shows as text, since plans quote issue text and the page is served on the tailnet.
  - Re-reads the plan whenever the board sees its ticks change, so progress shows without a reload.
  - Without a plan file on this machine it says so: plans live on the machine that planned them.
- **Teammates**: open issues assigned only to other devs (`teammate`), in two columns, with assignee avatar and work PR link and no launch buttons; open even when empty. A teammate's issue is theirs to plan and work, so it stays out of the lanes.
- **Recently completed**: the 10 most recently completed issues (closed, or work PR merged), newest first, in two columns, each saying when it completed; kept out of the Pipeline so the done pile doesn't crowd moving stages.
- **Backlog**: the open issues nobody is assigned to, from the poll's 100 most recently updated open issues, most recent first, in two columns, with labels and age; open when there are any. **Assign to me** assigns the issue to you with the profile's token ([`/api/assign`](server.md#launching-claims-and-release)), moving it into your To Do lane. Backlog issues aren't in a lane, Waiting on you, or the cat room.

## Happy path

1. **Assign to me** on a Backlog issue (or assign yourself on GitHub): assigning puts an open issue on the board, in To Do. To settle it first, **Refine**: the session asks its questions (answer in the Claude app; they show in Waiting on you), then rewrites the issue. **Refine** shows only until the issue is refined on this machine; to refine again, run `/devboard:refine <n>` in a terminal. **Plan** writes the plan to this machine's [plan folder](trackers.md#plans), pushing nothing; the card moves to Plan ready and Waiting on you. The session then reads **finished: close it**: click **Close**.
2. Read the plan on its plan page (the card's `plan` link). To change it, **Re-plan**: the session asks what to change (answer in the Claude app or the terminal) and rewrites the file. To drop the idea, close the issue as not planned.
3. **Work** approves the plan. The session works the steps on a draft PR, ticking them in the plan file (`k/n` on the card), then marks it ready; the card moves to Work review. If the plan offers approaches, it asks for the pick first. **Close** the session.
4. Optionally **Serve** to try the branch (the URL is in the Dev servers station and the serve session's reply), then **Stop serving**.
5. Review the work PR on GitHub. For a first pass, **Review** (or set `autoReview` in your [profile](configuration.md#profiles)): a session posts a comment review with its verdict while the card shows `reviewing`, then reads **finished: close it**. To have Claude change something, leave comments (or request changes) and **Re-work**: the session turns the PR back to draft (the card moves to Working), addresses the review, and marks it ready again. Otherwise merge it; the issue closes and the card moves to Recently completed.

- Closing a finished session only ends the Claude process and its tmux window; the PR, issue, and transcript are unaffected, and nothing else is needed.
- Leaving it open allows follow-ups but blocks launching the same skill on that issue again (a re-plan needs the plan session closed first).
- The plan file stays in the plan folder after the work PR merges, and the done card still links it.

## Another dev

- Each dev runs their own devboard on their own machine; there is no shared server, and GitHub is the only shared state.
- The assignee is both the claim and what puts an open issue on the board (devboard refuses to launch on someone else's); the work PR gives the later stages. devboard doesn't read `Status`.
- An issue assigned only to another dev shows in **Teammates**, not the lanes. Their sessions, locks, and plan files aren't visible, so it sits in To Do until their work PR opens, then moves to Working or Work review (grouped under them in Waiting on you).
- An open issue nobody is assigned to shows in every dev's **Backlog**, for anyone to take.

## Follow-ups

- A pixel-art room view of the same `/api/state` (sessions at stations, the test-DB queue, a wave for waiting-on-you), as a third page beside the board and the [cat room](cat-room.md).
- HTTPS and push notifications for waiting-on-you, through Tailscale Serve.

## Pipeline

The server derives each issue's stage from GitHub and this machine's sessions, worktrees, and plan files, and serves it as `/api/state` ([`src/stage.ts`](../src/stage.ts)).

### Polling

- The server is `devboard start`, or `bun run start` in `devboard/`, on port `DEVBOARD_PORT`, else your [`port`](configuration.md#port) setting, on your `host` (`0.0.0.0` by default); one server polls for every repo on it.
- Polls GitHub every 60 s while the repo's page is open, else every 5 min ([Several repos](server.md#several-repos)), with one GraphQL request ([`pipeline.graphql`](../src/github/pipeline.graphql)): open issues, the 30 most recently updated closed issues, and the 50 most recently updated open, merged, or closed PRs, of which only `branchPrefix` branches count.
- Stages are derived again on every 3 s local tick, so a plan written or ticked shows within seconds.
- **Backlog**: open issues with no assignee are dropped from the stages first ([`onBoard`](../src/stage.ts)) and listed as `backlog` ([`backlogIssues`](../src/stage.ts): `{ id, title, url, labels, createdAt, updatedAt, commentCount, refined }`, `id` the [issue id](trackers.md#issue-ids) as on pipeline issues, most recently updated first). Assigning puts an issue in the lanes; closed issues stay whoever is assigned.
- **Activity**: separately, on the same schedule, it pages through a search for PRs merged in the last 31 days ([`activity.graphql`](../src/github/activity.graphql), [`activity.ts`](../src/activity.ts)) for the heatmap; the page buckets them by local day, so the extra day covers timezones.

### Stages

An issue's stage comes from its work PR, whether it is closed, and this machine's live sessions, work worktree, and [plan file](trackers.md#plans) for it; first match wins, and the project `Status` is not read. Branch names and the approach marker are the [traces](trackers.md#traces) in [`src/traces.ts`](../src/traces.ts).

| Condition | Stage |
| --- | --- |
| issue closed, or work PR `<branchPrefix><id>-*` merged | `done` |
| work PR open, draft | `working` |
| work PR open, ready | `work_review` (waiting on you) |
| a live `work` session is on the issue, the checkout has its work worktree, or the plan file has a ticked step | `working` (`/devboard:work` running before its first push, started from the board or your own session) |
| a live `plan` session is on the issue, and the plan file is missing or older than the session's start | `planning` (a plan or re-plan running) |
| a plan file exists | `plan_review` (plan ready, waiting on you) |
| anything else | `todo` |

- Working signals come before planning, so an idle plan session left open beside a work session doesn't pull the card back.
- Planning ends when the plan is written, not when its session ends, so a finished plan session doesn't hide **Work**; a re-plan that leaves the file untouched stays in Planning until its session is stopped.
- Another dev's board, with neither the plan file nor the sessions, shows a planned issue as To Do until its work PR opens.
- With several work PRs (a resume), the open one wins, else the latest merged.

### Issue fields

| Field | Meaning |
| --- | --- |
| `hasPlan` | this machine has its plan file |
| `refined` | this machine recorded a refine that left the issue ready to plan ([traces](trackers.md#traces)), in every stage and on backlog entries; another machine says false |
| `needsApproachChoice` | in `plan_review`, the plan file carries the approach marker |
| `changesRequested` | the ready work PR's review decision, in `work_review` |
| `reviewing` | in `work_review`, a live `review` session on the issue has not gone idle |
| `waitingOnHuman` | `plan_review` or `work_review`, and not `reviewing`: the issue is in Waiting on you |
| `mergeConflict` | the open work PR's `mergeable` is `CONFLICTING`; `UNKNOWN`, which GitHub returns until it has computed it, counts as no conflict |
| `stepsDone`/`stepsTotal` | from the plan file's checklist, in every stage; `null` without a plan file |
| `claimedBy` | assignee logins |
| `teammate` | open and not done, with assignees that don't include `GITHUB_USERNAME`; with the login unknown, never |
| `updatedAt` | the issue's last change on GitHub |
| `completedAt` | for `done` issues: when the issue closed, else when its work PR merged |

Only the 10 latest `done` issues by `completedAt` are kept.

### API

- `GET /api/state` returns `{ fetchedAt, rateLimit, issues, backlog, activity: { prs, error? }, error? }`; `GET /api/events` is an SSE stream sending it on connect and every change.
- `GET /api/plan/<n>` returns the issue's plan file as `{ markdown, updatedAt, steps }`, or 404 when this machine has none.
- A failed pipeline poll keeps the last good issues, sets `error`, and pauses every GitHub call (both polls and the refresh after a launch) until the token's GraphQL budget resets when it is spent, else for 5 minutes; `error` ends with the retry time.
- A failed activity poll keeps the last heatmap and backs off only itself for 5 minutes, so issues keep refreshing; only a spent budget pauses every call.

### Token and rate limit

- The server runs as its [profile](configuration.md#profiles): its `gh` uses the profile `envFile`'s `GH_TOKEN`, which needs no `project` scope for the board; the skills' `devboard track` calls need it for `move` actions.
- GraphQL allows 5000 points an hour per token, not requests, shared by every devboard, preview, and session on that token.
- The pipeline query costs about 5 points, so a devboard spends about 300 an hour on it plus 60 or more on the heatmap (1 point a page); at the old 20 s cadence two devboards and their sessions ran the budget out.
- The pipeline query also asks for its `rateLimit` (`cost`, `limit`, `remaining`, `resetAt`): the server logs it every poll, and the page header shows it after the last poll's time as a small bar that fills as the budget is used (amber past four fifths), with the reset time. A failed poll keeps the last reading.
