---
type: Reference
title: Handing off
description: How a skill that finishes a stage hands the next stage to a devboard button instead of naming the next skill.
resource: ../skills
tags: [workflow]
---

# Handing off

A skill that finishes a stage of an issue hands the next stage to devboard instead of naming the next skill, so each stage starts in a clean session.

- Its last reply runs `devboard link <issue>` and gives the URLs it prints (`local=` and `remote=`, bare and labelled), which open devboard with the issue's card highlighted.
- It names the card's button for the next stage:

| After | Button |
| --- | --- |
| `issue` | **Refine** then **Plan** (only **Plan** once refined on this machine), once the issue is assigned, which puts it on the board |
| `refine` | **Plan** |
| `p` | **Work** (which approves the plan) or **Re-plan**, with the plan page's URLs from `devboard link --plan <issue>` |
| `work` | **Serve** |

- If `devboard link` fails (devboard older than 0.5.0, or not installed), it names the button only.
- It never suggests running the next skill in the same session.
