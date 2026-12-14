# Documentation Update Log

## 2026-12-14
* **Board restyle**: the header is sticky, Stations and Sessions are one Stations & sessions panel beside Waiting on you (2/3 and 1/3 on a laptop), each lane has its own colour carried onto its cards, and an empty lane says "Nothing here", in [The page](/devboard.md#the-page).

## 2026-12-12
* **Doctor checks move targets**: the tracker's doctor lines are the board (found, writable) and each `move` target in `tracker` present, failing with the moment that names a missing one; the Status-options and repo-linked lines and `devboard board-options` are gone, the standard mapping is now an example that `/devboard:setup` builds from the board's own states, and the board needs no option names, in [doctor](/devboard.md#doctor), [Tracker](/devboard.md#tracker), and [Project board](/devboard.md#project-board).
* **Tracker states**: `devboard issue states` prints the board's single-select fields and their options as JSON through the tracker's new optional `states` read, exiting 3 when the tracker can't list them, in [Issue and PR commands](/devboard.md#issue-and-pr-commands).
* **Session runners**: each session records its runner (from the launch and the hook's new `X-Devboard-Runner` header) and reads its states and Join link (`joinUrl`, was `remoteUrl`) through it; the snapshot carries what each runner supports, and for a runner with no Join link the page's **Join** copies `tmux attach -t <session>`. Older registry files load as Claude Code sessions, in [Session hooks](/devboard.md#session-hooks), [Sessions](/devboard.md#sessions), and [The page](/devboard.md#the-page).
* **Profile runners**: a profile declares `runners` (name → `{ type, args }`), a `defaultRunner`, and a `stages` map (plan, work, serve, refine → a runner name); board launches use the stage's runner, `rc` the default, and a bare profile gets one `claude` runner. `devboard.json`'s `claudeArgs` becomes `runnerArgs`, keyed by runner type. **Release note**: a `claudeArgs` in `devboard.json` or a profile is now an error that prints its replacement, in [Profiles](/devboard.md#profiles) and [Configuration](/devboard.md#configuration).
* **Runners**: the agent harness is reached through a runner seam (`src/runners.ts`, Claude Code in `src/runners/claude.ts`): it builds the board's and `rc`'s commands, the skill prompt, and the plugin flag, maps hook events to session states, finds the Join link, and runs doctor's Claude Code checks. The launcher takes `DEVBOARD_CMD`, `DEVBOARD_PROMPT`, `DEVBOARD_READY`, and `DEVBOARD_RUNNER` in place of `DEVBOARD_CLAUDE_ARGS`; behaviour is unchanged, in [Runners](/devboard.md#runners) and [Launching sessions](/devboard.md#launching-sessions).
* **Workflow settings**: `workflow` always resolves, with every key at its default when the file has none, so `devboard config workflow` always prints it and doctor lists an absent one as plain `workflow`; `envFile`, `secrets`, and `bot` in `devboard.json` are now ordinary unknown keys, in [devboard](/devboard.md#configuration).

## 2026-12-11
* **PR commands**: `devboard pr find|create|ready|edit|comment|feedback|reply` reach the code host for the skills, finding work PRs by branch rather than title, and `devboard auth` reports the code host's account too, in [Issue and PR commands](/devboard.md#issue-and-pr-commands).
* **Issue commands**: `devboard issue view|create|edit|comment|assign|close|labels`, `devboard me`, and `devboard auth` reach the tracker for the skills, with JSON reads and exit 3 when the tracker can't do an action, in [Issue and PR commands](/devboard.md#issue-and-pr-commands); the tracker's `assign: "me"` resolves as `devboard me` does.
* **Doctor and rc through the hosts**: doctor's account, repo access, and repo-settings lines come from the code host and its board lines from the tracker, with the same output for GitHub; `rc`'s launch access check is the code host's, in [doctor](/devboard.md#doctor). A new [Upgrading](/devboard.md#upgrading) section says what 0.28 needs in `devboard.json`.
* **Trackers and code hosts**: the board, `devboard status`, `devboard track`, and claims reach GitHub only through an issue tracker and a code host (`src/hosts.ts`, GitHub in `src/github/`); the poll is still one GraphQL request, and `devboard status <n> <status>` says so and exits 1 when the tracker can't move issues, in [devboard](/devboard.md#trackers-and-code-hosts).
* **Configuration**: `devboard.json` must declare its issue tracker and code host, `"issues": { "kind": "github", "project": "<board title>" }` and `"code": { "kind": "github" }`; `project` moves into `issues`, and a top-level `project` is an error saying so. `devboard init` writes both. A tracker moment mapped to an action the tracker kind can't run is a config error. **Release note**: every existing `devboard.json` needs this change, in [devboard](/devboard.md#configuration) and [Tracker](/devboard.md#tracker).
* **Issue ids**: issues are named by a string issue id, a GitHub number or a tracker key like `ENG-45`, through session names, work branches, worktrees, plan files, lock files, the CLI, the API (`/api/state` issues and backlog carry `id` instead of `number`), the plan page, and the launch script; GitHub names are unchanged, in [Traces](/devboard.md#traces).
* **Doctor**: the output is split into **Required** and **Optional** sections, and doctor exits 1 only when a Required check fails (or a configured server script is missing). The OKF bundle (either config location), the `main` ruleset, the servers station, a new test-DB line, and new bot-branches ruleset and delete-branch-on-merge lines are Optional: ✓ or a `·` info line with a `to add:` hint, in [devboard](/devboard.md#doctor).
* **Doctor**: with a per-user config and no OKF docs bundle, the bundle check is skipped (`optional with a per-user config`) instead of failing; a committed config still fails without one, in [devboard](/devboard.md#doctor).
* **Session hooks**: the plugin's `hooks.json` has a second `SessionStart` hook that prints the plugin's session rules into the session's context, in [devboard](/devboard.md#session-hooks).
* **Scout removed**: the page's Scout control and Scout reports section, `scoutReports` in the snapshot, the `scout` and `promote` launch verbs, and issue-less sessions are gone; `scout`-labelled issues show as ordinary issues, hooks without an issue are ignored, and `doctor` no longer checks the `scout` label, in [devboard](/devboard.md#the-page), [Launching sessions](/devboard.md#launching-sessions), and [doctor](/devboard.md#doctor).
* **Doctor**: the `.claude/worktrees/` ignore fix names `.git/info/exclude` for a per-user config and `.gitignore` for a committed one; server scripts may be absolute paths outside the checkout; a new check finds the `workflow.worktreeSetup` script when that setting starts with a path, in [devboard](/devboard.md#doctor).
* **Configuration**: a `branchPrefix` key (default `"claude/"`) sets the work branch prefix; the board finds work PRs, stages, lock-file issues, and the heatmap's work PRs by it, `devboard branch work` builds branches with it, and `devboard branch prefix` prints it for the skills. A team sharing a board should commit it or agree on one value, in [devboard](/devboard.md#configuration) and [Traces](/devboard.md#traces).
* **Install**: `devboard install-local [<ref>]`, run in a clone of this repo, installs devboard globally from `origin/main` or the ref given, before a release reaches npm, in [devboard](/devboard.md#installing-from-the-repo).
* **Configuration**: `devboard.json` is committed or per-user (`~/.devboard/repos/<owner>/<repo>/devboard.json`); the committed file wins, with no merging. `devboard init` writes either file with every key at its default, `devboard config` with no key prints the file and the whole config, `devboard config set` edits one key with validation, and `doctor` names the file and the keys it doesn't state. A new `workflow` object holds the ticket-workflow settings the skills read; `null` stations and a `null` workflow are the same as omitted, and `devboard config <key>` exits 1 for a `null` value as for a missing one, in [devboard](/devboard.md#configuration) and [doctor](/devboard.md#doctor).
* **Tracker**: a `tracker` key in `devboard.json` maps workflow moments (`filed`, `refined`, `plan-started`, `plan-ready`, `work-started`, `work-ready`) to actions (`move` a project field, `comment`, `assign`), and `devboard track <moment> <issue>` runs them; the skills fire moments instead of setting Status. **Release note**: a repo without a `tracker` key no longer has its board items moved; add the standard mapping to keep them; it leaves a ready plan `In Progress`, since `In Review` now means a ready work PR only, in [devboard](/devboard.md#tracker).
* **Page**: a **Backlog** section lists open unassigned issues with **Assign to me**, which assigns you through the new `POST /api/assign` and moves the issue to To Do, in [devboard](/devboard.md#the-page) and [Launching, claims, and release](/devboard.md#launching-claims-and-release).
* **Pipeline stages**: stages no longer read the project `Status`: they come from the work PR, open/closed, and this laptop's sessions, work worktree, and plan file; a live plan session is Planning until the plan file is written after it started; unassigned open issues are dropped, and the `backlog` stage is gone, in [devboard](/devboard.md#pipeline-stages).
* **Page**: a **Teammates** section lists open issues assigned only to other devs; the To Do lane is your assigned issues, and **Ready**, **Release claim**, and the `stale claim` badge are gone, in [devboard](/devboard.md#the-page).
* **Launching**: refine runs on To Do only, the `In Progress` with no assignee refusal, `/api/ready`, and `/api/release` are gone, and an idle refine session is finished once its issue closes or changes after the session started, in [devboard](/devboard.md#launching-claims-and-release).
* **Cat room**: teammates' cats nap in the rose bed, and the mad cat is gone, in [devboard](/devboard.md#cat-room-pets).

## 2026-12-10
* **Profiles and plans**: both live under one per-user folder, `~/.devboard` (`DEVBOARD_HOME` to change it), not `~/.config/devboard/` and `~/.local/share/devboard/plans/`; the XDG variables are no longer read, and `doctor` and `rc` print the command that moves the old folders, in [devboard](/devboard.md#profiles).
* **Plans**: sessions are no longer started with `--add-dir` on the plan folder, whose trust prompt on every start blocked board launches; auto mode covers plan edits, in [devboard](/devboard.md#plans).
* **Launching**: `work` without a plan file is refused only when the issue has no open work PR, so **Resume** and **Re-work** run on a laptop that lacks the plan, in [devboard](/devboard.md#launching-claims-and-release).
* **Pipeline stages**: `In Progress` with the issue's `work-<n>` worktree in the checkout is `working`, so a work session started outside the board is not shown as Planning, in [devboard](/devboard.md#pipeline-stages).
* **Launching**: `plan` is refused beside a live `work` session on the issue and `work` beside a plan session that is not idle, and the card hides the button, in [devboard](/devboard.md#launching-claims-and-release).
* **Upgrade note**: finish or re-plan in-flight tickets before upgrading; committed `plans/` folders are no longer read. `devboard link --plan <issue>` prints the plan page's URLs, in [devboard](/devboard.md#doctor).
* **Page**: a plan page at `/plan/<n>` renders the local plan read-only and live; the lanes are To Do, Planning, Plan ready, Working, and Work review, Plan ready offers **Work** and **Re-plan**, cards and waiting rows link `plan`, and the cat room's mat is no longer a stage spot, in [devboard](/devboard.md#the-page).
* **Pipeline stages**: stages come from the work PR, `Status`, and the local plan file; the plan PR, plan branch, step comments, plan rejection, and the `ready_to_work` stage are gone, `work` is refused without a plan file, and `GET /api/plan/<n>` serves the plan, in [devboard](/devboard.md#pipeline-stages).
* **Plans**: a plan is one markdown file in a per-user folder keyed by the `origin` repo; `devboard plan dir` and `plan path <issue>` print it, sessions get `--add-dir` on it, and the approach marker reads `Choose an approach when work starts`, in [devboard](/devboard.md#plans).

## 2026-12-09
* **Releasing**: the release workflow publishes by npm trusted publishing instead of the `NPM_TOKEN` secret, in [devboard](/devboard.md#releasing).
* **Install**: devboard is `@ragtag-dev/devboard` on public npm under Apache 2.0, installed with one command and no token; the release workflow publishes there with the `NPM_TOKEN` secret, in [devboard](/devboard.md#install).
* **Open source**: the config example is neutral, links into a private repo are gone, `doctor` no longer checks access to the plugin's repo, and 1Password and Tailscale are described as optional, in [devboard](/devboard.md#profiles).
* **Name**: the project has one name, devboard; the dashboard is "the board" where the parts are told apart, and `doctor` fails while the old install is enabled, in [devboard](/devboard.md#doctor).
* **Plugin**: the package carries the plugin; `rc` and the launcher load it with `--plugin-dir`, and `devboard plugin-dir` prints its folder, in [devboard](/devboard.md#plugin-dir).
* **CLI**: `doctor` checks the plugin is bundled and that no installed copy is left; the auto-update and plugin repo checks are gone, in [devboard](/devboard.md#doctor).
* **CLI**: `rc` no longer offers to install the plugin before its `/factory:setup` offer, in [devboard](/devboard.md#rc).

## 2026-12-06
* **CLI**: `start`, and `rc` when it starts the board, open the board in the browser unless a page reconnects or the launch is over SSH, in [devboard](/devboard.md#starting-it).
* **Page**: the header shows the repo's name, a menu of the other running devboards when there are any, in [devboard](/devboard.md#other-boards).

## 2026-12-05
* **Session hooks**: the plugin that registers them is installed per laptop, not enabled by the repo, in [devboard](/devboard.md#session-hooks).
* **CLI**: `rc` offers to install the plugin at user scope before its `/factory:setup` offer, in [devboard](/devboard.md#rc).
* **CLI**: `doctor` checks the plugin on the laptop: enabled in `~/.claude/settings.json`, no entries left in the repo, and auto-update on, in [devboard](/devboard.md#doctor).
* **Releasing**: merging a version bump publishes devboard, tags it, and creates a GitHub Release, in [devboard](/devboard.md#releasing).
* **Session hooks**: the plugin's `hooks.json` also holds a hook that is not devboard's, in [devboard](/devboard.md#session-hooks).
* **CLI**: `devboard stop` stops the board `rc` started, in [devboard](/devboard.md#stop).
* **CLI**: every session and board runs as the user's profile; `devboard.json` no longer has `envFile`, `secrets`, or `bot`, and `rc` and `start` refuse without a profile, in [devboard](/devboard.md#profiles).
* **CLI**: `doctor` checks the profile's env file, and its committer against the token's account, in [devboard](/devboard.md#doctor).
* **CLI**: `doctor` checks the env file's `GIT_COMMITTER_EMAIL`, now that the machine account is the committer only, in [devboard](/devboard.md#doctor).
* **CLI**: a profile session checks the token reaches the repo and accepts its pending invitation, in [devboard](/devboard.md#repo-access).
* **CLI**: `rc` starts a session from a per-user profile in `~/.config/devboard/profiles.json` where there is no `devboard.json`, in [devboard](/devboard.md#profiles).

## 2026-11-17
* **CLI**: `doctor` fails an env file whose `op://` reference is still the template placeholder, in [devboard](/devboard.md#doctor).

## 2026-11-01
* **CLI**: `rc` offers `/factory:setup` in a checkout without a `devboard.json`, in [devboard](/devboard.md#rc).

## 2026-10-26
* **Initialization**: Made the devboard docs an OKF v0.2 bundle.
* **CLI**: Documented `rc`, `shell`, and `doctor`, and the `port` and `bot` config keys, in [devboard](/devboard.md).
