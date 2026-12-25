---
type: Reference
title: Workflow settings
description: The keys of a repo's workflow object in devboard.json that the skills read with devboard config workflow, what each holds, and what the skills do without it.
resource: ../../devboard/src/config.ts
tags: [setup, config]
---

# Workflow settings

The skills read repo specifics from the `workflow` object in the repo's `devboard.json` ([Repo config](repo-config.md)). They run `devboard config workflow` once and use its keys.

- A config with no `workflow` object, or `"workflow": null`, has every key unset.
- Every key is a string and optional: `""` or missing means not set, and the table says what the skills do then.
- The skills name the keys in bold (**Verify**, **Worktree setup**…), as the first column does.
- Keep each value to the facts and link the repo's docs rather than repeating them. Set one with `devboard config set workflow.<key> "<value>"`.

| Key | `workflow` key | What it holds | When missing |
| --- | --- | --- | --- |
| **Worktree setup** | `worktreeSetup` | Commands to run at a fresh worktree's root before working in it: installing dependencies, copying gitignored env files, starting a database the tests need. Usually `worktree-setup.sh`, from the plugin's [`templates/worktree-setup.sh`](../templates/worktree-setup.sh), named as `bin/dev/worktree-setup.sh` or by absolute path depending on [the config's location](setup-output.md). Keep them plain commands or a repo script: a worktree session refuses git inside `$(…)`, variables, or heredocs ([Limits](conventions.md#shell-commands-in-a-worktree)), so finding the main checkout (`git rev-parse --git-common-dir`) belongs in the script. | Nothing is run. |
| **Verify** | `verify` | How to check a change: the commands per area, or a local skill to follow, and any rule such as a lock around a shared test database. | The skills ask the user once how to check the change. |
| **Commit areas** | `commitAreas` | The `<area>` list for commit subjects and how to derive it from the staged paths. | Subjects drop the area: `#<issue>: <blurb>`. |
| **Commit format** | `commitFormat` | The rule for a commit subject, in words. | The [Commit messages](conventions.md#commit-messages) convention, which is also the default `devboard init` writes. |
| **Try it** | `tryIt` | The commands for running a branch on your machine, shown in the work PR's final comment. | The **Try it** section names only `/devboard:serve`. |
| **Docs** | `docs` | Where the docs map lives, for grounding issues and plans in the docs. Normally the [OKF](okf.md) bundle's `docs/index.md`. | The skills use `docs/index.md` if it exists, else look for a README and a `docs/` folder. |
| **Scale** | `scale` | Team and user size, which sets how hard issue and refine bias toward small. | Assume a small team and bias toward the smallest change. |
| **Serve notes** | `serveNotes` | For `/devboard:serve`: example pages to link, how to find a record id, and warnings to give, such as a schema the servers push to a shared database. | Link the app's root unless the page is obvious from the change. |

## Example

```json
"workflow": {
  "worktreeSetup": "bin/dev/worktree-setup.sh; it fails when the main checkout has no .env, so stop and report then.",
  "verify": "bun run test and bun run typecheck in the package the change touches. After a schema change, run bun run db:generate, and say in the PR body that the reviewer's backend applies it to the shared dev database on its next start.",
  "commitAreas": "docs/dev/claude-ticket-workflow.md#commit-messages",
  "commitFormat": "`#<issue>: (<area>) <blurb>`; outside a ticket drop `#<issue>: `; drop `(<area>) ` when there are no commit areas.",
  "tryIt": "_check claude/<issue>-<slug>, then bun run dev; add bun install after a dependency change.",
  "docs": "the OKF bundle, docs/index.md",
  "scale": "about 20 users and 2 developers; bias hard toward the smallest change.",
  "serveNotes": "pages are under /items and /items/$itemId; for a route that needs an id, use one already known from the conversation, the PR, or the user, else link the list page and say how to reach it; never query the dev database for ids."
}
```
