# 4. Skills, docs, and release

## Goal

The `p` and `work` skills write, read, and tick the local plan file. No skill, template, or doc mentions plan PRs, `claude/plan-<n>`, committed `plans/` folders, plan rejection, or step comments. `purpose.md` states the new approval and statelessness rules. This repo no longer has a `plans/` folder, and the package is bumped to 0.15.0.

## Tasks

- `plugin/skills/p/SKILL.md`: the layout section becomes the single-document format from OVERVIEW **Decisions**, written to `devboard plan dir`. A ticketless plan is `<dir>/YYYY-MM-DD-<slug>.md`. Keep the content rules (Goal/Tasks/Verification/Notes per step, one focused session per step) and the tracking rules (tick `- [✅]` with the Edit tool). Drop "move to `plans/done/`": a finished plan stays where it is. Remove the legacy-single-file section. Update the frontmatter description.
- `plugin/skills/p/ticket.md`:
  - Keep the `plan-<issue>` worktree only for reading the latest `origin/main`. Write the plan to `devboard plan path <issue>`; no branch, commit, push, PR, or issue comment.
  - Status `In Progress` at the start and `In Review` at the end, as today.
  - A **re-plan** is when the file exists: show the user the plan's title and steps, ask what to change (in the session; nothing is read from GitHub), revise the file, and set `In Review`.
  - When Decisions offers approaches, put the `devboard approach-marker` line in Decisions, and leave the pick for work time.
  - The report gives the plan page URL (`devboard link <issue>` URLs with `/#<n>` swapped for `/plan/<n>`, or add a `--plan` flag to `devboard link` in this step if that is simpler and tested). Hand off with **Work** (approves the plan) or **Re-plan**.
  - `ExitWorktree` remove needs no `discard_changes`.
- `plugin/skills/work/SKILL.md`: local mode takes a plan file (`/devboard:work <plan file>` or a slug in `devboard plan dir`) and works it in the current checkout. Ticks go to the file outside the checkout. Drop the `plans/done/` move.
- `plugin/skills/work/ticket.md`:
  - Preconditions: the plan file at `devboard plan path <issue>` must exist (otherwise stop and say to click **Plan**). If it carries the approach marker, ask which approach before starting, and record the pick in the plan's Decisions.
  - Branch from `devboard branch work <issue> <issue title>`.
  - Tick the local file as each step lands. Remove `devboard step` and the PR step comments.
  - The PR body is a short summary (what changed, anything the reviewer must know, `Closes #<issue>`), with no plan link or copy.
  - Remove the `plans/done` move and its commit. A resume finds the first unticked step in the local file.
- Other skills: `dev-help` (the flow summary), `refine`, `scout`, `serve`, `no-plan`, and `setup` (stop creating `plans/todo`/`plans/done`; the CLAUDE.md sections it writes drop **Planning sessions**). Grep `plugin/` for `plan PR`, `plan-<`, `plans/`, `step <`, and `branch plan`, and fix every hit.
- `plugin/docs/workflow.md`:
  - Rewrite the intro, the **Lifecycle** steps 2–4 and 6, **Project board status** (In Review without a work PR = plan ready), the "where to read what" table (the plan → the board's plan page; progress → the card and the plan page), **Traces**, **Commit messages** (no `(plan)` commits), **Handing off**, and the **Plan first** guardrail (Work click is the approval).
  - Add a **Limits** bullet: plans live only on the planner's machine; a plain `claude` session may ask before editing the plan folder.
- `plugin/docs/repo-setup.md`, `plugin/docs/scout.md`, and `plugin/templates/docs/dev/claude-ticket-workflow.md`: remove the `plans/` folders and plan-PR wording.
- `docs/purpose.md`:
  - The **Opinionated process** method line: write the plan, approve it by starting work.
  - **Merge is the approval** covers only the work PR merge; the Work click approves the plan.
  - **Stateless** gains the exception: unworked and finished plans live on the planner's machine, so a second developer's board does not see them, and a wiped laptop loses them.
- This repo:
  - `CLAUDE.md`: remove **Planning sessions**, and point **Docs**/**Try it** at nothing plan-specific.
  - `docs/dev/claude-ticket-workflow.md`: drop the `(plan)` commit area.
  - Delete `plans/` (both `.gitkeep` files and this plan's folder, which is deleted, not moved to `plans/done/`; see OVERVIEW **Decisions**).
- Logs: a bullet under `## 2026-12-10` in `docs/log.md`, `plugin/docs/log.md`, and `devboard/docs/log.md`. The devboard bullet carries the upgrade note: "finish or re-plan in-flight tickets before upgrading; committed `plans/` folders are no longer read".
- Version: bump `devboard/package.json` to `0.15.0` as its own commit, `(devboard) Bump version to 0.15.0`. Bump again from `main` if `main` has moved past 0.14.x by rebase time.

## Verification

- `bun test` (including `okf.test.ts` for all three bundles) and `bun run typecheck` in `devboard/`. Run `bash -n` on any shell template touched, and `claude plugin validate .` and `claude plugin validate ./plugin` from the root.
- `grep -rn "plan PR\|claude/plan-\|plans/todo\|plans/done\|Step .*/.* done\|branch plan" plugin docs devboard/docs devboard/src CLAUDE.md README.md` finds nothing but the upgrade note.
- In the PR, read the rewritten `p/ticket.md`, `work/ticket.md`, workflow.md **Lifecycle**, and `purpose.md` principles end to end.
- With the branch previewed (`bun run --cwd devboard preview --root <this checkout>`, http://localhost:4310 or the tailnet host on 4310), run the new flow on a throwaway issue: **Plan** writes `issue-<n>.md` and the card shows Plan ready with a working `plan` page; **Re-plan** asks what to change; **Work** ticks the file and the step bar moves; the work PR body is a short summary.

## Notes

- Depends on steps 1–3: the helpers, stages, and page the skills point at.
- Skill edits under `plugin/` are not under `.claude/`, so `auto` mode can make them.
- The session working this plan runs the installed (old) `work` skill, which expects to move this folder to `plans/done/`. This step deletes it instead, as recorded in OVERVIEW **Decisions**.
