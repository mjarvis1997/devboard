---
name: serve
description: Stand up the dev servers for a ticket's work branch (or any branch) so it can be tried on the machine or from a phone or another device over the tailnet, and tear them down again. Checks the branch out in a `serve-<issue>` worktree, runs the repo's devboard servers `up` command, and replies with the URLs. Use when the user runs `/devboard:serve <issue-number>`, `/devboard:serve <branch>`, or `/devboard:serve stop` (or `/serve …`), or asks to start, serve, or stand up the dev servers for a ticket, branch, or PR, or to stop them.
---

# Serve a branch

`/devboard:serve <issue-number>`, `/devboard:serve <branch>`, or `/devboard:serve stop`

Serves a branch on the machine's dev servers without touching the user's own checkout, on `http://localhost:<appPort>` at the machine and on the remote URL from another device. The remote URL exists only with devboard's `remoteUrl` setting or Tailscale; without either, give the localhost URL alone. It does not review, edit, or merge anything. The servers keep running after the turn ends, until `/devboard:serve stop` or a later `up` replaces them.

The commands come from the servers station in the repo's `devboard.json` ([Configuration](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/configuration.md)), and the pages to link and warnings to give from **Serve notes**: run `devboard config workflow` once and use its keys ([Workflow settings](../../docs/repo-config.md#workflow-settings)).

## Preconditions

```bash
command -v devboard
devboard config --raw stations.servers.up
```

If `devboard` is not on `PATH`, stop as [Preconditions](../../docs/conventions.md#preconditions) says. If the config lookup exits 1, reply in one line that this repo has nothing to serve, and stop. Otherwise it prints the `up` command; run it as written, not through `sh -c "$(…)"` ([Shell commands in a worktree](../../docs/conventions.md#shell-commands-in-a-worktree)).

## Start

1. Resolve the branch. Given a branch name, use it. Given an issue number, `devboard pr find <issue> --open` prints its open work PR as JSON, with its `branch`, `number`, and `url`; stop and report if there is none, since a plan alone has nothing to serve.
2. Run `devboard worktree add serve-<issue>` (or `serve-<branch slug>`) on its own and enter it as [Worktrees](../../docs/conventions.md#worktrees) describes. Check out the branch inside it:
   ```bash
   git fetch origin <branch>
   git switch -c <branch> origin/<branch>
   ```
   Then run **Worktree setup**. If the worktree exists from an earlier serve, `devboard worktree add` prints it unchanged: reuse it, moving it to the remote tip with `git fetch origin <branch> && git reset --hard origin/<branch>` instead (work branches are force-pushed, so `git pull` fails), then run **Worktree setup**.
3. Give any warning **Serve notes** asks for that applies to this branch (such as a schema the servers push to a shared database), judged from `git diff --name-only origin/main...HEAD`.
4. Start the stack from the worktree root with the `up` command as printed. Serving is last-one-wins: a second `up` takes over from an earlier one. If it reports a port held by something it did not start (the user's own dev servers), relay that; don't kill anything.
5. Run `devboard serving` for the URLs: it prints `worktree=… branch=… issue=… app=<localhost URL> remote=<remote URL>` (no `remote=` without `remoteUrl` or Tailscale). Reply with one line: the PR (if any), the remote and localhost URLs, labelled and bare, and a pointer to the plan steps' **Verification** sections. When the change lives on a particular page, link that page rather than the root ([Linking the page](#linking-the-page)). Nothing else.

Do not exit the worktree: the running servers are serving files from it.

## Refresh a running stack

When another skill (such as `/devboard:work` after a push) changes a branch already being served, it refreshes the stack instead of pointing at `/devboard:serve`:

1. `devboard serving`. If its `worktree=` is not this branch's `serve-<issue>` worktree (or it prints nothing, or exits 1), stop here and just mention `/devboard:serve <issue>`.
2. In that worktree, check `git status` (it holds no work of its own; don't discard changes you didn't expect), then `git fetch origin <branch> && git reset --hard origin/<branch>` and **Worktree setup**.
3. Restart with the `up` command (`devboard config --raw stations.servers.up` prints it) from the worktree root, even when a dev server would hot-reload: a restart also picks up dependency, schema, and backend changes. Relay a refusal over a held port.
4. Reply with the links to the page being tried (below).

## Linking the page

When the user is trying a specific change, link its page on both hosts (the `app=` and `remote=` URLs from `devboard serving` plus the path); **Serve notes** lists the repo's pages. For a route that needs a record id, use one already known from the conversation, the PR, or the user; otherwise link the nearest list page and say how to reach the target. Don't query a dev database for ids.

## Stop

`/devboard:serve stop`: run `devboard config --raw stations.servers.down`, then run the command it prints.

Run it from the repo root or any worktree (the servers are machine-wide). Then [leave the worktree](../../docs/conventions.md#worktrees), run `devboard worktree remove <name>` with the serve worktree's name (`serve-<issue>` or `serve-<branch slug>`; its changes can go, since the branch is on GitHub), and reply in one line that the servers are down.

## Relationship to the other skills

`/devboard:work <issue>` removes its worktree when it finishes, so this skill is how a branch gets served. A stack left up holds the app's ports, so stop it first when the user wants to run the dev servers themselves.
