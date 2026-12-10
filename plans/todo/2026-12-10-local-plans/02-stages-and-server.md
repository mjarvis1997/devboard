# 2. Stages and server read the local plan

## Goal

The stages come from the work PR, the project Status, and the local plan file. Nothing in `devboard/src` knows about plan PRs, plan branches, closed-plan handling, step comments, or `ready_to_work`, and `GET /api/plan/:issue` serves an issue's plan.

## Tasks

- `devboard/src/stage.ts`:
  - Remove `ready_to_work` from `Stage`, plus `prsForIssue`'s plan half, `closedPlan`, `stepProgress`, `overviewUrl`, `OVERVIEW_FILE`, and `PrRef.overviewUrl`.
  - Remove `planPr` and `planClosedAt` from `PipelineIssue`, and add `hasPlan: boolean`.
  - `deriveStage(issue, prs, local: { plan: PlanSummary | null; workSession: boolean })` applies the stage rules in OVERVIEW **Decisions**. `stepsDone`/`stepsTotal` come from `local.plan` (null without a plan). `needsApproachChoice` is `stage === 'plan_review' && local.plan?.approachChoice`. `mergeConflict` and `changesRequested` look at the work PR only. `waitingOnHuman` stays `plan_review || work_review`.
  - `PlanSummary` is the shape `parsePlan` returns. Define it in a file the page can import (put the type in `stage.ts` and have `plans.ts` import it), since `types.ts` must stay free of Bun/Node imports.
- `devboard/src/traces.ts`: remove `planBranch`, `parsePlanBranch`, `PLAN_BRANCH`, `stepComment`, `parseStepComment`, and `STEP_COMMENT`, and update the top comment.
- `devboard/src/cli.ts`: remove `branch plan` and `step`, and their usage lines.
- `devboard/src/finished.ts`: remove `closedPlanActions`, drop `ready_to_work` from `PLAN_DONE`, and fix the top comment. `devboard/src/state.ts`: remove `handleClosedPlans` and `handledClosures`.
- `devboard/src/state.ts`: keep the raw GitHub issues and PRs from the last poll, and derive stages in `build()`. Pass each issue its `readPlan(plansDir(repoRoot()), n)?.summary` and whether `registry.live()` has a `work` session on it. Plan files are local and small, so the 3 s local poll picks up ticks. Keep `keepRecentDone` after deriving.
- `devboard/src/launch.ts` `checkLaunch`: replace the open-plan-PR refusal with `work` refused when `!issue.hasPlan` ("no plan for #n on this machine; click Plan first").
- `devboard/src/server.ts`: add `GET /api/plan/:issue` → `{ markdown, updatedAt, steps }` from `readPlan`, or 404. Put it before the `*` page route.
- `devboard/src/pipeline.graphql`/`github.ts`: drop the PR fields only the plan PR used (`files`, and `headRefOid` if nothing else reads it) to save GraphQL cost. Check with grep before removing.
- `devboard/src/pets.ts`: remove the `ready_to_work` zone. For `plan_review` with `hasPlan`, target the plan page (`{ kind: 'plan', url: '/plan/<n>' }`, or reuse an existing kind if the scene only needs a URL), otherwise the issue.
- `devboard/src/waiting.ts`: a `plan_review` row links the plan page instead of a PR.
- Update the tests: `stage.test.ts` (rewrite the plan-PR cases as local-plan cases: plan file → `plan_review`; `In Review` with no file → `plan_review`; `In Progress` with ticks or a work session → `working`, without either → `planning`; progress from ticks), `finished.test.ts`, `launch.test.ts`, `traces.test.ts`, `cli.test.ts`, `pets.test.ts`, `waiting.test.ts`, and `server.test.ts` for the new route.
- Docs, `devboard/docs/devboard.md`: rewrite the **Pipeline stages** table and the paragraph after it; in **Traces**, remove the plan branch, step comment, and the plan-PR wording of the approach marker; in **Launching, claims, and release**, replace the open-plan-PR refusal and remove the closed-plan paragraph; update **Happy path**, the `idle` row of the session states table, and the cat room table (no `ready_to_work`). Add a log bullet.

## Verification

- `bun test` and `bun run typecheck` in `devboard/`.
- `bun run --cwd devboard preview --root <this checkout>`, then open http://localhost:4310 (or the tailnet host on port 4310 from another device). With `~/.local/share/devboard/plans/mjarvis1997/devboard/issue-<n>.md` written by hand for an open To Do issue, that card moves to the Plan review lane within a few seconds. Ticking a step in the file updates `curl localhost:4310/api/state` (`stepsDone`). `curl localhost:4310/api/plan/<n>` returns the markdown.
- The page may look rough until step 3; that is expected.

## Notes

- Depends on step 1 (`plans.ts`).
- The activity heatmap's `plan` PR kind goes too (it parsed plan branches); merged `claude/plan-*` PRs still in the 30-day window show as `other`. The pipeline query also drops `body` and `comments`, which only the plan PR and step comments read.
- The page still references removed fields (`planPr`, `overviewUrl`, `ready_to_work`), so `bun run typecheck` fails until it changes. Make only the minimum page edits to compile here (drop `PlanLinks`, the Ready to work lane, and the Work action's old stage), and leave the real UI to step 3.
