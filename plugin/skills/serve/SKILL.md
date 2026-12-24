---
name: serve
description: Stand up the dev servers for a ticket's work branch (or any branch) so it can be tried on the machine or from a phone or another device over the tailnet, and tear them down again. Checks the branch out in a `serve-<issue>` worktree, runs the repo's devboard servers `up` command, and replies with the URLs. Use when the user runs `/devboard:serve <issue-number>`, `/devboard:serve <branch>`, or `/devboard:serve stop` (or `/serve …`), or asks to start, serve, or stand up the dev servers for a ticket, branch, or PR, or to stop them.
---

# Serve a branch

`/devboard:serve <issue-number>`, `/devboard:serve <branch>`, or `/devboard:serve stop`

Serves a branch on the machine's dev servers without touching the user's own checkout. The same servers answer on `http://localhost:<appPort>` at the machine and on the remote URL from another device. The remote URL exists only with devboard's `remoteUrl` setting or Tailscale running; without either, give the localhost URL alone. It does not review, edit, or merge anything. The servers keep running after the session's turn ends, until `/devboard:serve stop` or a later `up` replaces them.

The commands come from the servers station in the repo's `devboard.json`, committed or per-user ([Configuration](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/configuration.md)), and the pages to link and warnings to give from **Serve notes** in the repo's workflow settings: run `devboard config workflow` once and use its keys ([repo-setup.md](../../docs/repo-setup.md#3-the-workflow-settings)).

## Preconditions

```bash
command -v devboard
devboard config --raw stations.servers.up
```

If `devboard` is not on `PATH`, stop and point at [repo-setup.md](../../docs/repo-setup.md#2-install-devboard). If the config lookup exits 1, the repo has no servers station: reply in one line that this repo has nothing to serve, and stop. Otherwise it prints the `up` command; run it as written below, not through `sh -c "$(…)"`, which a worktree session refuses ([limits.md](../../docs/limits.md#worktree-sessions-refuse-untraceable-git)).

## Start

1. Resolve the branch. Given a branch name, use it. Given an issue number, use the open work PR from `/devboard:work` for that issue: `devboard pr find <issue> --open` prints it as JSON, with its `branch`, `number`, and `url`. Stop and report if there is no open work PR; a plan alone has nothing to serve.
2. Run `devboard worktree add serve-<issue>` (or `serve-<branch slug>`) on its own, then make the printed path the session's working directory for everything after (in Claude Code, `EnterWorktree` with `path` set to it; in a harness without such a tool, `cd` there and run every later command from it). Check out the branch inside it:
   ```bash
   git fetch origin <branch>
   git switch -c <branch> origin/<branch>
   ```
   Then run the repo's **Worktree setup** commands. If the worktree already exists from an earlier serve, `devboard worktree add` prints it unchanged: reuse it and move it to the remote tip with `git fetch origin <branch> && git reset --hard origin/<branch>` instead (work branches are force-pushed after each rebase, so `git pull` fails), then run **Worktree setup**.
3. Give any warning **Serve notes** asks for that applies to this branch (such as a schema the servers push to a shared database), judged from `git diff --name-only origin/main...HEAD`.
4. Start the stack from the worktree root by running the `up` command from the preconditions as printed. Serving is last-one-wins: a second `up` takes over from an earlier one. If it reports a port held by something it did not start (the user's own dev servers), relay that refusal; don't kill anything.
5. Run `devboard serving` for the URLs: it prints `worktree=… branch=… issue=… app=<localhost URL> remote=<remote URL>` (no `remote=` without `remoteUrl` or Tailscale). Reply with one line: the PR (if any), then the remote and localhost app URLs, labelled, and a pointer to the plan steps' **Verification** sections. When the change being tried lives on a particular page, link that page (remote and localhost) rather than the root; see [Linking the page](#linking-the-page). Write the URLs bare, not in backticks, so they are clickable. Nothing else.

Do not exit the worktree: the running servers are serving files from it.

## Refresh a running stack

When another skill (such as `/devboard:work` after pushing a step or a review fix) changes a branch that is already being served, it refreshes the stack instead of telling the user to run `/devboard:serve`:

1. `devboard serving`. If its `worktree=` is not this branch's `serve-<issue>` worktree (or it prints nothing, or exits 1), stop here and just mention `/devboard:serve <issue>`.
2. In that worktree: `git fetch origin <branch> && git reset --hard origin/<branch>`, then the **Worktree setup** commands. Check `git status` first; the worktree holds no work of its own, but don't discard changes you didn't expect.
3. Restart by running the `up` command (`devboard config --raw stations.servers.up` prints it) from the worktree root. Always restart, even when a dev server would hot-reload the change: a restart also picks up dependency, schema, and backend changes. If `up` refuses because a port it did not start is held, relay the refusal.
4. Reply with the links to the page being tried (below).

## Linking the page

When the user is trying a specific change, link the page it's on, on both the remote and localhost hosts (the `app=` and `remote=` URLs from `devboard serving` plus the path). **Serve notes** lists the repo's pages. For a route that needs a record id, use an id that is already known from the conversation, the PR, or the user. Otherwise link the nearest page that lists them and say in a few words how to reach the target from there. Don't query a dev database for the user's records to find an id.

## Stop

`/devboard:serve stop`: run `devboard config --raw stations.servers.down`, then run the command it prints.

Run it from the repo root or any worktree (the servers are machine-wide). Then return to the repo root (in Claude Code, `ExitWorktree` with `action: "keep"`, since it doesn't remove a worktree entered by path), run `devboard worktree remove <name>` with the serve worktree's name (`serve-<issue>` or `serve-<branch slug>`, its folder under `.devboard/worktrees/`; its changes can go, since the branch lives on GitHub), and reply with one line saying the servers are down.

## Relationship to the other skills

`/devboard:work <issue>` removes its worktree when it finishes, so the branch is not checked out anywhere afterwards; this skill is how it gets served. A stack left up here holds the app's ports, so when a stack is up and the user says they want to run the dev servers themselves, stop it first.
