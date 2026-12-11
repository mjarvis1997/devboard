---
name: setup
description: Set up the current repo for the devboard ticket workflow, following repo-setup.md - make the GitHub project board's Status options match devboard (keeping every item's Status) and link the repo, check the account sessions run as, apply the repo's GitHub settings (main ruleset, scout label), remove the plugin's old entries from `.claude/settings.json` (the plugin comes with devboard), write `devboard.json`, the dev-stack and worktree scripts, an OKF docs bundle, and the `## Ticket workflow` section and supporting sections of `CLAUDE.md`, all grounded in the repo's real commands. Shows the diff before committing and ends with `devboard doctor` and the manual steps left. Use when the user runs `/devboard:setup` or `/setup`, or asks to set up, onboard, or configure a repo, or its project board, for the devboard plugin or the board.
---

# Set up a repo for the workflow

`/devboard:setup`

Run from the target repo's root, ideally from `_rc` so `gh` acts as your profile's account. [repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md) is the spec; read it and [workflow.md](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md) first. For `devboard.json` keys, see devboard's [Configuration](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#configuration). Templates are in `${CLAUDE_PLUGIN_ROOT}/templates/`.

Base everything on the repo's real code, scripts, and docs. Never invent a command. If something is missing, such as a test command or a dev-server script, ask the user rather than guess. Keep the setup as small as possible while still working. Ask your questions in one batch with `AskUserQuestion`, not one at a time.

## 1. Survey

Read the README, any existing `CLAUDE.md`, `.claude/settings.json`, `devboard.json`, `.env.claude`, `.gitignore`, package manifests, CI config, `docs/`, and scripts folders. Note:

* how the repo installs dependencies, tests, typechecks, lints, and runs the app, and which ports it uses;
* its top-level areas or packages;
* its docs map, and whether `docs/` is already an OKF bundle (`docs/index.md` declares `okf_version`);
* whether tests share a database;
* whether it already has a background dev-stack script and a worktree setup script.

