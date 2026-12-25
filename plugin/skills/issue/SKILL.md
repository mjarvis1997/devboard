---
name: issue
description: Turn a short request into a small, well-scoped issue. Grounds the ask in the code, files only what was actually asked for, and asks before committing any added scope. Creates the issue through devboard and reports the URL, then stops. Use when the user runs `/devboard:issue <description>` or `/issue <description>`, or asks to file, create, or open a GitHub issue or ticket.
---

# File an issue

`/devboard:issue <short description>`

Turns a one-line request into a GitHub issue that captures exactly what was asked — no more. It is the stage before `/p <issue>`: a tight ticket keeps the plan tight, so the job here is to scope well, not to design the feature.

Repo specifics come from the repo's workflow settings: run `devboard config workflow` once and use its keys ([workflow-settings.md](../../docs/repo-config.md#workflow-settings)). In a session started with `_rc`, devboard acts as the profile's account and the issue is authored as that account. Filing an issue needs nothing else — no worktree, no branch, no checkout changes.

## The rule that matters

**File only what was asked. Ask before adding anything else.**

The prompt is the scope. Everything the prompt does not say — persistence, a mute button, mobile/touch support, keyboard accessibility, an accompanying setting, error states — is a *candidate*, not a commitment. Do not write candidates into the issue as requirements. You may raise them as suggestions, but a suggestion becomes part of the issue only after the user says yes.

Size the bias by the repo's **Scale** (a small team when it is not given): the smaller the team, the harder to bias toward the smallest change that satisfies the literal request. A slider is a slider; it is not a slider plus persistence plus a mute toggle plus a mobile audit unless someone said so. Scope that creeps in here becomes plan steps and then code the team has to maintain.

## 1. Preconditions

```bash
# the accounts devboard acts as (the profile's in an _rc session, or your own login)
devboard auth
```

If it exits 1, stop and report the fix it prints.

## 2. Understand the ask

Restate the request to yourself in one sentence: the single change the user wants. Then ground it in the code so the issue is concrete, not hand-wavy — but keep this light. Use the repo's docs map (**Docs**) to find the doc for the area, skim it, and locate the component or endpoint involved. You need enough to name the current behaviour and where it lives, not enough to design the fix.

## 3. Separate the ask from the additions

List, for yourself, two buckets:

- **The ask**: what the prompt literally requests. This is the issue.
- **Candidates**: everything adjacent that the prompt did *not* request but a reader might assume — persistence across reloads, a mute toggle, touch/mobile behaviour, keyboard support beyond the platform default, related settings, edge cases.

Be honest about which bucket each item is in. "A volume slider" does not imply persistence or muting; those are candidates. When in doubt, it is a candidate.

## 4. Ask before committing scope

If there are candidates worth raising, or the ask itself is ambiguous, ask the user before writing the issue (in Claude Code, `AskUserQuestion`). The candidates are discrete opt-ins, so ask them as one multi-select question (`multiSelect: true` in Claude Code), one option per candidate, each option's description saying what it adds and the rough cost. Anything the user does not select stays out — that is the default, so make the label and description honest about the trade-off (e.g. an option "Touch/mobile support" described as "we've not needed mobile so far"). Use a second question only for a genuine ambiguity in the ask itself. In a harness with no question tool, ask in one message: the candidates as a numbered list the user picks any of, none picked meaning none, and wait for the answer.

Keep it to the candidates that matter; do not manufacture options to fill the menu. Only skip the question when the request is already unambiguous and self-contained and there are no meaningful candidates — then file it directly and note in your report that you kept it to the literal ask.

Whatever the user confirms is in; everything else stays out. Do not smuggle a rejected candidate back in as a "Note".

## 5. Write the issue

Match the shape existing issues use. Write the body to a scratchpad file first so the markdown survives shell quoting.

```markdown
## Problem

<one short paragraph: the current behaviour and why it's a problem, grounded in the code from step 2>

## Expected

<one or two sentences: the confirmed change, and only that>

## Notes

<optional; only when there's something the implementer genuinely needs — a file, a constraint, a confirmed decision from step 4. Omit the section entirely if there's nothing real to say. Do not pad it with candidates the user did not approve.>
```

Keep it small and single-topic. If the request is really several features, file the smallest useful one and say in your report what you left out, rather than bundling them.

## 6. Create and report

```bash
devboard issue create --title "<concise imperative title>" --label "<label>" --body-file <scratchpad>/issue-body.md
devboard track filed <n>
```

Pick one label that fits from the repo's set (`devboard issue labels`): usually `feature`, `bug`, `tech debt`, `visual`, or `documentation`. Use the title to name the change plainly (`Add a volume slider to the audio player`), not to describe the problem. `<n>` is the `id=` that `devboard issue create` prints, and the issue URL its `url=`. If it exits 3, the tracker can't file issues: give the user the title, label, and body to file by hand, and stop as usual; `devboard track` runs what the repo's `tracker` maps to `filed`, and if it prints a failure or `devboard` is not on `PATH`, say so in one line and carry on.

Then report to the user in one or two lines: the issue URL, the one-sentence scope you filed, and — if you dropped candidates — a note that they were left out and can be added later. Then hand off to devboard as [handing-off.md](../../docs/conventions.md#handing-off) describes: link the new issue's card and name **Refine** (when product decisions are still open) or **Plan**, once the issue is assigned (assigning puts it on the board).

Then stop. Do not plan or implement the issue; later stages start from devboard.
