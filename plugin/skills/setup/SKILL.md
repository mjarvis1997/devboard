---
name: setup
description: Set up the current repo for the devboard ticket workflow, following repo-setup.md - make the GitHub project board's Status options match devboard (keeping every item's Status) and link the repo, check the account sessions run as, remove the plugin's old entries from `.claude/settings.json` (the plugin comes with devboard), write the repo's devboard config (per-user by default, or committed) and its `workflow` settings with `devboard init` and `devboard config set`, the dev-stack and worktree scripts, and, with a committed config, an OKF docs bundle and the workflow pages, all grounded in the repo's real commands. With a per-user config it writes nothing into the repo and makes no commit. Shows the diff or the config for approval and ends with `devboard doctor`, the manual steps left, and a suggestion of the repo's GitHub settings (rulesets, delete-branch-on-merge) with the commands an admin runs; it never changes them. Use when the user runs `/devboard:setup` or `/setup`, or asks to set up, onboard, or configure a repo, or its project board, for the devboard plugin or the board.
---

# Set up a repo for the workflow

`/devboard:setup`

Run from the target repo's root, ideally from `_rc` so `gh` acts as your profile's account. [repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md) is the spec; read it and [workflow.md](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md) first. For the config's keys, see devboard's [Configuration](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#configuration). Templates are in `${CLAUDE_PLUGIN_ROOT}/templates/`.

Base everything on the repo's real code, scripts, and docs. Never invent a command. If something is missing, such as a test command or a dev-server script, ask the user rather than guess. Keep the setup as small as possible while still working. Ask your questions in one batch with `AskUserQuestion`, not one at a time.

## 1. Survey

Read the README, any existing `CLAUDE.md`, `.claude/settings.json`, the repo's config (`devboard config`, which prints the file it read, committed or per-user, or fails when there is none), `.env.claude`, `.gitignore` and `.git/info/exclude`, package manifests, CI config, `docs/`, and scripts folders. Note:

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

* where the config lives, when the repo has none yet, saying up front that this decides whether setup writes into the repo: **per-user** (the default), for a repo where only this developer uses devboard, so setup writes nothing into the repo and makes no commit; or **committed**, for a team that shares it, so setup writes the workflow files into the repo and commits them ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#what-setup-writes-by-config-location));
* `sessionPrefix` (suggest a short one from the repo name) and devboard `port` (ask which ports the laptop's other boards and apps use, and suggest a free one);
* whether to migrate `docs/` to an OKF bundle, when it isn't one and the config is committed;
* whether to set a `claudeArgs` model and effort pin;
* whether to write the standard tracker mapping, which keeps the board's Status column in step with the workflow (show it, below). Without it the skills' `devboard track` calls write nothing to the board until a `tracker` is added ([devboard.md › Tracker](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#tracker)). An existing `tracker` in the config is kept, and the question is not asked;
* anything from section 1 that is missing or ambiguous.

The standard mapping:

```json
"tracker": {
  "filed": [{ "move": { "field": "Status", "option": "Backlog" } }],
  "refined": [{ "move": { "field": "Status", "option": "To Do" } }],
  "plan-started": [{ "move": { "field": "Status", "option": "In Progress" } }],
  "work-started": [{ "move": { "field": "Status", "option": "In Progress" } }],
  "work-ready": [{ "move": { "field": "Status", "option": "In Review" } }]
}
```

## 3. Board

Follow [board.md](./board.md): find the project board, or create it when allowed; propose linking the repo and, with the standard mapping, renaming or adding its Status options; apply them after the user says yes; and check that no item lost its Status. It skips, changing nothing, when devboard isn't installed or the board can't be found, created, or edited yet. The reason goes in the report.

## 4. Session account

Follow [account.md](./account.md). It only reads and proposes. Setup never changes the repo's GitHub settings: the report suggests them (step 7).

## 5. Write the files

With a per-user config, setup writes nothing into the checkout ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#what-setup-writes-by-config-location)): skip the cleanups in 5.1, the docs in 5.6, the page in 5.8, and the skill in 5.9, and collect what was found for the report's **Found, not changed**. Only the per-user config, its scripts folder, and `.git/info/exclude` change.

1. **`.claude/settings.json`**: never add the plugin's entries; the plugin comes with devboard (repo-setup.md section 1). With a committed config, remove `extraKnownMarketplaces.ragtag` and `enabledPlugins["factory@ragtag"]` when they are there, drop a parent object left empty, and delete the file when nothing else is left in it, remove any `devboard-hook` entries from the repo's own `hooks` block too, and apply the `/factory:` renames from step 1. With a per-user config, list these and the `/factory:` places for the report instead.
2. **The config**, written only with the CLI, never by editing the JSON by hand:
   * With no config yet, run `devboard init --project <title>` (add `--committed` if the user chose a committed file). `<title>` is the board's exact title from step 3; when step 3 skipped without finding one, ask the user for it. `init` writes every key at its default and prints the file's path.
   * Then `devboard config set <key> <value>` for each value that differs from the default: `sessionPrefix`, `port`, `claudeArgs` (a JSON array) when the user chose a pin, and `branchPrefix` when the user wants work branches under another prefix than `claude/` (ask only when they bring it up; the `devboard config` output shown in section 6 lists it either way). Nothing about the token or account: those are in each developer's profile.
   * On a repo that already has a config, keep its other keys and change only these with `config set`; set `issues.project` the same way when it doesn't match the board's title (an older config with a top-level `project` fails to load: replace it with `"issues": { "kind": "github", "project": "<title>" }` and `"code": { "kind": "github" }` first).
   * If the repo has a runnable app, `devboard config set stations.servers '{"lockDir": …, "up": …, "down": …, "appPort": …}'`.
   * `stations.testDb` (`'{"lockDir": …}'`) only if tests share a database.
   * `devboard config set tracker '<the standard mapping>'` when the user chose it.
   * `config set` validates the whole file and leaves it unchanged on a bad value; fix the value rather than editing the file.
3. **Scripts**, only when the repo has no equivalent. Where they go follows the config ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#what-setup-writes-by-config-location)): with a committed config, in the checkout under `bin/dev/`; with a per-user one, in `<dir>/bin/`, where `<dir>` is the folder of the `file=` path `devboard config` prints, so nothing is written into the checkout. Edit only each template's settings block, filled from the repo's real commands, and make them executable:
   * `dev-stack.sh` from `templates/dev-stack.sh`, for `stations.servers`: state dir = `lockDir`, ports, processes as `mprocs` or the dev scripts run them, and shared services such as a database container;
   * `worktree-setup.sh` from `templates/worktree-setup.sh`: the gitignored files to copy from the main checkout, and any generate step.

   Name them in `stations.servers.up`/`down` and `workflow.worktreeSetup` by `bin/dev/…` with a committed config, and by absolute path with a per-user one (no `~`, no variables).

   Never write a per-repo `claude-remote.sh` or shell aliases: `devboard rc` and `devboard shell` cover them. If the repo has old ones, with a committed config offer to replace them with a pointer to `eval "$(devboard shell)"`; with a per-user one, list them for the report.
4. **Tailnet**: change nothing. When the repo has `stations.servers`, the report states that the frontend dev server must listen on all interfaces and accept `.ts.net` hosts, so a served branch opens from a phone.
5. **Ignore `.claude/worktrees/`**, unless `git check-ignore -q .claude/worktrees/x` already passes: with a committed config, add it to `.gitignore`; with a per-user one, to the file `git rev-parse --git-path info/exclude` prints (create it if missing), so the checkout stays unchanged.
6. **Docs**, with a committed config only: follow [docs.md](./docs.md). It covers the OKF bundle or its migration, the check test, and the workflow docs from `templates/docs/`.
7. **Workflow settings**: `devboard config set workflow.<key> "<value>"` for each key in repo-setup.md's [table](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#3-the-workflow-settings). Fill each key from what the repo actually has, and leave a key at `""` rather than guess. `workflow.docs` is `docs/index.md` when the repo has the bundle. Leave `workflow.commitFormat` at its default unless the repo already follows another rule. Write no `## Ticket workflow` section, and no other section of `CLAUDE.md`: the plugin carries the session rules ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#1-the-plugin-comes-with-devboard)). When the repo's `CLAUDE.md` already has a `## Ticket workflow` section, move its bullets into `workflow` with `config set`. With a committed config, offer to delete the section as part of the diff in step 6; if the user keeps it, run `devboard config set workflow null` instead: the skills read `CLAUDE.md` only when the config has no `workflow`, and `init` writes one. With a per-user config, leave the section in place and list it for the report: the config's `workflow` wins, so it is never read.
8. **Commit areas**: if the repo has several packages or top-level areas, write the area list, how to derive the area from `git diff --cached --name-only`, and joining several areas with `/` ([Commit messages](${CLAUDE_PLUGIN_ROOT}/docs/workflow.md#commit-messages)). With a committed config, fill in the "Commit messages" section of `docs/dev/claude-ticket-workflow.md` and point `workflow.commitAreas` at it; with a per-user one, put the rule itself in `workflow.commitAreas`. A single-area repo leaves the key at `""`.
9. **Testing**: if verifying takes more than a command or two, list the test, typecheck, and lint commands per area and when to run them. With a committed config, write them to `.claude/skills/testing/SKILL.md` and point `workflow.verify` at it; with a per-user one, put the list itself in `workflow.verify`.

Plans are not kept in the repo: they live in each developer's per-user plan folder (`devboard plan dir`), so setup creates no `plans/` folders.

If the standard mapping was chosen and step 3 found an issue from this repo on the board, run `devboard status <n>`: it must print a Status name. When step 5.6 added the docs check, run the repo's test command once, so it is known to pass.

## 6. Review and commit

* **Per-user config**: show the output of `devboard config`, the scripts written under its folder, and the `.git/info/exclude` entry. `git status` stays clean. Wait for approval of the config; there is nothing to commit.
* **Committed config**: show the user `git diff` (and the new files, and any removed plugin entries or deleted `.claude/settings.json`), and the output of `devboard config`. Wait for approval. On approval, commit on the current branch with a subject like `Set up the devboard workflow`. Push or open a PR only if the user asks.

## 7. Report what's left

Run `devboard doctor` (inside `_rc`, so its GitHub checks run as the profile's account) and include its ✗ lines with their fixes. Say what step 3 changed on GitHub, or why it skipped. Then list the setup steps that need a human, leaving out any already done:

* every dev who runs sessions installs devboard, which carries the plugin, per devboard's [Install](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#install), adds `eval "$(devboard shell)"` and `GITHUB_USERNAME` to `~/.zshrc`, and writes a [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#profiles);
* the account steps from account.md that are still open;
* create the GitHub project, if setup couldn't, and give whoever runs setup at least Write on it, then run `/devboard:setup` again for the board; give the board a Board view grouped by Status;

Mention the `workflow` keys you left at `""`, and why.

When the repo has `stations.servers`, add: the frontend dev server must listen on all interfaces and accept `.ts.net` hosts (Vite: `server.host: true`, `allowedHosts: ['.ts.net']`), so a served branch opens from a phone.

With a per-user config, end with **Found, not changed**: the cleanups from 5.1 (old plugin entries, `devboard-hook` entries, `/factory:` places), the old-setup items from account.md, an existing `## Ticket workflow` section, and old `claude-remote.sh` scripts or aliases, each with where it is.

End the report with the GitHub settings ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#5-github-repo-settings)), as one line and the commands, unless doctor's Optional lines `main ruleset`, `bot-branches ruleset`, and `delete branch on merge` are all ✓. Fill in `<owner>/<repo>`; leave out the command for a line that is already ✓. Write nothing to the repo or the scratchpad for it.

> Want to make sure your agents can't push to `main` or outside `<prefix>*` branches, and that merged branches are cleaned up? Have a repo admin run:

```bash
gh api --method POST repos/<owner>/<repo>/rulesets --input "$(devboard plugin-dir)/templates/ruleset-main.json"
gh api --method POST repos/<owner>/<repo>/rulesets --input "$(devboard plugin-dir)/templates/ruleset-bot-branches.json"
gh api --method PATCH repos/<owner>/<repo> -F delete_branch_on_merge=true
```

`<prefix>` is what `devboard branch prefix` prints. When it isn't `claude/`, the bot-branches command fills it into the template instead:

```bash
sed 's#claude/#<prefix>#g' "$(devboard plugin-dir)/templates/ruleset-bot-branches.json" | gh api --method POST repos/<owner>/<repo>/rulesets --input -
```
