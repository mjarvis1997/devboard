---
name: dev-help
description: Print a short --help style list of the devboard plugin's workflow skills (issue, refine, design, plan, work, review, no-plan, serve, setup). Use when the user runs `/devboard:dev-help` or `/dev-help`, or asks what skills or commands are available for the ticket workflow.
---

Reply with exactly this block and nothing else. Do not call any tools.

```
/devboard:issue  <description>        file a small, scoped GitHub issue
/devboard:refine <issue>              settle a vague issue's product decisions with you
/devboard:design <element and goal>   draw 2-4 UI directions on a canvas and ask which to build
/p               [<issue>]            write a local plan; with an issue, the board shows it
/devboard:work   <issue|plan file>    implement a plan; with an issue, open a work PR
/devboard:review <issue>              post a comment review on the work PR
/devboard:no-plan <description>       tiny, fully specified edit as its own PR (else issue)
/devboard:serve  <issue|branch|stop>  run a branch on the dev servers (localhost + tailnet)
/devboard:setup                       set this repo up for the workflow (board, config, docs)

devboard start                        dashboard: pipeline, sessions, locks; launches the skills
devboard rc  (_rc)                    Claude Code as your profile with Remote Control; starts the board first
devboard doctor                       check this machine and repo are set up, with fixes

flow: issue → refine N → plan N → read plan, click Work → work N → review N → serve N → merge work PR
docs: the devboard plugin's docs/lifecycle.md, and this repo's settings (devboard config workflow)
```
