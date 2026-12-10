# 3. Plan page and board UI

## Goal

`/plan/<issue>` on the board renders the issue's local plan, with the checklist state, step anchors, and a back link to the card. It works on localhost and over the tailnet. Cards, waiting rows, and the cat room link to it, and the lanes and buttons follow the new stages.

## Tasks

- Dependencies: add `marked` to `devDependencies` in `devboard/package.json` (it is bundled into `web/dist`, so nothing is added to `dependencies`). Run `bun install` at the root to update `bun.lock`.
- New `devboard/web/src/Plan.tsx`: fetch `/api/plan/<n>` and render it with `marked`:
  - Override the `html` renderer to escape raw HTML.
  - Give headings ids: `## Step <n>: …` → `step-<n>`, anything else a GitHub-style slug.
  - Render `[✅]`, `[x]`, and `[ ]` list items as disabled checkboxes.
  - Open links outside the page in a new tab.
  - Show a header with the issue number and title (from `/api/state`), its stage, `steps k/n`, the plan's `updatedAt`, a link to the issue, and `← board` to `/#<n>`.
  - On 404, show "No plan for #n on this machine", plus a line explaining that plans live on the machine that planned them.
  - Style it with Tailwind in the board's dark palette, readable on a phone (a max width, comfortable line height, code blocks that scroll).
  - Re-fetch on the `/api/events` stream when the issue's `stepsDone` changes, so ticks show live.
- `devboard/web/src/main.tsx`: route `/plan/<n>` to `Plan` (lazy, like `Pets`). The server's `*` route already serves `index.html` for it.
- `devboard/web/src/App.tsx`: lanes become To Do (with backlog), Planning, **Plan ready** (`plan_review`), Working, Work review. Remove the Ready to work lane.
- `devboard/web/src/actions.tsx`: on `plan_review`, offer **Work** (hint: "Approve this plan and start a Claude session that implements it on a work PR") when `hasPlan`, and **Re-plan** (hint: "Start a Claude session that asks what to change in the plan"). Update the **Plan** hint (it no longer opens a PR) and remove the `ready_to_work` case.
- `devboard/web/src/Card.tsx`: replace `PlanLinks` with a `plan` link to `/plan/<n>` whenever `issue.hasPlan`, done cards included. The step bar on Working and `steps k/n` on Work review keep reading `stepsDone`/`stepsTotal`.
- `devboard/web/src/Resolve.tsx` and `Waiting.tsx`: a plan-ready row links `plan` to the page, and a work-review row its PR.
- Cat room (`web/src/pets/`): drop the `ready_to_work` spot, and follow the plan-page target from step 2.
- Docs, `devboard/docs/devboard.md` **The page**: describe the plan page, the lane names, the links, and the actions (**Work** and **Re-plan** on Plan ready, no Ready to work). Fix the cat room text. Add a log bullet.

## Verification

- `bun test`, `bun run typecheck`, and `bun run build` in `devboard/`.
- `bun run --cwd devboard preview --root <this checkout>`. Open http://localhost:4310 at the laptop, or the tailnet host on port 4310 from a phone. With a hand-written `issue-<n>.md` (the format in OVERVIEW **Decisions**) for an open issue:
  - its card sits in **Plan ready** with `plan`, **Work**, and **Re-plan**;
  - `plan` opens `/plan/<n>`, which shows the markdown, the checkboxes, and step links that jump to their sections;
  - adding `<script>alert(1)</script>` to the file shows it as text;
  - ticking a step in the file updates the page without a reload;
  - deleting the file shows the "no plan on this machine" message.
- The cat room at `/pets` loads and has no "ready to work" spot.

## Notes

- Depends on step 2 (`hasPlan`, `/api/plan/:issue`, the stage list).
- The rendering lives in `web/src/planMarkdown.ts` with its own test; `web/tsconfig.json` excludes `*.test.ts`, since the page's types have no `bun:test`. marked only knows `[x]`, so `[✅]` is turned into `[x]` before parsing, and links other than http(s), mailto, anchors, and relative paths lose their href.
- The cat room's mat stays as a rug with no spot; the `stretch` zone, activity, and pose are gone.
