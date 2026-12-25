---
name: design
description: Draw two to four distinct directions for a UI element on a design canvas artifact, built from the repo's own tokens (colours, type, spacing) and showing the relevant states, then ask which to build and stop with the pick. Never edits code. Use when the user runs `/devboard:design <element and goal>` or `/design <element and goal>`, asks to see design options, variations, or mockups for a piece of UI, or when another devboard skill (work, p, refine) reaches an open look-and-feel question.
---

# Design directions

`/devboard:design <element and goal>`

The input is a UI element plus the feedback or goal ("the issue card; the claim and stage are hard to tell apart"). The output is a pick and a canvas link, nothing else: no worktree, branch, commit, or GitHub write, and no code edit. That makes it the same step whether a user types it or [`work`](../work/ticket.md), [`p`](../p/SKILL.md), or [`refine`](../refine/SKILL.md) runs it. Where it sits in the flow is in [design-step.md](../../docs/workflow.md#design-step); repo specifics come from the repo's workflow settings: run `devboard config workflow` once and use its keys ([workflow-settings.md](../../docs/repo-config.md#workflow-settings)).

## When a caller runs it

A skill runs this step when both hold:

- The question is about look and feel: layout, colour, type, spacing, visual hierarchy, a component's shape or states.
- The answer is open: "the design is not great", "this feels cramped", "what should the empty state look like".

Do not run it when the feedback names the fix ("make the button blue", "use the smaller heading"): that is just done. Do not run it when nothing visual is being decided. When it applies, run it without asking "shall I draw options?" first.

## 1. Can this session publish?

Before anything else, check that the session has a tool that publishes a design canvas (in Claude Code, the claude.ai artifacts connector, whose `guide` called with intent `design` offers one). If not, or if publishing fails later, reply with exactly one line, `A design canvas cannot be published in this session.`, and stop. A calling skill then carries on as it would without this step. Do not substitute local HTML, ASCII, or alternatives described in prose.

## 2. Ground it

Find the element in the code, using the repo's docs map (**Docs**) when the place is not obvious. Read the tokens it uses from the repo: colours, type (families, sizes, weights), spacing, radii, shadows, in whatever holds them (CSS variables, a theme file, a Tailwind config, component styles). Note the states that matter for the goal: closed and open, empty, hover, selected, error, narrow width. Use the real values; never invent a palette.

## 3. Draw

Follow what `guide` returned to create the canvas. The canvas type and its file layout belong to the connector and vary by account, so do not hard-code a type slug or the steps after it.

Put two to four directions on the canvas:

- Each is a different idea, not a tweak of one: a reader should be able to say what each trades away.
- Each is a static mockup in plain HTML and CSS. No real components, no screenshots of the running app, and no dev stack.
- Each is labelled with a short name and one line on its trade-off, and shows its relevant states side by side.

A frame of the current design is welcome when it helps the comparison; it is not required.

## 4. Ask

Ask the user once (in Claude Code, `AskUserQuestion`). The question text carries the canvas URL as a bare link, since earlier text may not be on screen while the question is open. The options are the directions by name, the recommended one first, each description its trade-off. A free-text answer (Claude Code's built-in "Other") covers "none of these" and mixes. In a harness with no question tool, ask in one message with the link and the directions as numbered options, recommended first, and wait for the answer.

## 5. Stop with the pick

Reply in one or two lines: the picked direction (or the user's own words if they chose "Other") and the canvas URL, bare. Say that the link is private to its owner unless they share it.

If the answer is "none of these" with a new steer, draw one more round on the same canvas and ask again; otherwise stop. Never edit code: building the pick belongs to the calling skill, or to whatever the user asks next.
