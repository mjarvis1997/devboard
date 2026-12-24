---
okf_version: "0.2"
---

# devboard plugin documentation

This folder is an [OKF](okf.md) v0.2 bundle, checked by `devboard/src/okf.test.ts`.

# Workflow

* [Lifecycle](lifecycle.md) - The workflow skills and how they are invoked, the six stages from plan to merged PR, running without a ticket, and where to read each thing.
* [Tracker moments](tracker-moments.md) - The moments the skills fire with devboard track, how a repo maps them to board changes, how an issue is claimed, and the traces devboard reads an issue's stage from.
* [Design step](design-step.md) - How the design skill settles an open look-and-feel question with two to four directions on a canvas, and where work, p and refine run it.
* [Commit messages](commit-messages.md) - The default commit subject convention for the work and no-plan skills, and how a repo's Commit areas and Commit format change it.
* [Launching](launching.md) - How a workflow session is started, which account it acts as, and which permission mode to run it in.
* [Handing off](handing-off.md) - How a skill that finishes a stage hands the next stage to a devboard button instead of naming the next skill.
* [Guardrails](guardrails.md) - What keeps workflow sessions safe - session identity, main protection, plan-first approval, and worktrees.
* [Limits](limits.md) - Known limits of running the workflow - shared resources, what auto mode and worktree sessions refuse, read blocks, per-machine plans, and plain http.

# Setting up a repo

* [Using the plugin in a repo](repo-setup.md) - What a repo, its GitHub settings, and each machine need so the skills and the board can run the ticket workflow there.
* [OKF docs bundles](okf.md) - The devboard profile of the Open Knowledge Format v0.2 - how a devboard repo lays out and checks its docs/ folder.

# History

* [Update log](log.md) - Changes to this documentation bundle.
