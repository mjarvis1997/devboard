---
name: scout
description: Audit the repo for meaningful new work and propose at most five evidence-backed findings in one `scout` report issue, or promote the findings the user picked from a report into Backlog issues. Use when the user runs `/devboard:scout code [<category> | "<focus>"] [<area>]` or `/devboard:scout promote <report>` (or `/scout …`), or asks to scout, audit, or look for new work to file.
---

# Scout for work

`/devboard:scout code [<category> | "<focus>"] [<area>]` · `/devboard:scout promote <report>`

Scouting proposes grounded findings, not ideas: each one has concrete evidence and a concrete cost, and a human decides what becomes an issue. Background, the finding bar, and the kill criterion are in [scout.md](${CLAUDE_PLUGIN_ROOT}/docs/scout.md). Repo specifics (the docs map, **Scale**) come from the repo's workflow settings: run `devboard config workflow` once and use its keys, or, when it exits 1, the `## Ticket workflow` section of the repo's `CLAUDE.md` ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#3-the-workflow-settings)).

Needs no worktree, branch, or checkout changes: it reads `origin/main` and edits GitHub only. Run `git fetch origin main` first.

## Dispatch

- `code ...` → [code.md](./code.md)
- `promote <n>` → [promote.md](./promote.md)
- anything else, or nothing → reply with the usage line above and stop.

A new lens is a new file here plus a line in this list.

## Report contract (all lenses)

At most 5 findings; zero is a valid report and says so. Each finding has:

- a number and a one-line title;
- its category;
- **evidence**: file:line links to the scanned commit (`https://github.com/<owner>/<repo>/blob/<head>/<path>#L<n>`), or other concrete evidence;
- **cost**: who is affected and how, or the ongoing time cost;
- **size**: `ticket` or `needs /refine`;
- **fix**: one line suggesting the fix.

No style nits, no speculative features. If a candidate's cost is "it would be nicer", drop it. Weigh cost against the repo's **Scale**: the scarce resource on a small team is human judgment.

### Dedupe before reporting

Drop anything already covered by:

- an open issue (`gh issue list --state open --limit 200`);
- a plan in the plan folder `devboard plan dir` prints (`issue-*.md` and any ticketless plan);
- a finding in a closed scout report that wasn't promoted (`gh issue list --label scout --state closed --json number,body,comments`; the promote comment lists what was promoted, everything else was rejected).

### Run marker

The report body's first line is a hidden marker:

```
<!-- scout lens=<lens> focus=<category or text, or empty> area=<area, or empty> base=<sha|none> head=<sha> -->
```

`head` is the `origin/main` commit scanned; `base` is where the scan started, `none` for a whole-repo baseline. Past runs are found by parsing it from `gh issue list --label scout --state all --json number,body,createdAt`; there is no local state.

### The report issue

- Title `Scout: <lens> <YYYY-MM-DD>`, plus the focus or area if given.
- Label `scout`. Do not add it to the project board.
- Body: the marker, the scope covered (the commit range, or "whole-repo baseline"), the numbered findings, and a closing line on how to promote: comment the finding numbers with optional notes (`promote 2, 4: <note>`), then run `/devboard:scout promote <n>` or click Promote on devboard.

Write the body to a scratchpad file and `gh issue create --label scout --title ... --body-file ...`. Report the URL in one line and stop.
