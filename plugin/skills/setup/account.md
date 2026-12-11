# Setup: the session account

Part of step 4 of [SKILL.md](./SKILL.md). Which GitHub account a developer's sessions run as is theirs to choose, in their devboard [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#profiles), so setup writes nothing about it into the repo ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#4-give-your-sessions-an-account)). Never write a `.env.claude`, or `envFile`, `secrets`, or `bot` in the config: devboard rejects those keys. This step checks the account this session runs as and writes the doc.

1. **Old setup**: if the repo has a `.env.claude`, or its `devboard.json` (the committed one, or the per-user file `devboard init` writes) has `envFile`, `secrets`, or `bot`, propose removing the keys, the file, its `.gitignore` line, and a **Bot** line in `CLAUDE.md`'s **Ticket workflow**. `devboard config` fails on those keys, so remove them by editing the file. Tell the user to move the file to their profile first: it is already a valid profile env file. With a per-user config, remove the keys from the per-user `devboard.json` (it is outside the checkout), but only list `.env.claude`, its `.gitignore` line, and the **Bot** line for the report, without changing them.
2. **Account**: `gh api user -q .login`. Inside `_rc` that is the profile's account; otherwise it is the user's own login, and the checks below describe that account instead.
3. **Access**, as that account:
   * `gh api repos/<owner>/<repo> --jq .permissions.push` must be `true`. Otherwise it needs an invite as a collaborator with Write, which `_rc` accepts at its next start.
4. **Doc**, with a committed config only: copy `templates/docs/dev/claude-github.md` to `docs/dev/claude-github.md`, fill in the board title, and list the page in `docs/dev/index.md` (docs.md).

For the report, carry each human step still open, per developer: write a profile; for a machine account, create it, invite it with Write, give it Write on the board, and create its classic PAT (`repo`, `read:org`, `project`, `workflow`).
