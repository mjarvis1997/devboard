---
name: p
description: How to write, track, and finish implementation plans, kept as one markdown file per plan in the per-user plan folder that `devboard plan dir` prints, and how to plan a GitHub issue for the board. Use whenever the user asks to plan a feature, change, project, ticket, or issue, runs `/p` or `/p <issue-number>`, when a planning session is in progress, or when working through or updating an existing plan.
---

# Planning sessions

A planning session is any conversation whose output is a plan rather than code: the user asks to plan, design, or scope a piece of work, or you are in plan mode. The output is always written to disk in the format below, never left only in chat.

`/p <issue-number>`, or any request to plan a GitHub issue by number, is a ticket plan: follow [ticket.md](./ticket.md) as well as this file. Its plan is the file `devboard plan path <issue>` prints, which the board shows and `/devboard:work <issue>` implements once the user clicks **Work**.

## Where plans live

Plans are local files in a per-user folder outside the checkout, never committed. `devboard plan dir` prints the repo's folder (creating it); `devboard plan path <issue>` prints a ticket plan's file in it. Always take paths from these helpers, never build them by hand ([Plans](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#plans)).

- A ticket plan is `issue-<n>.md`. A re-plan rewrites the same file.
- A plan with no issue is `<dir>/YYYY-MM-DD-<slug>.md`, using the date the plan was started and a short slug. The board never shows these.

## The plan file

A plan is one markdown file. Anyone (including a fresh Claude session) should be able to read it and understand what the plan is for and how far along it is. It contains, in this order:

1. A title and a short summary of the goal.
2. `## Context`: the problem, relevant background, and links to the repo docs or code paths that matter. A ticket plan starts it with the issue link.
3. `## Scope`: what is in and, just as importantly, what is explicitly out.
4. `## Decisions`: choices made during planning and why (alternatives considered, trade-offs). When an open decision is about [look and feel and leaves the answer open](../design/SKILL.md#when-a-caller-runs-it), run the [design step](../design/SKILL.md) before writing the steps, wait for the pick, and write the plan for that direction; Decisions then records the pick, the directions not taken in a line each, and the canvas link. If the design step says it cannot publish, decide as you would without it.
5. `## Steps`: a checklist with one entry per step, linking to its section. Example:

```markdown
## Steps

- [ ] [1. Add cache schema](#step-1)
- [ ] [2. Build the download queue](#step-2)
- [ ] [3. Fall back to cached audio in the player](#step-3)
```

6. One `## Step <n>: <title>` section per step, in order. The board's plan page gives each the id `step-<n>`, so the checklist links jump to it.

Keep steps at the granularity of "one focused work session": small enough to finish and verify in one go, large enough to be a meaningful unit of progress.

## Step sections

Each step section must stand on its own: a fresh session given only the plan's top sections and this step should be able to do the work. Each has:

- `### Goal`: what is true when this step is done.
- `### Tasks`: the concrete changes, with the files, functions, and commands involved.
- `### Verification`: how the user (or you) confirms the step works. Tests to run, behaviour to check, screens to look at.
- `### Notes`: dependencies on earlier steps, open questions, or things deliberately deferred to a later step.

## Tracking progress

- When you finish the work for a step (its tasks are done and its **Verification** checks pass), tick it in the Steps checklist: `- [✅] [3. ...](#step-3)`. Use the Edit tool, not `sed -i` ([Limits](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md#limits)). Do this as you go: the board reads progress from these ticks.
- A step you could not finish stays unticked; say what is missing in its **Notes** so the next session can pick it up.
- When a plan changes mid-flight (a step is split, dropped, or reordered), update the step sections and the checklist together so they never disagree.
- A finished plan stays where it is, as history; the board still links it from the done card.

## Working from an existing plan

When asked to implement a step, read the plan's top sections first, then the step. Work the steps in order; do not skip ahead past an unfinished step unless the user says otherwise.
