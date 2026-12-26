---
type: Reference
title: Trackers, traces, plans, worktrees
description: Read when mapping workflow moments to tracker actions (devboard track), setting up the project board, working on the tracker and code-host seams, or on what the skills leave for the board to read (issue ids, work branches, the approach marker, refined markers, plan files, session worktrees and devboard worktree add|remove).
resource: ../src/hosts.ts
tags: [devboard, tracker, github, traces, plans, worktrees]
---

# Trackers, traces, plans, worktrees

devboard reaches issues only through the configured issue tracker and PRs only through the configured code host, the two seams in [`src/hosts.ts`](../src/hosts.ts).

- **Tracker**: lists open and recently closed issues and runs the [tracker](#tracker) actions it supports (`move`, `comment`, `assign`, which also claims an issue on launch and assigns it from Backlog).
- **Code host**: lists work PRs and merged PRs, reports the API budget for the page header, and runs the PR actions it supports (`create`, `ready`, `edit`, `comment`, `reply`, and `review`, a comment review with inline comments).
- Failures from either are one error type with a reason (`unauthenticated`, `not-found`, `unsupported`, `rate-limited` with when to retry, or `failed`); the board's backoff waits out a rate limit's reset.
- GitHub is the only kind of either for now ([`src/github/`](../src/github)); both run `gh` and share one GraphQL request per poll.
- The skills reach both through the [issue and PR commands](cli.md#issue-and-pr-commands).

## Tracker

The skills never set a project field by name. At each workflow moment they run `devboard track <moment> <issue>`, which runs the actions `tracker` maps to that moment, in order ([`src/tracker.ts`](../src/tracker.ts)). With no `tracker`, or the moment missing from it, nothing is written.

| Moment | Fired by |
| --- | --- |
| `filed` | `/devboard:issue` after creating an issue, `/refine` for split children that still need refining |
| `refined` | `/refine` when the issue is ready to plan, and for split children that are ready |
| `plan-started`, `plan-ready` | `/p` at its claim, and once the plan file is written (a re-plan fires both) |
| `work-started`, `work-ready` | `/work` at its claim, and after the PR is marked ready |

`refined` first records the issue as refined on this machine ([Traces](#traces)): in any repo, with or without a config, whatever `tracker` maps. It prints `#18 refined: recorded on this machine`, or a failure on stderr, still exiting 0.

Each action is an object with one key:

- `move`: `{ "field": "<name>", "option": "<name>" }` sets a single-select field of the `issues.project` board, adding the issue to the board first if needed. `field` defaults to `Status`; names match exactly.
- `comment`: `"<text>"` comments the text on the issue, as is.
- `assign`: `"<login>"` adds an assignee; `"me"` is the dev as `devboard me` prints it (on GitHub `$GITHUB_USERNAME`, else the machine's own `gh` login), not `gh`'s `@me`, which in a session is often the bot account.

Errors and output:

- Config errors: unknown moments or action keys, empty strings, and an action the tracker kind can't run (`tracker.plan-started[0]: move is not supported by the <kind> tracker`).
- `track` prints one line per action (`#18 plan-started: Status → In Progress`, `… assigned mjarvis1997`, `… commented`), and a failed one as `#18 plan-started: Status → In Progress failed: <reason>` on stderr before going on.
- In a session with `DEVBOARD_PORT` (board-launched, or `rc` in a set-up repo), `track` then tells that board the moment, under the repo's prefix (`DEVBOARD_REPO`, else the checkout's `<owner>/<repo>`) ([server.md](server.md#moments)) and prints its answer, such as `#56 review started (autoReview once)`; no board, an error, or no answer within 10 s prints nothing.
- Exits 0 for any known moment, so a skill never stops on a tracker error or an unreachable board; 1 for an unknown moment.

Setting up the mapping:

- `/devboard:setup` builds it from the board's own states ([`devboard issue states`](cli.md#issue-and-pr-commands)), asking which state each moment moves to, or none.
- This repo's: `filed` → `Backlog`, `refined` → `To Do`, `plan-started` and `work-started` → `In Progress`, `work-ready` → `In Review`, each a `move` on `Status`. `plan-ready` has no action, so the issue stays `In Progress` while its plan waits for approval: `In Review` means finished work waiting for review, as on an agile board.

## Project board

- Found by exact title, case included, among the repo owner's projects: it must equal `issues.project`.
- The board page never reads it: stages come from the work PR, assignment, and this machine's sessions and plan file ([Pipeline](board.md#pipeline)); only `move` actions write to it.
- devboard needs no option names of its own: set up the states by hand, as on any tracker, and the mapping names yours, matched exactly.
- The sessions' account needs Write on the board ([repo-config.md](../../plugin/docs/repo-config.md#the-board)). [Doctor](cli.md#doctor) fails when a `move` names a field or option the board lacks.
- `devboard status <n> [<status>]` prints or sets an issue's Status by hand.

## Traces

devboard reads workflow state from what the skills leave on GitHub and on the machine. Each trace has one formatter and one parser in [`src/traces.ts`](../src/traces.ts), tested against each other, and a `devboard` helper that writes it; the plugin's skills write every trace through the helpers, never by hand. The helpers run `gh` in the repo root with whatever token it has, and read the project from `devboard.json`.

| Trace | Format | Helper |
| --- | --- | --- |
| work branch | `<branchPrefix><id>-<slug>` (`claude/` by default), the slug lower-cased words joined by `-`, at most 40 characters | `devboard branch work <id> <title…>`; `devboard branch prefix` prints the prefix, `claude/` in a repo with no config |
| approach marker in a plan's Decisions | `Choose an approach when work starts` | `devboard approach-marker` |
| work worktree | `.devboard/worktrees/work-<id>` in the checkout; `.claude/worktrees/work-<id>` is still read ([Before 0.33](#before-033)) | `devboard worktree add work-<id>` ([Worktrees](#worktrees)) |
| refined marker | an empty file `~/.devboard/refined/<repoKey>/issue-<id>`, keyed like [plans](#plans); per machine and never cleared, read by the board's `refined` field ([Issue fields](board.md#issue-fields)) and `devboard issue view` | `devboard track refined <id>`, in any repo, whatever the tracker maps |
| plan file | `issue-<id>.md` in the plan folder ([Plans](#plans)) | `devboard plan path <id>` prints its path; the skill writes the file |
| tracker actions (written, not read by the board) | whatever the repo's [`tracker`](#tracker) maps to the moment: project fields, comments, assignees | `devboard track <moment> <id>` |

### Issue ids

An issue is named by its **issue id**, a string ([`src/issueId.ts`](../src/issueId.ts)): a GitHub issue's number (`38`, no leading zeros) or a tracker key (`ENG-45`: letters, digits, and `_`, then `-` and digits). The shape keeps it safe in session names, paths, and URLs and readable back out of a work branch. The page shows `#38` for a number and the bare key otherwise; the CLI, the API, the plan page, lock files, and the launch script accept either.

## Plans

A plan is one markdown file in a per-user folder outside the checkout ([`src/plans.ts`](../src/plans.ts)).

- Folder: `~/.devboard/plans/<owner>/<repo>/`. `<owner>/<repo>` comes from the `origin` remote (the https and ssh GitHub forms), so every clone and worktree shares one folder, found without network; with no GitHub `origin` it is `local/<checkout directory name>`.
- A ticket's plan is `issue-<id>.md`; a ticketless one `YYYY-MM-DD-<slug>.md`. The board reads only `issue-*.md`. A re-plan rewrites the same file.
- [`plan dir` and `plan path`](cli.md#plan) print the folder and an issue's file.

### The file

- A title and summary, `## Context` (the issue link first), `## Scope`, `## Decisions`, `## Steps` (the checklist, each entry linking `#step-<n>`), then one `## Step <n>: <title>` per step with `### Goal`, `### Tasks`, `### Verification`, and `### Notes`.
- A step is ticked `- [✅]` (`[x]` also counts). devboard reads only the checklist under `## Steps`, and the approach marker anywhere in the file.

### Permissions

Sessions `rc` or the board starts run in auto mode, which lets them edit plans outside the checkout without a prompt. They don't get `--add-dir <plan folder>`: Claude Code asks to trust such a folder on every start, and a board-launched session can't answer.

## Worktrees

Skill sessions each work in a worktree under `.devboard/worktrees/` in the main checkout, never switching or dirtying the dev's own checkout ([`src/worktrees.ts`](../src/worktrees.ts)).

- Names: `work-<id>`, `plan-<id>`, `serve-<id>`, `review-<id>`, or `no-plan-<slug>`; any other is refused, so nothing is written outside the folder.
- The folder is git-ignored ([doctor](cli.md#doctor) checks).
- Inside the checkout so they are within the folder the session started in, where harnesses scope a session's edits and sandbox. Any harness can make one: entering and leaving it is the session's job.

### Commands

- `devboard worktree add <name> [<ref>]` fetches `origin`, adds the worktree detached at `<ref>` (default: origin's default branch), and prints its absolute path; an existing one is reused as it is and its path printed. Detached, so the session's `git switch -c` names the branch and no stray branch is left.
- `devboard worktree remove <name>` removes it, even with changes or locked, then runs `git worktree prune`; a no-op when it is gone.
- Both work from the checkout or inside any of its worktrees.

### Before 0.33

Sessions before 0.33 made worktrees under `.claude/worktrees/` with Claude Code's `EnterWorktree`; devboard still reads a work worktree there, and Stop serving still removes a serve worktree there.
