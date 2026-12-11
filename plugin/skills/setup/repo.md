# Setup: GitHub repo settings

Part of step 4 of [SKILL.md](./SKILL.md): the settings in [repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#5-github-repo-settings). Propose everything in one list and change nothing on GitHub before the user says yes. Write scratch files to the session's scratchpad directory (`<scratch>`).

## 1. Read

```bash
gh repo view --json owner,name,viewerPermission,deleteBranchOnMerge
gh label list --search scout --json name
gh api repos/<owner>/<repo>/rules/branches/main
gh api repos/<owner>/<repo>/rulesets
```

`viewerPermission` `ADMIN` means this account can apply the rulesets and settings itself. Anything else (a machine account is usually `WRITE`) means those go to the admin as commands. A 404 or 403 on `rulesets` just means the account can't list them.

## 2. Propose

* **`scout` label**, when missing: `gh label create scout --color 0E8A16 --description "Scout report"`. Write access is enough.
* **`main` ruleset**, when `rules/branches/main` has no `pull_request` rule with `required_approving_review_count` ≥ 1. Copy `${CLAUDE_PLUGIN_ROOT}/templates/ruleset-main.json` to `<scratch>/ruleset-main.json`. When the repo has CI on pull requests, append `templates/ruleset-required-check.json` to its `rules`, with `context` set to the CI job's name from the workflow file. Then:
  ```bash
  gh api --method POST repos/<owner>/<repo>/rulesets --input <scratch>/ruleset-main.json
  ```
  Say the solo-developer caveat from repo-setup.md when the repo has one human.
* **Bot branches ruleset**, only when the user asked for it: `templates/ruleset-bot-branches.json`, applied the same way. It is written for the default `claude/` prefix; when `devboard branch prefix` prints another, copy it to `<scratch>` and replace `claude/` in its `name` and its `exclude` (`refs/heads/<prefix>**`) first, so the bot can push its own branches.
* **Delete head branches**, when `deleteBranchOnMerge` is false: `gh api --method PATCH repos/<owner>/<repo> -F delete_branch_on_merge=true`.

## 3. Apply

After the yes:

* create the label;
* with `ADMIN`, run the ruleset and settings commands, and check that `rules/branches/main` now has the `pull_request` rule;
* without `ADMIN`, don't try them. Put the exact commands in the report for the admin, with the ruleset JSON committed nowhere: it stays in the plugin's templates.
