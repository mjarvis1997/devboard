---
type: Reference
title: Tracker moments
description: The moments the skills fire with devboard track, how a repo maps them to board changes, how an issue is claimed, and the traces devboard reads an issue's stage from.
resource: ../skills
tags: [workflow, tracker]
---

# Tracker moments

The skills never set a board column by name. At named moments they run `devboard track <moment> <issue>`; what each does (move the project's Status, comment, assign) is the repo's `tracker` mapping in `devboard.json`. With no mapping nothing is written ([devboard's Tracker](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/trackers.md#tracker)).

| Moment | Fired by |
| --- | --- |
| `filed` | `/devboard:issue`, or a refine split that still needs refining |
| `refined` | `/devboard:refine`, when the issue is ready to plan |
| `plan-started`, `plan-ready` | `/p` |
| `work-started`, `work-ready` | `/devboard:work` |

- `/devboard:setup` builds the mapping from the board's own states. This repo's keeps a Status column in step: `Backlog`, `To Do`, `In Progress` from the start of planning until the work PR is ready, and `In Review` while that PR waits for a human (a ready plan leaves it `In Progress`).
- devboard reads none of it: an open issue is on the board once it is assigned, and one assigned only to another dev shows under Teammates ([Pipeline stages](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/pipeline.md)).
- A failed tracker action is reported in one line and the session carries on. A `move` needs a token with the `project` scope and access to the project.

## Claims

The claim is the assignee, not a column.

- `/p` stops and asks if the issue is assigned to others and not to you, or has an open work PR and the run is not a re-plan.
- `/devboard:work` asks if it is assigned only to others.
- `/devboard:refine` refuses once a work PR or a local plan file exists.

## Traces

devboard reads each issue's stage from:

- the assignee;
- the `<prefix><issue>-<slug>` work branch and its PR (`<prefix>` is the config's `branchPrefix`, `claude/` by default);
- the local plan file: whether it exists, its ticks, and the approach marker in its Decisions.

The skills write them through the `devboard` helpers (`branch work`, `branch prefix`, `approach-marker`, `plan path`), never by hand, so writer and reader share one formatter, and fire moments with `devboard track`.
