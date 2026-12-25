---
name: issue
description: Turn a short request into a small, well-scoped issue. Grounds the ask in the code, files only what was actually asked for, and asks before committing any added scope. Creates the issue through devboard and reports the URL, then stops. Use when the user runs `/devboard:issue <description>` or `/issue <description>`, or asks to file, create, or open a GitHub issue or ticket.
---

# File an issue

`/devboard:issue <short description>`

Turns a one-line request into a GitHub issue that captures exactly what was asked — no more. A tight ticket keeps the plan tight, so the job is to scope well, not to design the feature.

Run `devboard config workflow` once and use its keys ([Workflow settings](../../docs/repo-config.md#workflow-settings)). The issue is authored as the session's [account](../../docs/conventions.md#account-and-main). Filing needs no worktree, branch, or checkout changes.

## The rule that matters

**File only what was asked. Ask before adding anything else.**

The prompt is the scope. Everything it does not say — persistence, a mute button, mobile/touch support, keyboard accessibility, an accompanying setting, error states — is a *candidate*, not a commitment. Raise candidates as suggestions; one becomes part of the issue only after the user says yes.

Size the bias by the repo's **Scale** (a small team when not given): the smaller the team, the harder to bias toward the smallest change that satisfies the literal request. A slider is a slider, not a slider plus persistence plus a mute toggle, unless someone said so. Scope that creeps in here becomes plan steps and then code to maintain.

## 1. Preconditions

```bash
# the accounts devboard acts as (the profile's in an _rc session, or your own login)
devboard auth
```

If it exits 1, stop and report the fix it prints ([Preconditions](../../docs/conventions.md#preconditions)).

## 2. Understand the ask

Restate the request to yourself in one sentence: the single change the user wants. Then ground it lightly in the code: find the area's doc through the repo's docs map (**Docs**), skim it, and locate the component or endpoint involved. You need enough to name the current behaviour and where it lives, not to design the fix.

## 3. Separate the ask from the additions

List, for yourself, two buckets:

- **The ask**: what the prompt literally requests. This is the issue.
- **Candidates**: everything adjacent that the prompt did *not* request but a reader might assume — persistence across reloads, touch/mobile behaviour, keyboard support beyond the platform default, related settings, edge cases.

"A volume slider" does not imply persistence or muting; those are candidates. When in doubt, it is a candidate.

## 4. Ask before committing scope

If there are candidates worth raising, or the ask itself is ambiguous, ask the user before writing the issue (in Claude Code, `AskUserQuestion`). The candidates are discrete opt-ins, so ask them as one multi-select question (`multiSelect: true` in Claude Code), one option per candidate, each option's description saying what it adds and the rough cost. Anything not selected stays out, so make each label and description honest about the trade-off (e.g. "Touch/mobile support", described as "we've not needed mobile so far"). Use a second question only for a genuine ambiguity in the ask. In a harness with no question tool, ask in one message: the candidates as a numbered list the user picks any of, none picked meaning none, and wait for the answer.

Raise only the candidates that matter; do not manufacture options. Skip the question only when the request is unambiguous and there are no meaningful candidates — then file directly and say in your report that you kept to the literal ask.

Whatever the user confirms is in; everything else stays out. Do not smuggle a rejected candidate back in as a "Note".

## 5. Write the issue

Match the shape existing issues use, with the body in a scratchpad file so the markdown survives shell quoting.

```markdown
## Problem

<one short paragraph: the current behaviour and why it's a problem, grounded in the code from step 2>

## Expected

<one or two sentences: the confirmed change, and only that>

## Notes

<optional; only when there's something the implementer genuinely needs — a file, a constraint, a confirmed decision from step 4. Omit the section entirely if there's nothing real to say. Do not pad it with candidates the user did not approve.>
```

Keep it small and single-topic. If the request is really several features, file the smallest useful one and say in your report what you left out.

## 6. Create and report

```bash
devboard issue create --title "<concise imperative title>" --label "<label>" --body-file <scratchpad>/issue-body.md
devboard track filed <n>
```

Pick one label from the repo's set (`devboard issue labels`): usually `feature`, `bug`, `tech debt`, `visual`, or `documentation`. The title names the change plainly (`Add a volume slider to the audio player`). `<n>` is the `id=` that `devboard issue create` prints, and the URL its `url=`. If it exits 3, give the user the title, label, and body to file by hand, and stop as usual. A failed `devboard track` is one line, as [Moments](../../docs/conventions.md#moments) says.

Report in one or two lines: the issue URL, the one-sentence scope, and any candidates left out that can be added later. Then [hand off](../../docs/conventions.md#handing-off): link the card and name **Refine** (when product decisions are open) or **Plan**, once the issue is assigned, which puts it on the board.

Then stop. Do not plan or implement the issue; later stages start from devboard.