* **Old names**: the plugin used to be called `factory`. If the repo's `CLAUDE.md` or `docs/` mention `/factory:` or "the `factory` plugin", list the places, and offer to rewrite them to `/devboard:` and "the `devboard` plugin" with the rest of the diff in step 6.
* **Template repo**: if `scripts/init.ts` exists (it deletes itself once run), the repo was made from web-db-factory and not initialised. Ask for the app name, ports, session prefix, and board title, run `bun run init` with them, and continue.
* **Empty repo** (no app yet): say that [web-db-factory](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#7-starting-fresh) starts a Bun + React + Prisma + Postgres app with all of this done, and ask whether to stop there or set up only the workflow files.

## 2. Ask

Ask only what the repo can't answer:

* `sessionPrefix` (suggest a short one from the repo name) and devboard `port` (ask which ports the laptop's other boards and apps use, and suggest a free one);
* whether to add the optional bot-branches ruleset ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#5-github-repo-settings));
* whether to migrate `docs/` to an OKF bundle, when it isn't one;
* whether to set a `claudeArgs` model and effort pin;
* whether to write the standard tracker mapping, which keeps the board's Status column in step with the workflow (show it, below). Without it the skills' `devboard track` calls write nothing to the board until a `tracker` is added ([devboard.md › Tracker](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#tracker)). An existing `tracker` in `devboard.json` is kept, and the question is not asked;
* anything from section 1 that is missing or ambiguous.

The standard mapping:

```json
"tracker": {
  "filed": [{ "move": { "field": "Status", "option": "Backlog" } }],
  "refined": [{ "move": { "field": "Status", "option": "To Do" } }],
  "plan-started": [{ "move": { "field": "Status", "option": "In Progress" } }],
  "plan-ready": [{ "move": { "field": "Status", "option": "In Review" } }],
  "work-started": [{ "move": { "field": "Status", "option": "In Progress" } }],
  "work-ready": [{ "move": { "field": "Status", "option": "In Review" } }]
}
```

## 3. Board

Follow [board.md](./board.md): find the project board, or create it when allowed; propose linking the repo and, with the standard mapping, renaming or adding its Status options; apply them after the user says yes; and check that no item lost its Status. It skips, changing nothing, when devboard isn't installed or the board can't be found, created, or edited yet. The reason goes in the report.

## 4. Session account and GitHub settings

Follow [account.md](./account.md). Then follow [repo.md](./repo.md) for the `scout` label, the rulesets, and delete-branch-on-merge. Both only propose; nothing changes on GitHub before the user says yes.

## 5. Write the files

1. **`.claude/settings.json`**: never add the plugin's entries; the plugin comes with devboard (repo-setup.md section 1). Remove `extraKnownMarketplaces.ragtag` and `enabledPlugins["factory@ragtag"]` when they are there, drop a parent object left empty, and delete the file when nothing else is left in it. Remove any `devboard-hook` entries from the repo's own `hooks` block too.
2. **`devboard.json`** at the root:
   * `project`: the board's exact title from step 3. When step 3 skipped without finding one, ask the user for it.
   * Also `sessionPrefix` and `port`. Nothing about the token or account: those are in each developer's profile.
   * Keep the file's other keys and formatting.
   * If the repo has a runnable app, add `stations.servers` with `up`, `down`, `appPort`, and `lockDir`.
   * Add `stations.testDb` only if tests share a database.
   * Include the optional keys the user chose, and `tracker` with the standard mapping when the user chose it.
3. **Scripts**, only when the repo has no equivalent. Edit only each template's settings block, filled from the repo's real commands, and make them executable:
   * `bin/dev/dev-stack.sh` from `templates/dev-stack.sh`, for `stations.servers`: state dir = `lockDir`, ports, processes as `mprocs` or the dev scripts run them, and shared services such as a database container;
   * `bin/dev/worktree-setup.sh` from `templates/worktree-setup.sh`: the gitignored files to copy from the main checkout, and any generate step.

   Never write a per-repo `claude-remote.sh` or shell aliases: `devboard rc` and `devboard shell` cover them. If the repo has old ones, offer to replace them with a pointer to `eval "$(devboard shell)"`.
4. **Tailnet**: if the frontend is Vite, make sure its dev server has `host: true` and `allowedHosts: ['.ts.net']`, so a served branch opens from a phone.
5. **`.gitignore`**: add `.claude/worktrees/`.
6. **Docs**: follow [docs.md](./docs.md). It covers the OKF bundle or its migration, the check test, and the workflow docs from `templates/docs/`.
7. **`CLAUDE.md`** (create it if missing). Keep each section short and link to docs rather than repeating them:
   * `## Ticket workflow`: one line linking repo-setup.md, then one bullet per key from its table. Fill each key from what the repo actually has, and leave a key out rather than guess. **Docs** is `docs/index.md` when the repo has the bundle.
   * `## Keeping documentation current`: update a doc in the same change that makes it stale. Docs are an OKF bundle ([okf.md](${CLAUDE_PLUGIN_ROOT}/docs/okf.md)): every page keeps valid frontmatter (`type`, `title`, `description`), a new page is listed in its folder's `index.md`, and each change adds a bullet under today's date at the top of `docs/log.md`. `test/docs.test.ts` checks it.
   * `## Links in replies`: write URLs as bare URLs or markdown links, never inside backticks. Make every PR or issue mention a link whose text is `PR #<n>` or `Issue #<n>`.
   * `## Commits and PRs`, only if sessions commit as a bot or as the user: no Co-Authored-By or Claude-Session trailers, and no "Generated with Claude Code" footer or session link in PR bodies.

   Skip any section the file already covers, and merge instead of duplicating.
8. **Commit areas**: if the repo has several packages or top-level areas, fill in the "Commit messages" section of `docs/dev/claude-ticket-workflow.md`. It covers the area list, how to derive the area from `git diff --cached --name-only`, and joining several areas with `/` ([Commit messages](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md#commit-messages)). Point **Commit areas** at it. A single-area repo leaves the key out.
9. **Testing skill**: if verifying takes more than a command or two, write `.claude/skills/testing/SKILL.md` listing the test, typecheck, and lint commands per area and when to run them, and point **Verify** at it.

Plans are not kept in the repo: they live in each developer's per-user plan folder (`devboard plan dir`), so setup creates no `plans/` folders.

If the standard mapping was chosen and step 3 found an issue from this repo on the board, run `devboard status <n>`: it must print a Status name. Run the repo's test command once, so the docs check is known to pass.

## 6. Review and commit

Show the user `git diff` (and the new files, and any removed plugin entries or deleted `.claude/settings.json`) and wait for approval. On approval, commit on the current branch with a subject like `Set up the devboard workflow`. Push or open a PR only if the user asks.

## 7. Report what's left

Run `devboard doctor` (inside `_rc`, so its GitHub checks run as the profile's account) and include its ✗ lines with their fixes. Say what steps 3 and 4 changed on GitHub, or why they skipped. Then list the setup steps that need a human, leaving out any already done:

* every dev who runs sessions installs devboard, which carries the plugin, per devboard's [Install](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#install), adds `eval "$(devboard shell)"` and `GITHUB_USERNAME` to `~/.zshrc`, and writes a [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#profiles);
* the account steps from account.md that are still open;
* create the GitHub project, if setup couldn't, and give whoever runs setup at least Write on it, then run `/devboard:setup` again for the board; give the board a Board view grouped by Status;
* the rulesets and settings from repo.md that need an admin, with their commands.

Mention the keys you left out of **Ticket workflow**, and why.
