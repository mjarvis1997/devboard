---
type: Reference
title: Session conventions
description: The rules every workflow skill shares - preconditions, account and main, worktrees, shell commands, claims, tracker moments, traces, commit messages, editing files, and handing off.
resource: ../skills
tags: [workflow]
---

# Session conventions

Each skill keeps its own steps and links here for the rules they share; the overview is [Workflow](workflow.md).

## Preconditions

A skill that talks to the issue host starts with:

```bash
command -v devboard
devboard auth
```

If `devboard` is not on `PATH`, stop and point at [Install](install.md#the-cli). If `devboard auth` exits 1, stop and report the fix it prints. Issues and PRs are reached only through `devboard issue …` and `devboard pr …` ([devboard's Issue and PR commands](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/cli.md#issue-and-pr-commands)). When a writing command exits 3, the code host can't do it: say so in one line, give the user the text and what to do by hand, and carry on.

## Account and main

A session started with `_rc` or from devboard acts as the account in the user's devboard [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/profiles.md), which may be a machine account; a plain `claude` session acts as the account the user's own `gh` and `git` use. No repo key names one. Either way the rules are the same: push only `<prefix>*` branches, never merge, never push `main`, even when the account could. `<prefix>` is what `devboard branch prefix` prints (the config's `branchPrefix`, `claude/` by default).

## Worktrees

A skill that needs its own checkout runs `devboard worktree add <name>` on its own and makes the printed path the session's working directory for everything after: in Claude Code, `EnterWorktree` with `path` set to it; elsewhere, `cd` there and run every later command from it. It lives under `.devboard/worktrees/` (ignored by git), detached at `origin/main`, and leaves the user's checkout alone. Then run the repo's **Worktree setup** unless the skill skips it; if it fails, stop and report. devboard reads a `work-<issue>` or `serve-<issue>` worktree's presence as that stage under way ([devboard's Worktrees](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/worktrees.md)).

To leave, return to the repo root (in Claude Code, `ExitWorktree` with `action: "keep"`, since it doesn't remove a worktree entered by path), then run `devboard worktree remove <name>`.

## Shell commands in a worktree

In Claude Code, a session inside a worktree it entered with `EnterWorktree` refuses any command that may run git in a form it can't verify stays in that worktree: git inside `$(…)` or backticks, values from shell variables, heredocs, `sh -c` of a computed string, and long multi-line scripts. Run git and helpers like `devboard branch` as plain commands, one value at a time, and use the printed value literally in the next command. Put anything longer in a repo script, as **Worktree setup** does.

## Claims

The claim is the issue's assignee, not a column. Before starting, read `assignees` from `devboard issue view <issue>` and the login `devboard me` prints:

- `/p` stops and asks if the issue is assigned to others and not to you, or has an open work PR (`devboard pr find <issue> --open`) and the run is not a re-plan.
- `/devboard:work` asks if it is assigned only to others.
- `/devboard:refine` refuses once a work PR or a local plan file exists.

## Moments

The skills never set a board column by name. At named moments they run `devboard track <moment> <issue>`, and the repo's `tracker` mapping in `devboard.json` says what each does (move the project's Status, comment, assign); with no mapping nothing is written ([devboard's Tracker](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/trackers.md#tracker)).

| Moment | Fired by |
| --- | --- |
| `filed` | `/devboard:issue`, or a refine split that still needs refining |
| `refined` | `/devboard:refine`, when the issue is ready to plan |
| `plan-started`, `plan-ready` | `/p` |
| `work-started`, `work-ready` | `/devboard:work` |

If `devboard track` prints a failure, say so in one line and carry on: the tracker is a signal to other devs, not a gate. A `move` needs a token with the `project` scope. `/devboard:setup` builds the mapping from the board's own states; this repo's moves Status through `Backlog`, `To Do`, `In Progress` (planning to ready PR) and `In Review`. devboard itself reads none of it ([Pipeline stages](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/pipeline.md)): an issue is on the board once assigned, and under Teammates when assigned only to another dev.

## Traces

devboard reads each issue's stage from the assignee, the `<prefix><issue>-<slug>` work branch and its PR, and the local plan file (whether it exists, its ticks, and the approach marker in its Decisions). The skills write them only through the `devboard` helpers (`branch work`, `branch prefix`, `approach-marker`, `plan path`) and fire moments with `devboard track`, so writer and reader share one formatter.

## Commit messages

By default each commit the `work` ticket flow writes has the subject `#<issue>: (<area>) <blurb>`, so `git log` shows what part of the repo it touched; a rework commit's blurb starts `address review: `. The areas, and how to pick them from the staged paths, are the repo's **Commit areas**; without that key the subject is `#<issue>: <blurb>`. `/devboard:no-plan` uses `(<area>) <blurb>`, with no issue. A repo whose **Commit format** states another rule uses it instead; the default `devboard init` writes is this one.

- `#144: (backend) Record ui_click events`
- `#149: (backend) address review: use the query builder`

## Editing files

With `permissions.blockReadsOutsideWorkingDirectories` on, Claude Code can't tell which files an in-place `sed -i`, `perl -i` or similar rewrite touches, so `auto` mode denies or prompts for it wherever it runs. Make file edits, such as ticking a plan step ✅, with the Edit tool.

## Handing off

A skill that finishes a stage hands the next one to a devboard button, so each stage starts in a clean session; it never suggests running the next skill in the same session. Its last reply runs `devboard link <issue>`, gives the `local=` and `remote=` URLs it prints, bare and labelled, and names the button. If `devboard link` fails, it names the button only.

| After | Button |
| --- | --- |
| `issue` | **Refine** then **Plan** (only **Plan** once refined on this machine), once the issue is assigned, which puts it on the board |
| `refine` | **Plan** |
| `p` | **Work** (which approves the plan) or **Re-plan**, with the plan page's URLs from `devboard link --plan <issue>` |
| `work` | **Serve** |
