# 1. Plan store and helpers

## Goal

devboard can find a repo's per-user plan folder, name an issue's plan file, and summarise a plan (its steps, which are ticked, and whether it carries the approach marker). The CLI prints these paths, and sessions the board or `rc` starts can edit files in the folder.

## Tasks

- New `devboard/src/plans.ts` (Bun/Node allowed; the page never imports it), with a short top comment pointing at `docs/devboard.md#plans`:
  - `repoKey(remoteUrl: string | null, root: string): string` parses `https://github.com/<o>/<r>(.git)`, `git@github.com:<o>/<r>(.git)` and `ssh://git@github.com/<o>/<r>(.git)` to `<o>/<r>`, else returns `local/<basename(root)>`.
  - `plansDir(root, env = process.env, home = homedir())` returns `join(env.XDG_DATA_HOME || join(home, '.local/share'), 'devboard', 'plans', repoKey(origin URL of root, root))`. Read the URL with `git -C <root> remote get-url origin` through `node:child_process`, the same way `findRepoRoot` does.
  - `planFile(dir, issue)` returns `join(dir, 'issue-<n>.md')`.
  - `parsePlan(markdown): { steps: { title: string; done: boolean }[]; approachChoice: boolean }` reads the lines `- [ ]`, `- [x]`/`[X]`, `- [✅]` under the `## Steps` heading, up to the next `## ` heading. A link's text is the title, without the `n. ` prefix.
  - `readPlan(dir, issue): { markdown: string; updatedAt: string; summary } | null` returns null when the file is missing.
- `devboard/src/traces.ts`: change `APPROACH_MARKER` to `Choose an approach when work starts` and update its comment (it now goes in the plan file's Decisions). Leave the other traces until step 2.
- `devboard/src/cli.ts`: add `plan dir` (create the folder with `mkdirSync(..., { recursive: true })`, then print it) and `plan path <issue>`, both resolved from `findRepoRoot()`. Add them to the usage text, and update the `approach-marker` usage line.
- `devboard/src/launch.ts` `launcherEnv` and `devboard/src/rc.ts` `launchCommand`'s caller: append `--add-dir <plansDir(repoRoot())>`, after creating the folder, so sessions can edit plans. Keep the profile's args last in `rc`, so a one-off flag still wins.
- Tests in `devboard/src/plans.test.ts`: every remote form and the `local/` fallback; `XDG_DATA_HOME` set and unset; `parsePlan` with mixed ticks, a link in an entry, a later `## Step 1:` section that must not be counted, and the marker. Extend `cli.test.ts` for `plan dir`/`plan path`, and the `launchCommand`/`launcherEnv` tests for `--add-dir`.
- Docs: in `devboard/docs/devboard.md`, add a `## Plans` section (folder, key, file names, the format summary, the helpers), and list `plan dir`/`plan path` where the CLI helpers are described. Add a bullet under `## 2026-12-10` at the top of `devboard/docs/log.md`.

## Verification

- `bun test` and `bun run typecheck` in `devboard/`.
- In the PR, read `plans.test.ts` for the remote forms covered.
- From a checkout of the branch: `bun devboard/src/cli.ts plan path 5` prints `~/.local/share/devboard/plans/mjarvis1997/devboard/issue-5.md` (expanded), and `plan dir` creates that folder.

## Notes

- Nothing reads the plan yet. Step 2 wires it into the stages.
- The old `branch plan` and `step` helpers stay until step 2 removes them together with their readers.
