---
type: Reference
title: Profiles
description: Read when choosing which GitHub account sessions and boards run as, writing ~/.devboard/profiles.json or a profile's env file, or picking a profile's token.
resource: ../src/profiles.ts
tags: [devboard, profiles, auth]
---

# Profiles

A profile is a token and runners of your own, kept outside any repo, that every session and board runs as ([`src/profiles.ts`](../src/profiles.ts)), so which GitHub account acts in a repo is each developer's choice, not something the repo commits.

## ~/.devboard

- Profiles live in `~/.devboard/profiles.json`.
- `~/.devboard` is devboard's one per-user folder ([`src/home.ts`](../src/home.ts)): the profiles, their env files, your [plans](plans.md), each repo's [sessions](sessions.md) registry, the registry of [running boards](server.md#other-boards), and your [settings](settings.md). `DEVBOARD_HOME` names another folder for all of them.
- Versions before 0.16 kept profiles in `~/.config/devboard/` and plans in `~/.local/share/devboard/plans/`. devboard no longer reads either; [`devboard doctor`](doctor.md) and `devboard rc` print the command that moves them.

## profiles.json

```jsonc
{
  // used when no profile is asked for; optional with a single profile
  "default": "personal",
  "profiles": {
    "personal": {
      // absolute, under ~/, or relative to this file; default none
      "envFile": "personal.env",
      // "op": resolve envFile with `op run`; "none" (default): load it as plain values
      "secrets": "op",
      // name → runner; type is a runner type (claude or antigravity), args are passed to it; default { "claude": { "type": "claude" } }
      "runners": {
        "claude": { "type": "claude", "args": ["--model", "claude-opus-5-5"] },
        "quick": { "type": "claude", "args": ["--effort", "low"] }
      },
      // the runner rc and unmapped stages use; optional with a single runner
      "defaultRunner": "claude",
      // plan, work, serve, refine, review → a runner name, for the board's launches; default {}
      "stages": { "serve": "quick", "review": "quick" },
      // "once" or "always": the board starts a review when the work skill marks your PR ready; default "off"
      "autoReview": "once"
    },
    "work": { "envFile": "work.env", "secrets": "op" }
  }
}
```

- `secrets` defaults to `none`: the env file holds the token itself, readable only by you (`chmod 600`), and nothing else needs installing. 1Password is optional: with `secrets: "op"` the file holds `op://` references that its CLI resolves at launch, which keeps the token off disk.
- `autoReview` starts a [review](board.md) on its own when the work skill's `devboard track work-ready` reaches the board (only from a session with `DEVBOARD_PORT`, so a board must be running): `once` on a work PR's first ready, so a Re-work of the same PR is not reviewed again, though a new work PR is; `always` after every ready; `off`, the default, never. Only on your own issues, under the `stages.review` runner. A PR marked ready by hand on GitHub starts nothing: use the card's **Review**. The board keeps the reviews it started in its state folder as `devboard-reviews.json` ([server.md](server.md#moments)).
- Errors: unknown keys, a runner type devboard doesn't know, a `defaultRunner` or `stages` value that doesn't name a runner, an unknown stage, and an `autoReview` other than `off`, `once`, or `always`. A profile with a `claudeArgs`, which older versions read, is an error that prints its replacement, `"runners": { "claude": { "type": "claude", "args": <the same array> } }`.
- Which profile: `--profile <name>` (`rc` only), else `DEVBOARD_PROFILE`, else `default`, else the only profile. With several and none chosen, devboard lists them and exits.
- No per-repo mapping: to use another profile in one repo, pass `--profile` there.
- A profile with no `envFile` only pins runners: its sessions act as your own `gh` login and SSH key. Sessions launched from a board still need a `GH_TOKEN`, so such a profile suits `rc` only.

```bash
# the default profile, for the session and the board
_rc

# another profile for both, with a one-off claude arg
_rc --profile work --effort high

# the board alone, as another profile
DEVBOARD_PROFILE=work devboard start
```

Where there is no `devboard.json`, the session runs `claude --permission-mode auto --remote-control --plugin-dir <the bundled plugin>` plus the default runner's `args` plus your args, under `op run` (with `secrets: "op"`) and `caffeinate`, at the repo root (or where you are, outside a checkout). It starts no board, sets no `DEVBOARD_PORT`, and writes nothing to the repo ([starting.md](starting.md#rc)).

## The env file

It holds the token and routes git through it:

```bash
# the token itself; with secrets: "op", its reference instead: op://<vault>/<item>/<field>
GH_TOKEN=<token>

# Route git over HTTPS so it uses GH_TOKEN, not the personal SSH key.
GIT_CONFIG_COUNT=3
GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf
GIT_CONFIG_VALUE_0=git@github.com:
GIT_CONFIG_KEY_1=credential.helper
GIT_CONFIG_VALUE_1=
GIT_CONFIG_KEY_2=credential.helper
GIT_CONFIG_VALUE_2=!gh auth git-credential
```

- Keep the `GIT_CONFIG_*` lines: without them `git` in the session still uses your SSH key, which reaches every repo you can and can push.
- With only those lines you are the committer as well as the author. When the token is a machine account's, add the account as the committer, so its commits are attributed to it while the author stays your own git identity:

```bash
GIT_COMMITTER_NAME=<login>
# the id is printed by: gh api users/<login> --jq .id
GIT_COMMITTER_EMAIL=<id>+<login>@users.noreply.github.com
```

## Repo access

Before a session starts, `rc` asks the code host (GitHub) whether the profile's `GH_TOKEN` reaches the repo behind `origin` ([`src/github/access.ts`](../src/github/access.ts)), reading an `op://` token with `op read`. It prints nothing when it does. Otherwise:

- a pending collaborator invitation for this repo is accepted, and `rc` says so. Only this repo's invitation is ever accepted;
- with no invitation, `rc` prints the link to the repo's collaborator settings, where a repo admin invites the account in the browser. Run `rc` there again and it accepts;
- for a fine-grained token, it says to add the repo to the token instead;
- a token GitHub rejects is reported as expired or revoked.

After any of these messages `rc` waits for Enter at a terminal, since Claude Code clears the screen; Ctrl-C there cancels the launch. The session starts either way. The check is skipped outside a checkout, without a GitHub `origin`, without a `GH_TOKEN` in the env file, and when GitHub can't be reached.

## A profile's token

Which token depends on who owns the repos the profile is for:

- **Repos in an organization you belong to, or your own**: a fine-grained personal access token, made as yourself under Settings → Developer settings → Fine-grained tokens.
  - **Resource owner**: the organization, or your user. The token reaches only its owner's repos, which is what keeps profiles apart; an organization may have to allow or approve it first.
  - **Repository access**: all of the owner's repositories, or only the ones you pick.
  - **Repository permissions**, for a read-only session: `Contents`, `Issues`, `Pull requests`, and `Actions`, each **Read-only** (`Metadata` is added for you). Raise `Contents` and `Pull requests` to **Read and write** for a profile that should push branches and open PRs.
- **Repos you share with other people's accounts**: a machine account's classic token with the `repo` scope, since a fine-grained token can't reach a repo you are only a collaborator on. The account reaches only the repos it is invited to ([Repo access](#repo-access)), and it can push to them: a classic token has no read-only form. Add the account's committer identity to the env file, as above. For the ticket workflow the token also needs the `project` scope, to move issues on the board, and `workflow`, to push branches that change `.github/workflows/`.

A classic token of your own doesn't fit: its `repo` scope is read and write on every private repo you can reach, in every organization. Any of these tokens limits what the session can do on GitHub, not on disk: a session can still read any checkout on the machine.
