---
type: Guide
title: Scouting for work
description: How /devboard:scout audits the repo for evidence-backed new work and how its findings are promoted into Backlog issues.
resource: ../skills/scout/SKILL.md
tags: [workflow, scout]
---

# Scouting for work

The [`scout`](../skills/scout/SKILL.md) skill keeps the Backlog fed with work that is worth doing. It proposes grounded findings, not ideas: on a small team the scarce resource is human judgment, so a firehose of plausible suggestions would make the real bottleneck worse. Every finding carries concrete evidence (file:line links into the scanned commit) and a concrete cost, and a human picks which ones become issues.

## Report → promote → Backlog

1. `/devboard:scout code` (or the Scout control on devboard) opens one issue labelled `scout`, titled `Scout: code <date>`, with up to five numbered findings. Report issues stay off the project board and out of devboard's Pipeline.
2. You comment the numbers to keep, with optional notes: `promote 2, 4: only the upload path`. Promote reads every comment on the report, whoever wrote it.
3. `/devboard:scout promote <report>` (or Promote on devboard) files each one through the [`issue`](../skills/issue/SKILL.md) skill's body shape into **Backlog**, comments `#<k> → #<new issue>` on the report, and closes it. Moving an issue on to To Do, or through [`/devboard:refine`](../skills/refine/SKILL.md) first, is a human call.

A closed report is the rejection log: any finding in it that the promote comment doesn't list was rejected, and later runs won't propose it again.

## The `code` lens

`/devboard:scout code` runs four categories: correctness & security, docs & tests, deps & performance, structure & duplication. `/devboard:scout code <category>` narrows to one, `/devboard:scout code "<text>"` takes any focus, and an area (a package, path, or feature) replaces the default scope.

The default scope is the code merged since the last full run. Each report's body starts with a hidden marker, `<!-- scout lens=code focus=… area=… base=<sha|none> head=<sha> -->`, where `head` is the `main` commit scanned; the next full run starts from the latest marker whose `focus` and `area` are both empty, so focused runs never move it. The first run has no base and is a whole-repo baseline. GitHub is the record; there is no local state.

## The finding bar

At most five per report, and zero is a valid report. Each finding is ticket-sized (or flagged `needs /refine` when bigger), has evidence and a cost (who is affected and how, or the ongoing time it costs), and is checked against open issues, the local plan folder, and closed scout reports first. No style nits, no speculative features. How hard to bias toward small comes from the repo's **Scale** ([repo-setup.md](./repo-setup.md)).

## Kill criterion

If fewer than about a third of findings get promoted over the first three reports, tighten the lenses or drop scouting.

## Adding a lens

A lens is one more file in the plugin's `skills/scout/` (next to `code.md`), plus a line in the skill's Dispatch list. It follows the report contract in `SKILL.md` and writes its own `lens=` into the marker.
