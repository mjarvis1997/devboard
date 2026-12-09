---
name: p
description: How to write, track, and finish implementation plans in this repo (the plans/todo and plans/done folders), and how to turn a GitHub issue into a plan published as a PR. Use whenever the user asks to plan a feature, change, project, ticket, or issue, runs `/p` or `/p <issue-number>`, when a planning session is in progress, or when working through or updating an existing plan.
---

# Planning sessions

A planning session is any conversation whose output is a plan rather than code: the user asks to plan, design, or scope a piece of work, or you are in plan mode. The output is always written to disk in the layout below, never left only in chat.

`/p <issue-number>`, or any request to plan a GitHub issue by number, is a ticket plan: follow [ticket.md](./ticket.md) as well as this file. It publishes the plan as a PR on the plan branch (`devboard branch plan <issue>`) that `/devboard:work <issue>` later implements.

## Layout

Every plan is a named subfolder under `plans/todo/`. It holds one `OVERVIEW.md` plus one markdown file per step:

```
plans/todo/2026-09-05-offline-playback/
├── OVERVIEW.md            purpose, scope, context, decisions, step checklist
├── 01-cache-schema.md     step 1
├── 02-download-queue.md   step 2
└── 03-player-fallback.md  step 3
```

- Name the folder `YYYY-MM-DD-short-slug` using the date the plan was started.
- Name step files with a zero-padded number prefix and a short slug: `01-`, `02-`, and so on. The number is the execution order.
- Keep steps at the granularity of "one focused work session": small enough to finish and verify in one go, large enough to be a meaningful unit of progress.

## OVERVIEW.md

`OVERVIEW.md` is the entry point. Anyone (including a fresh Claude session) should be able to read it and understand what the plan is for and how far along it is. It contains, in this order:

1. A title and a short summary of the goal.
2. **Context**: the problem, relevant background, and links to the repo docs or code paths that matter.
3. **Scope**: what is in and, just as importantly, what is explicitly out.
4. **Decisions**: choices made during planning and why (alternatives considered, trade-offs). When an open decision is about [look and feel and leaves the answer open](../design/SKILL.md#when-a-caller-runs-it), run the [design step](../design/SKILL.md) before writing the steps, wait for the pick, and write the plan for that direction; Decisions then records the pick, the directions not taken in a line each, and the canvas link. If the design step says it cannot publish, decide as you would without it.
5. **Steps**: a checklist with one entry per step file, linking to the file. Example:

```markdown
## Steps

- [ ] [1. Add cache schema](./01-cache-schema.md)
- [ ] [2. Build the download queue](./02-download-queue.md)
- [ ] [3. Fall back to cached audio in the player](./03-player-fallback.md)
```

Detailed instructions for a step live in the step file, not in `OVERVIEW.md`.

## Step files

Each step file must stand on its own: a fresh session given only `OVERVIEW.md` and this file should be able to do the work. Include:

- **Goal**: what is true when this step is done.
- **Tasks**: the concrete changes, with the files, functions, and commands involved.
- **Verification**: how the user (or you) confirms the step works. Tests to run, behaviour to check, screens to look at.
- **Notes**: dependencies on earlier steps, open questions, or things deliberately deferred to a later step.

## Tracking progress

- When you finish the work for a step (its tasks are done and its **Verification** checks pass), mark it with a green checkmark (✅) in the `OVERVIEW.md` checklist. Do this as you go, so the overview always shows where things are at.
- A step you could not finish stays unchecked; say what is missing in the step file's **Notes** so the next session can pick it up.
- When a plan changes mid-flight (a step is split, dropped, or reordered), update the step files and the checklist together so they never disagree.
- When every step is ✅, move the whole folder from `plans/todo/` to `plans/done/` in the same change. The user's review of the resulting branch or PR is the approval; do not wait for a separate sign-off before moving it.

## Working from an existing plan

When asked to implement a step, read `OVERVIEW.md` first, then the step file. Work the steps in order; do not skip ahead past an unfinished step unless the user says otherwise.

## Legacy single-file plans

Plans created before this layout are single markdown files directly in `plans/todo/` or `plans/done/`. Leave them in that format. Do not convert them, and when updating one, follow its existing structure. Only new plans use the folder layout.
