# Documentation Update Log

## 2026-12-27
* **Finished sessions close by themselves**: [daily usage](/guides/daily-usage.md#closing-sessions) and [features](/guides/features.md) say the board closes a session once its work shows on GitHub, so the same skill can start again at once.

## 2026-12-26
* **One board server for every repo**: [features](/guides/features.md) describes Several repos, one server serving each repo you start under `/<owner>/<repo>/`, with the header switcher and its attention counts, and [daily usage](/guides/daily-usage.md) says start adds a repo to it and stop stops it for all of them.
* **devboard reference regrouped**: [purpose](/purpose.md), the [guides](/guides/setup.md) ([daily usage](/guides/daily-usage.md), [features](/guides/features.md), [GitHub account and settings](/guides/github.md)) and [development](/dev/claude-github.md) pages are tightened and link the 8 regrouped devboard reference pages; the [index](/index.md) no longer says one page per topic.

## 2026-12-25
* **Plugin setup pages merged**: [setup](/guides/setup.md) and [GitHub account and settings](/guides/github.md) link the plugin's new setup page.
* **Plugin workflow pages merged**: [Claude ticket workflow](/dev/claude-ticket-workflow.md), [daily usage](/guides/daily-usage.md) and [purpose](/purpose.md) link the plugin's new workflow and session conventions pages.

## 2026-12-24
* **Review skill**: [Claude ticket workflow](/dev/claude-ticket-workflow.md) lists the plugin's new review skill.
* **Refined cards**: [daily usage](/guides/daily-usage.md) says the **Refine** button goes away once the issue is refined.
* **GitHub guide**: new [GitHub account and settings](/guides/github.md) guide with the session account and PAT steps and the ruleset, delete-branch, and board-view click paths, moved from the plugin's old repo setup page; [setup](/guides/setup.md) links it and the plugin's new install and setup-output pages, and [Claude ticket workflow](/dev/claude-ticket-workflow.md) links the install page.
* **Plugin workflow pages**: [purpose](/purpose.md), [daily usage](/guides/daily-usage.md), and [Claude ticket workflow](/dev/claude-ticket-workflow.md) link the plugin's new one-topic pages in place of `workflow.md`.

## 2026-12-23
* **Shared machine**: [setup](/guides/setup.md) links devboard's new page on running on a shared Linux machine.
* **Machine, not laptop**: pages say machine for wherever devboard runs, and setup's once-per-machine parts are once per account on a shared one, in [purpose](/purpose.md), [setup](/guides/setup.md), [daily usage](/guides/daily-usage.md), [features](/guides/features.md), and [Claude + GitHub](/dev/claude-github.md).
* **Guides and the docs home**: new [setup](/guides/setup.md), [daily usage](/guides/daily-usage.md), and [features](/guides/features.md) guides, and the [index](/index.md) now says these docs are for people and the agent reference is in `devboard/docs` and `plugin/docs`.
* **devboard reference split**: links into devboard's docs point at its new one-topic pages, in [purpose](/purpose.md), [Claude + GitHub](/dev/claude-github.md), and [Claude ticket workflow](/dev/claude-ticket-workflow.md).

## 2026-12-14
* **Purpose**: Claude Code and the Antigravity CLI are devboard's runners, in [purpose](/purpose.md).

## 2026-12-12
* **Runners**: the Harness layer and the Open list say Claude Code is devboard's only runner today, behind the runner seam, in [Purpose](/purpose.md).

## 2026-12-11
* **Scout removed**: the skills list no longer has scout, in [Claude ticket workflow](/dev/claude-ticket-workflow.md).
* **Ticket workflow**: the repo settings the skills read moved from `CLAUDE.md` to the `workflow` object in `devboard.json`, in [Claude ticket workflow](/dev/claude-ticket-workflow.md).

## 2026-12-10
* **Profiles**: the devboard profile is kept in `~/.devboard/`, in [Claude + GitHub](/dev/claude-github.md).
* **Plans**: plans are local per-user files, the Work click approves the plan, and "Stateless" names plans as its exception, in [Purpose](/purpose.md); the `(plan)` commit area is gone, in [Claude ticket workflow](/dev/claude-ticket-workflow.md).

## 2026-12-09
* **Token delivery**: a plain env file first, 1Password as the option, in [Claude + GitHub](/dev/claude-github.md).
* **Name**: the project is called devboard throughout, in [Purpose](/purpose.md).
* **Plugin install**: the plugin comes with devboard, not a per-laptop install, in [Claude ticket workflow](/dev/claude-ticket-workflow.md).

## 2026-12-08
* **Purpose**: added [Purpose](/purpose.md), which states what factory is for, its principles, and its bounds.

## 2026-12-06
* **Skills**: `design` joins the list of plugin skills, in [Claude ticket workflow](/dev/claude-ticket-workflow.md).

## 2026-12-05
* **Plugin install**: this repo's `.claude/settings.json` is gone; the plugin is installed once per laptop, in [Claude ticket workflow](/dev/claude-ticket-workflow.md).
* **Session identity**: sessions act as the account in each developer's devboard profile; the repo names no bot and has no `.env.claude`, in [Claude + GitHub](/dev/claude-github.md).
* **Commit identity**: the machine account is the committer only and the author stays the developer, in [Claude + GitHub](/dev/claude-github.md).

## 2026-11-01
* **Initialization**: Created the OKF v0.2 bundle with [Claude ticket workflow](/dev/claude-ticket-workflow.md) and [Claude + GitHub](/dev/claude-github.md).
