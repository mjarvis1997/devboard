# Setup: the session account

Part of step 4 of [SKILL.md](./SKILL.md). Which GitHub account a developer's sessions run as is theirs to choose, in their devboard [profile](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/profiles.md), so setup writes nothing about it into the repo ([launching.md](../../docs/conventions.md#account-and-main); the steps a person does are in [GitHub account and settings](https://github.com/mjarvis1997/devboard/blob/main/docs/guides/github.md)). This step checks the account this session runs as, through `devboard doctor`, and writes the doc.

1. **Account and access**: run `devboard doctor` and read its code host lines: `gh identity` (the account the token is), `env file: committer identity`, and `repo access` (Write on the repo). Inside `_rc` that is the profile's account; otherwise it is the user's own, and the lines describe that account instead. Carry each ✗ line's fix to the report; a repo the account can't write needs an invite as a collaborator with Write, which `_rc` accepts at its next start.
2. **Doc**, with a committed config only: copy `templates/docs/dev/claude-github.md` to `docs/dev/claude-github.md`, fill in the board title, and list the page in `docs/dev/index.md` (docs.md).

For the report, carry each human step still open, per developer: write a profile; for a machine account, create it, invite it with Write, give it Write on the board, and create its classic PAT (`repo`, `read:org`, `project`, `workflow`).
