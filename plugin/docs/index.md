---
okf_version: "0.2"
---

# devboard plugin documentation

This folder is an [OKF](okf.md) v0.2 bundle, checked by `devboard/src/okf.test.ts`.

# Workflow

* [Workflow](workflow.md) - The workflow skills and the stages from ticket to merged PR, running without a ticket, launching a session, the guardrails, the review and design steps, and the known limits.
* [Session conventions](conventions.md) - The rules every workflow skill shares - preconditions, account and main, worktrees, shell commands, claims, tracker moments, traces, commit messages, editing files, and handing off.

# Setting up a repo

* [Install](install.md) - How the plugin reaches a session - the devboard CLI on PATH, the plugin coming with the package, CLAUDE_CODE_PLUGIN_DIRS, the managed-settings fallback, old installed copies, and the shell helpers.
* [Hooks and session rules](hooks.md) - The hooks the plugin registers (devboard-hook, read and worktree approval) and the session rules it adds to every session.
* [Antigravity layout](antigravity.md) - How the plugin folder doubles as a native Antigravity plugin, and which files each harness reads.
* [Repo config](repo-config.md) - What the skills need from a repo's devboard.json - issues and code, tracker, sessionPrefix, branchPrefix, committed or per-user, the defaults without one, the servers station, and the board's states.
* [Workflow settings](workflow-settings.md) - The keys of a repo's workflow object in devboard.json that the skills read with devboard config workflow, what each holds, and what the skills do without it.
* [Setup output](setup-output.md) - What /devboard:setup writes for a committed or a per-user config - scripts, ignores, docs bundle, workflow pages - and how a repo's docs work as an OKF bundle.
* [Repo settings](repo-settings.md) - The GitHub rulesets and repo settings the workflow relies on, what each enforces, and the devboard doctor line that checks it.
* [OKF docs bundles](okf.md) - The devboard profile of the Open Knowledge Format v0.2 - how a devboard repo lays out and checks its docs/ folder.

# History

* [Update log](log.md) - Changes to this documentation bundle.
