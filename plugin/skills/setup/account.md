# Setup: the session account

Part of step 4 of [SKILL.md](./SKILL.md). Each developer chooses the account their sessions run as in their devboard profile, so setup writes nothing about it into the repo ([Account and main](../../docs/conventions.md#account-and-main); the steps a person does are in [GitHub account and settings](https://github.com/mjarvis1997/devboard/blob/main/docs/guides/github.md)). This step checks the session's account through `devboard doctor` and writes the doc.

1. **Account and access**: run `devboard doctor` and read its code host lines: `gh identity` (the account the token is), `env file: committer identity`, and `repo access` (Write on the repo). Inside `_rc` that is the profile's account; otherwise the user's own. Carry each ✗ line's fix to the report; a repo the account can't write needs an invite as a collaborator with Write, which `_rc` accepts at its next start.
2. **Doc**, with a committed config only: copy `templates/docs/dev/claude-github.md` to `docs/dev/claude-github.md`, fill in the board title, and list the page in `docs/dev/index.md` (docs.md).

For the report, carry each human step still open, per developer: write a profile; for a machine account, create it, invite it with Write, give it Write on the board, and create its classic PAT (`repo`, `read:org`, `project`, `workflow`).
