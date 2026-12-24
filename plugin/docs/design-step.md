---
type: Reference
title: Design step
description: How the design skill settles an open look-and-feel question with two to four directions on a canvas, and where work, p and refine run it.
resource: ../skills/design/SKILL.md
tags: [workflow, design]
---

# Design step

When the open question is how something looks, the [`design`](../skills/design/SKILL.md) skill answers it with pictures instead of a guess.

- Publishes a design canvas artifact, private to its owner, with two to four distinct directions drawn as static mockups from the repo's own tokens (colours, type, spacing) in their relevant states.
- Asks in the session which to build; returns the pick and the canvas link. Never edits code.
- Can be typed: `/devboard:design <element and goal>`.
- A session that cannot publish artifacts says so in one line, and the caller carries on as it would without the step. There is no other output format.

## Where it runs

On its own, without asking first, wherever a look-and-feel question is open and the feedback does not already name the fix. Each caller records the pick with the canvas link where it already writes:

| Caller | When | Pick recorded in |
| --- | --- | --- |
| `work` | rework after review, before code changes | the rework PR comment |
| `p` | before the steps are written | the plan's Decisions |
| `refine` | as one of its question rounds | the refined issue's Decisions |
