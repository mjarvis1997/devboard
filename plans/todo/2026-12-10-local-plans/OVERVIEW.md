# Keep plans as local per-user files and retire plan PRs

A plan becomes one markdown file in a per-user folder outside the checkout. The board reads it to show "plan ready", renders it as a page reachable over the tailnet, and reads step progress from its checklist. Clicking **Work** approves it. The plan PR, the `claude/plan-<n>` branch, the committed `plans/` folder, plan rejection, step comments, and the "ready to work" stage all go.

## Context

Issue: [#5 Keep plans as local per-user files and retire plan PRs](https://github.com/mjarvis1997/devboard/issues/5)

The issue settles the product decisions (its **Decisions** section) and leaves four questions to the plan: where the per-user folder is and how it is keyed, how the board finds plans for its repo, how the stages read the local plan and which Status values go with them, and how per-step detail fits one plan document. **Decisions** below answers them.

What is built around the two-PR flow today:

- `devboard/src/stage.ts`: `deriveStage` reads the plan PR (`prsForIssue`, `closedPlan`, `overviewUrl`) and step comments (`stepProgress`). It also has the `ready_to_work` stage and the `planPr`, `planClosedAt`, and `needsApproachChoice` fields (that last one comes from the PR body).
- `devboard/src/traces.ts`: `planBranch`/`parsePlanBranch`, `stepComment`/`parseStepComment`, `APPROACH_MARKER`.
- `devboard/src/finished.ts` and `devboard/src/state.ts`: `closedPlanActions` and `handleClosedPlans` (plan rejection); `PLAN_DONE` includes `ready_to_work`.
- `devboard/src/launch.ts`: `checkLaunch` refuses `work` while the plan PR is open.
- `devboard/src/cli.ts`: `branch plan`, `step`, and `approach-marker`.
- `devboard/web/src/`: `App.tsx` lanes, `actions.tsx` (Work on `ready_to_work`), `Card.tsx` `PlanLinks`, `Resolve.tsx`, `Waiting.tsx`/`src/waiting.ts`, and `src/pets.ts` (`ready_to_work` zone, the plan-review target).
- Skills and docs: `plugin/skills/p/` (SKILL.md, ticket.md), `plugin/skills/work/` (SKILL.md, ticket.md), [workflow.md](../../../plugin/docs/workflow.md), [repo-setup.md](../../../plugin/docs/repo-setup.md), the `setup` skill (which creates `plans/` folders), `dev-help`, `scout`, [devboard.md](../../../devboard/docs/devboard.md) (stage table, traces, happy path, the page), [purpose.md](../../../docs/purpose.md), `plugin/templates/docs/dev/claude-ticket-workflow.md`, and this repo's `CLAUDE.md` **Planning sessions** plus [docs/dev/claude-ticket-workflow.md](../../../docs/dev/claude-ticket-workflow.md).

Sessions get their Claude args from two places, both built from `devboard.json`'s `claudeArgs` plus the profile's: `launcherEnv` in `launch.ts` (board-launched sessions) and `launchCommand` in `rc.ts` (`_rc`).

Assumptions (correct these in review):

- "Plan ready" is the existing `plan_review` stage under a new lane label. The stage id stays, so `waiting.ts`, `finished.ts`, and `pets.ts` keep their keys.
- Status values stay as today: `/p` sets `In Progress` while it plans and `In Review` once the plan is written; `/devboard:work` sets `In Progress`, then `In Review` when its PR is ready. With the plan PR gone, `In Review` with no work PR means "plan ready", and that is what another developer's board sees, since it has no plan file.
- The `choose approach` badge stays, read from the local plan file instead of the PR body. The pick is given in the work session.

## Scope

In:

- A plan store module and CLI helpers that print the plan folder and an issue's plan file, and `--add-dir` of that folder on sessions the board or `rc` starts.
- Stages read the local plan; the plan PR, plan branch, closed-plan handling, step comments, and `ready_to_work` are removed from code.
- A plan page on the board (`/plan/<issue>`), linked from the card, the waiting row, and the cat room. Done cards keep the link.
- The `p` and `work` skills, the workflow and setup docs, `purpose.md`, and this repo's own `plans/` folder and CLAUDE.md section.
- The version bump to 0.15.0.

Out:

- Migrating committed `plans/` folders in other repos, or any compatibility code for them. The upgrade note says to finish or re-plan in-flight tickets first.
- Listing ticketless plans, or any plan that has no issue, on the board.
- Syncing plans between machines, or backing them up.
- Code hosts other than GitHub (#4).
- Editing or approving a plan from the board page. The page is read-only.

## Decisions

- **Folder**: `${XDG_DATA_HOME:-~/.local/share}/devboard/plans/<owner>/<repo>/`. It is data, not config, so it is not under `~/.config/devboard/` next to `profiles.json`. `<owner>/<repo>` comes from parsing the `origin` remote URL (https or ssh GitHub forms), so every clone and worktree of a repo shares one folder, and finding it needs no network. With no GitHub `origin`, the key is `local/<checkout directory name>`, so ticketless planning still works. Rejected: the checkout's directory name, which differs between clones; `gh repo view`, which needs network and auth.
- **Files**: a ticket plan is `issue-<n>.md`. A ticketless plan is `YYYY-MM-DD-<slug>.md` in the same folder. The board only reads `issue-*.md`, so ticketless plans never show. A re-plan rewrites the same file.
- **One document**: a plan is a single markdown file: title and summary, `## Context` (the issue link first for a ticket plan), `## Scope`, `## Decisions`, `## Steps` (the checklist), then one `## Step <n>: <title>` section per step with `### Goal`, `### Tasks`, `### Verification`, and `### Notes`. Checklist entries link `#step-<n>`, and the page gives each step heading that id. Ticks stay `- [✅]`; the reader also accepts `[x]`. Rejected: keeping a folder of step files, which means more to read, render, and keep in step.
- **Helpers**: `devboard plan dir` prints the repo's plan folder and creates it. `devboard plan path <issue>` prints `issue-<n>.md` in it. Skills always get paths from these and never build them by hand, the same as the trace helpers.
- **Session access**: `launcherEnv` and `rc` add `--add-dir <plan folder>`, so sessions can edit plans even with a read block on. In a plain `claude` session, the first edit may ask for permission; a Limits bullet in workflow.md says so.
- **Stages** (first match wins): issue closed or work PR merged → `done`; work PR open → `working` (draft) or `work_review`; Status `In Progress` → `working` if the local plan has a ticked step or a live `work` session is on the issue, else `planning`; Status `In Review` or a local plan file exists → `plan_review`; Status `To Do` → `todo`; else `backlog`. `deriveStage` takes a third argument with the local plan summary and whether a work session is live.
- **Progress**: `stepsDone`/`stepsTotal` come from the local plan's checklist in every stage. `needsApproachChoice` is true when the plan file contains the approach marker (the text changes to `Choose an approach when work starts`).
- **Launch**: `work` is refused when this board has no plan file for the issue. `plan` stays allowed in `plan_review` (Re-plan).
- **Rendering**: add `marked` as a devDependency of the page, so it is bundled into `web/dist` and adds no runtime dependency. Raw HTML in a plan is escaped, not rendered, because plans quote issue text and the page is served on the tailnet.
- **This repo's `plans/`**: removed in step 4, together with the CLAUDE.md **Planning sessions** section. This plan's own folder is deleted in that same commit instead of being moved to `plans/done/`, because the folder no longer exists after this change.

## Steps

- [ ] [1. Plan store and helpers](./01-plan-store.md)
- [ ] [2. Stages and server read the local plan](./02-stages-and-server.md)
- [ ] [3. Plan page and board UI](./03-plan-page.md)
- [ ] [4. Skills, docs, and release](./04-skills-and-docs.md)
