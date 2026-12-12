# Setup: the session account

Part of step 4 of [SKILL.md](./SKILL.md). Which GitHub account a developer's sessions run as is theirs to choose, in their devboard [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#profiles), so setup writes nothing about it into the repo ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#4-give-your-sessions-an-account)). This step checks the account this session runs as and writes the doc.

1. **Account**: `gh api user -q .login`. Inside `_rc` that is the profile's account; otherwise it is the user's own login, and the checks below describe that account instead.
2. **Access**, as that account:
   * `gh api repos/<owner>/<repo> --jq .permissions.push` must be `true`. Otherwise it needs an invite as a collaborator with Write, which `_rc` accepts at its next start.
3. **Doc**, with a committed config only: copy `templates/docs/dev/claude-github.md` to `docs/dev/claude-github.md`, fill in the board title, and list the page in `docs/dev/index.md` (docs.md).

For the report, carry each human step still open, per developer: write a profile; for a machine account, create it, invite it with Write, give it Write on the board, and create its classic PAT (`repo`, `read:org`, `project`, `workflow`).
