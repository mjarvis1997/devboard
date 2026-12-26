---
type: Reference
title: Pipeline stages
description: Read when working on how the server polls GitHub, how an issue's stage is derived, the /api/state snapshot, or the GraphQL rate-limit budget.
resource: ../src/stage.ts
tags: [devboard, pipeline, api]
---

# Pipeline stages

The server derives each issue's stage from GitHub and this machine's sessions, worktrees and plan files, and serves the result as `/api/state` ([`src/stage.ts`](../src/stage.ts)).

## Polling

- The server: `devboard start`, or `bun run start` in `devboard/`; port `DEVBOARD_PORT`, else the [settings](configuration.md#settings) `port`, on the settings `host` (`0.0.0.0` by default).
- Polls GitHub every 60 s with one GraphQL request ([`pipeline.graphql`](../src/github/pipeline.graphql)): open issues, the 30 most recently updated closed issues, and the 50 most recently updated open, merged, or closed PRs, of which only branches starting with the config's `branchPrefix` count.
- Stages are derived again on every 3 s local tick, so a plan written or ticked shows within seconds.
- **Backlog**: open issues with no assignee are dropped from the stages first ([`onBoard`](../src/stage.ts)) and listed as `backlog` instead ([`backlogIssues`](../src/stage.ts): `{ id, title, url, labels, createdAt, updatedAt, commentCount, refined }`, `id` being the [issue id](trackers.md#issue-ids) as on the pipeline issues, most recently updated first). Assigning an issue is what puts it in the lanes; closed issues stay whoever is assigned.
- **Activity**: separately, every minute, it pages through a search for PRs merged in the last 31 days ([`activity.graphql`](../src/github/activity.graphql), [`activity.ts`](../src/activity.ts)) for the heatmap; the page buckets them by local day, so the extra day covers timezones.

## Stages

Each remaining issue's stage comes from its work PR, whether it is closed, and this machine's live sessions, work worktree, and [plan file](trackers.md#plans) for it, first match wins; the project `Status` is not read. Branch names and the approach marker are the [traces](trackers.md#traces) defined in [`src/traces.ts`](../src/traces.ts).

| Condition | Stage |
| --- | --- |
| issue closed, or work PR `<branchPrefix><id>-*` merged | `done` |
| work PR open, draft | `working` |
| work PR open, ready | `work_review` (waiting on you) |
| a live `work` session is on the issue, the checkout has its work worktree, or the plan file has a ticked step | `working` (`/devboard:work` running before its first push, started from the board or from your own session) |
| a live `plan` session is on the issue, and the plan file is missing or older than the session's start | `planning` (a plan or re-plan running) |
| a plan file exists | `plan_review` (plan ready, waiting on you) |
| anything else | `todo` |

- Working signals come before planning, so an idle plan session left open beside a work session doesn't pull the card back.
- Planning ends when the plan is written, not when its session ends, so a finished plan session doesn't hide **Work**; a re-plan that leaves the file untouched stays in Planning until its session is stopped.
- Another dev's board, which has neither the plan file nor the sessions, shows a planned issue as To Do until its work PR opens.
- When an issue has several work PRs (a resume), the open one wins, else the latest merged.

## Issue fields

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

## API

- `GET /api/state` returns `{ fetchedAt, rateLimit, issues, backlog, activity: { prs, error? }, error? }`.
- `GET /api/events` is an SSE stream that sends it on connect and on every change.
- `GET /api/plan/<n>` returns the issue's plan file as `{ markdown, updatedAt, steps }`, or 404 when this machine has none.
- A failed pipeline poll keeps the last good issues and sets `error`, and pauses every GitHub call (both polls and the refresh after a launch) until the token's GraphQL budget resets when it is spent, else for 5 minutes; `error` ends with the time it will retry.
- A failed activity poll keeps the last heatmap and backs off only itself for 5 minutes, so the issues keep refreshing; only a spent budget pauses every GitHub call, as above.

## Token and rate limit

- The server runs as its [profile](configuration.md#profiles): its `gh` uses the `GH_TOKEN` from the profile's `envFile`, which needs no `project` scope for the board; the skills' `devboard track` calls need it for `move` actions.
- GraphQL is limited to 5000 points an hour per token, not requests, and every devboard, preview, and session using the same token shares its budget.
- The pipeline query costs about 5 points, so a devboard spends about 300 an hour on it plus 60 or more on the heatmap (1 point a page); at the old 20 s cadence two devboards and their sessions ran the budget out.
- The pipeline query also asks for its `rateLimit` (`cost`, `limit`, `remaining`, `resetAt`): the server logs it on every poll, and the page header shows it after the last poll's time as a small bar that fills as the budget is used (amber past four fifths), with the reset time. A failed poll keeps the last reading.
