# Documentation Update Log

## 2026-12-26
* **One board server**: [repo config](/repo-config.md) says one board server serves every repo the user starts, and that it refuses a second repo with the same `sessionPrefix`.

## 2026-12-25
* **Skills link the conventions**: the skills keep their steps and commands and link [session conventions](/conventions.md) for the rules they share (preconditions, account and `main`, worktrees, claims, moments, commit messages, editing files, handing off) and [OKF](/okf.md#keeping-it-current) for docs upkeep, instead of restating them; `/devboard:setup` reads [setting up a repo](/setup.md) and [repo config](/repo-config.md) up front and links the other pages at the steps that use them.
* **Setup pages merged**: [install and hooks](/install.md) takes in `hooks.md` and `antigravity.md`, [repo config and workflow settings](/repo-config.md) takes in `workflow-settings.md`, and the new [setting up a repo](/setup.md) replaces `setup-output.md` and `repo-settings.md`; all are tightened, as is [OKF docs bundles](/okf.md), and listed in the [index](/index.md). The bundle now has six pages; doctor's repo-settings hints, hook and template comments, and older log entries link the new pages.
* **Workflow pages merged**: [workflow](/workflow.md) (skills, stages, launching, guardrails, review, design step, limits) and [session conventions](/conventions.md) (preconditions, account and `main`, worktrees, shell commands, claims, moments, traces, commit messages, editing files, handing off) replace `lifecycle.md`, `launching.md`, `guardrails.md`, `review.md`, `design-step.md`, `limits.md`, `tracker-moments.md`, `commit-messages.md` and `handing-off.md`, tightened and listed in the [index](/index.md); the skills, the other pages and older log entries link the new pages.

## 2026-12-24
* **Review verdict and categories**: the [review](/workflow.md#review) skill heads its summary with `✅ Approved` or `❌ Changes requested`, marks each finding a **Blocker** or a **Suggestion** (in the summary and on each inline comment), and approves only with no blockers; a question for a person is a blocker. It always refreshes its worktree to the PR head, new or reused.
* **work-ready after the final comment**: the work skill fires `work-ready` after its final PR comment, so an automatic [review](/workflow.md#review) reads it; the review skill refreshes `origin/main` as well as the branch in a reused worktree.
* **Automatic reviews**: [Review](/workflow.md#review) says `autoReview` is triggered by the work skill's `devboard track work-ready` reaching a running board, not by a PR marked ready by hand.
* **Review skill**: new [Review](/workflow.md#review) page on `/devboard:review <issue>`, which posts a comment review (inline comments and a verdict in words) on the ready work PR from a `review-<issue>` worktree, listed in the [index](/index.md) and the [lifecycle](/workflow.md)'s skills and stages; [hooks](/install.md#hooks) approves entering `review-` worktrees.
* **Refined cards**: [handing off](/conventions.md#handing-off) says an assigned issue's card shows **Refine** then **Plan**, and only **Plan** once the issue is refined on this machine.
* **Repo setup split into one-topic pages**: the long repo setup page is replaced by [install](/install.md), [hooks and session rules](/install.md#hooks), [Antigravity layout](/install.md#antigravity-layout), [repo config](/repo-config.md), [workflow settings](/repo-config.md#workflow-settings), [setup output](/setup.md), and [repo settings](/setup.md#repo-settings), listed in the [index](/index.md); the steps a person does in GitHub (the session account and PAT, importing rulesets, delete head branches, the board view) move to the human guide `docs/guides/github.md`. The skills, hooks, templates, doctor's hints, and older log entries link the new pages, and [okf](/okf.md)'s dead link to the workflow settings is fixed.
* **Workflow split into one-topic pages**: `workflow.md` is replaced by [lifecycle](/workflow.md), [tracker moments](/conventions.md#moments), [design step](/workflow.md#design-step), [commit messages](/conventions.md#commit-messages), [launching](/workflow.md#launching), [handing off](/conventions.md#handing-off), [guardrails](/workflow.md#guardrails), and [limits](/workflow.md#limits) (one heading per limit), written for agents and listed in the [index](/index.md); the skills, [install](/install.md), and older log entries link the new pages.

## 2026-12-23
* **Machine, not laptop**: pages and skills say machine for wherever devboard runs, and `bypassPermissions` is ruled out on your own machine, in [lifecycle](/workflow.md), [install](/install.md), and the [index](/index.md); also the work, serve, refine, p, and dev-help skills and the docs templates.
* **devboard reference split**: links into devboard's docs point at its new one-topic pages, in [lifecycle](/workflow.md) and [install](/install.md).

## 2026-12-21
* **No port in the repo config**: a repo's `devboard.json` holds no `port`, which is now a per-user setting, and setup no longer asks for one, in [repo config](/repo-config.md).
* **`remote=` in hand-offs**: skills give the `local=` and `remote=` URLs `devboard link` and `devboard serving` print (was `tailnet=`), and HTTPS from another device points at devboard's `remoteUrl` setting, in [handing off](/conventions.md#handing-off) and [limits](/workflow.md#limits).

## 2026-12-20
* **Skills without setup**: the skills work in a repo with no `devboard.json` and a GitHub origin, on GitHub defaults with no project board; setup adds the board, tracker moments, workflow settings, and dev servers, in [repo config](/repo-config.md).

## 2026-12-14
* **Antigravity layout**: the plugin folder is also a native Antigravity plugin (`.antigravity-plugin/plugin.json`, a root `hooks.json` in Antigravity's format, `rules/AGENTS.md`), and the session rules move from `hooks/session-rules.md` to `rules/AGENTS.md`, which Claude Code's SessionStart hook prints, in [install](/install.md).
* **Worktree approval hook**: the plugin approves Claude Code's `EnterWorktree` into a session worktree `devboard worktree add` made under the session's checkout's `.devboard/worktrees/`, so ticket runs no longer stop at Claude Code's prompt for a worktree it didn't make, in [install](/install.md).
* **Harness-neutral skills**: the skills describe the action they need and name a Claude Code tool (`AskUserQuestion`, `EnterWorktree`, `ExitWorktree`, the artifacts connector) only as the example, with what to do in a harness without it; they say "the repo's agent instructions file (`CLAUDE.md`, `AGENTS.md`, …)" for `CLAUDE.md`, and link the plugin's docs and templates relatively in place of `${CLAUDE_PLUGIN_ROOT}`. The read-approval hook resolves a path with `..` before its check, so those links don't prompt, in [install](/install.md).
* **Worktrees through devboard**: `/p`, `/devboard:work`, `/devboard:serve`, and `/devboard:no-plan` make their worktrees with `devboard worktree add <name>` under `.devboard/worktrees/`, enter the printed path (in Claude Code, `EnterWorktree` with `path`), and leave by returning to the repo root and running `devboard worktree remove <name>`; setup ignores `.devboard/worktrees/`, in [guardrails](/workflow.md#guardrails) and [setup output](/setup.md).

## 2026-12-12
* **Setup without gh**: `/devboard:setup` no longer reconciles a GitHub Projects board (its board step is gone): the user sets up the board's states by hand, and setup asks which state each moment moves to from `devboard issue states`, or skips the mapping and says why. The account, repo access, and repo-settings suggestions come from `devboard doctor`, whose hints the report relays with no admin commands; the empty-repo pointer and the setup page's Starting fresh section are removed, and rulesets are imported through the repo's Settings, in [repo config](/repo-config.md) and [repo settings](/setup.md#repo-settings).
* **runnerArgs**: `/devboard:setup` offers a `runnerArgs.claude` model and effort pin in place of `claudeArgs`, which devboard no longer reads.
* **No back-compat paths for old setups**: the skills read repo settings only from `devboard config workflow`, and a config with no `workflow` has every key unset; **Verify**, when unset, means asking the user once. `/devboard:setup` no longer migrates a `CLAUDE.md` `## Ticket workflow` section, the pre-profiles `.env.claude`/`envFile`/`secrets`/`bot`, or the old `factory` names, in [workflow settings](/repo-config.md#workflow-settings).

## 2026-12-11
* **Skills through devboard (work, no-plan, serve)**: `/devboard:work`, `/no-plan`, and `/serve` find, open, ready, edit, and comment on PRs, read review feedback in one `devboard pr feedback`, and reply inline with `devboard pr …` instead of `gh`; a write the code host can't do (exit 3) is handed to the user. [launching](/workflow.md#launching) says a plain `claude` session acts through devboard.
* **Skills through devboard (issue, refine, p)**: `/devboard:issue`, `/refine`, and `/p` read, claim, file, edit, and close issues with `devboard issue …`, check sessions with `devboard auth`, and find work PRs with `devboard pr find`, instead of `gh`; a write the tracker can't do (exit 3) is handed to the user to apply by hand.
* **Tracker and code host declared**: `devboard.json` needs `issues` (`kind`, and for GitHub the board's title as `project`) and `code` (`kind`) instead of a top-level `project`; `/devboard:setup` sets `issues.project`, in [repo config](/repo-config.md).
* **Setup suggests the GitHub settings**: `/devboard:setup` no longer asks about or applies the rulesets or delete-branch-on-merge, and `setup/repo.md` is gone; its report ends with one line recommending them and the commands a repo admin runs (the bot-branches template filled in with the branch prefix), left out when `devboard doctor` shows all three ✓, in [repo settings](/setup.md#repo-settings).
* **Doctor and the docs bundle**: `devboard doctor` shows the OKF bundle as an Optional line and no longer fails without one, in [Open Knowledge Format](/okf.md).
* **Setup by config location**: with a per-user config, `/devboard:setup` writes nothing into the checkout and makes no commit: commit areas and verify commands go inline in `workflow.commitAreas` and `workflow.verify`, there is no docs bundle, workflow page, or testing skill, and the cleanups are listed in the report instead of applied. For every config, setup no longer writes `CLAUDE.md` sections or edits the Vite config; the report states the tailnet requirement, in [setup output](/setup.md) and [Docs as an OKF bundle](/setup.md#docs).
* **Session rules**: the plugin adds the **Links in replies** and **Commits and PRs** rules to every session through a `SessionStart` hook that prints `hooks/session-rules.md`, so a repo's `CLAUDE.md` no longer needs them, in [install](/install.md).
* **Scripts and the ignore by config location**: with a per-user config, `/devboard:setup` writes `dev-stack.sh` and `worktree-setup.sh` next to the per-user `devboard.json`, names them by absolute path, and puts `.claude/worktrees/` in `.git/info/exclude`, so nothing goes into the checkout; with a committed config they stay in `bin/dev/` and `.gitignore`, in [setup output](/setup.md).
* **Scout removed**: the `scout` skill and its doc are gone, with `promote`; `/devboard:setup` no longer proposes the `scout` label, and an existing one can stay, in [repo settings](/setup.md#repo-settings) and [tracker moments](/conventions.md#moments).
* **Branch prefix**: the skills take the work branch prefix from `devboard branch prefix` (the config's `branchPrefix`, `claude/` by default) instead of hard-coding `claude/`, and `/devboard:setup` applies the bot-branches ruleset under it. A team sharing a board should commit the key or agree on one value, in [repo config](/repo-config.md) and the [lifecycle](/workflow.md).
* **Workflow settings**: the skills read the repo's settings from the `workflow` object of its devboard config (`devboard config workflow`), and from `CLAUDE.md`'s `## Ticket workflow` only when there is none; a new **Commit format** key (`workflow.commitFormat`) sets the commit subject rule, defaulting to the old convention. `/devboard:setup` asks for a per-user (default) or committed config and writes it with `devboard init` and `devboard config set` instead of editing `devboard.json` and `CLAUDE.md`, in [workflow settings](/repo-config.md#workflow-settings) and [commit messages](/conventions.md#commit-messages).
* **Setup**: `/devboard:setup` asks whether to write the standard `tracker` mapping, and renames the board's Status options only when it does; finding the board and linking the repo run either way, in [repo config](/repo-config.md).
* **Tracker moments**: the skills fire `devboard track <moment> <issue>` (`filed`, `refined`, `plan-started`, `plan-ready`, `work-started`, `work-ready`) instead of setting Status, the repo's `tracker` mapping decides what each does, and the claim checks use the assignee, the local plan file, and the work PR, and the standard mapping moves an issue to `In Review` only when its work PR is ready, not when its plan is, in [tracker moments](/conventions.md#moments).
* **Status**: devboard no longer reads the project's Status; assigning an issue puts it on the board, the **Ready** hand-off is gone, and teammates' issues show under Teammates, in the [lifecycle](/workflow.md).

## 2026-12-10
* **Limits**: sessions reach the plan folder through auto mode, not `--add-dir`, in the [limits](/workflow.md#limits).
* **Work without the plan**: `/devboard:work <issue>` resumes or reworks an open work PR on a laptop that lacks the plan file, going by the PR's review feedback, in [lifecycle](/workflow.md).
* **Local plans**: `/p` writes one plan file to the per-user plan folder (`devboard plan path <issue>`) with no branch, PR, or issue comment; the board's plan page is where it is read, **Work** approves it, **Re-plan** asks in the session what to change, and the work session ticks the file instead of commenting on the PR, whose body is a short summary. Plan PRs, `claude/plan-<n>`, committed `plans/` folders, plan rejection, and the `(plan)` commit area are gone, in the [lifecycle](/workflow.md).

## 2026-12-09
* **Open source**: examples are neutral, sessions need no access to this repo, the token can be a plain env file with 1Password as the option, and Tailscale is stated as optional, in [launching](/conventions.md#account-and-main) and the [lifecycle](/workflow.md).
* **Name**: the plugin is `devboard` and its skills are `/devboard:*`; a repo set up under the old name re-runs `/devboard:setup` once, in [install](/install.md).
* **Plugin install**: the plugin comes with the devboard package and is loaded per session with `--plugin-dir`, so there is no install, marketplace, or auto-update, and `/factory:setup` no longer offers them, in [install](/install.md).

## 2026-12-06
* **Design step**: the new `design` skill draws two to four UI directions on a design canvas and asks which to build, and `work`, `p`, and `refine` run it for an open look-and-feel question, in the [design step](/workflow.md#design-step).

## 2026-12-05
* **Plugin install**: the plugin is installed once per laptop at user scope with auto-update on, repos no longer declare it, and `/factory:setup` removes a repo's old entries, in [install](/install.md).
* **Plugin hooks**: the plugin approves `Read` of its own files, so skills read them without a prompt, in [install](/install.md) and the [limits](/workflow.md#limits).
* **Main ruleset**: the template allows only squash and rebase merges into `main`, in [repo settings](/setup.md#repo-settings).
* **Repo setup**: the account sessions run as comes from each developer's devboard profile, so the **Bot** key, `.env.claude`, and its template are gone, in [launching](/conventions.md#account-and-main) and the [guardrails](/workflow.md#guardrails).
* **Scout**: promote takes picks from every comment on a report, whoever wrote it, in scout.md.
* **Repo setup**: `.env.claude` sets the machine account as committer only, so the author stays the developer, in [install](/install.md).

## 2026-10-28
* **README tree**: [OKF docs bundles](/okf.md) describes the optional README tree generated by `bun test/okf.ts tree` and checked by `docs.test.ts`.

## 2026-10-26
* **Initialization**: Made the plugin docs an OKF v0.2 bundle and added [OKF docs bundles](/okf.md).
* **Repo setup**: Added the machine account, GitHub repo settings, OKF docs, and starting fresh from web-db-factory to [install](/install.md); linked the `main` ruleset template from the [guardrails](/workflow.md#guardrails).
