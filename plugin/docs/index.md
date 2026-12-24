---
okf_version: "0.2"
---

# devboard plugin documentation

This folder is an [OKF](okf.md) v0.2 bundle, checked by `devboard/src/okf.test.ts`.

# Workflow

* [Lifecycle](lifecycle.md) - The workflow skills and how they are invoked, the six stages from plan to merged PR, running without a ticket, and where to read each thing.
* [Tracker moments](tracker-moments.md) - The moments the skills fire with devboard track, how a repo maps them to board changes, how an issue is claimed, and the traces devboard reads an issue's stage from.
* [Review](review.md) - How /devboard:review posts a comment review on a ready work PR, why it never approves or requests changes, and how a profile's stages.review and autoReview pick its runner and start it.
* [Design step](design-step.md) - How the design skill settles an open look-and-feel question with two to four directions on a canvas, and where work, p and refine run it.
* [Commit messages](commit-messages.md) - The default commit subject convention for the work and no-plan skills, and how a repo's Commit areas and Commit format change it.
* [Launching](launching.md) - How a workflow session is started, which account it acts as, and which permission mode to run it in.
* [Handing off](handing-off.md) - How a skill that finishes a stage hands the next stage to a devboard button instead of naming the next skill.
* [Guardrails](guardrails.md) - What keeps workflow sessions safe - session identity, main protection, plan-first approval, and worktrees.
* [Limits](limits.md) - Known limits of running the workflow - shared resources, what auto mode and worktree sessions refuse, read blocks, per-machine plans, and plain http.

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
