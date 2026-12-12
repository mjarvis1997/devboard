# Setup: the project board

Step 3 of [SKILL.md](./SKILL.md). Finds the repo's project board and links the repo to it. When the user chose the standard tracker mapping (SKILL.md step 2), it also makes the board's Status field have the options that mapping moves to, `Backlog`, `To Do`, `In Progress`, and `In Review`, spelled exactly ([devboard.md](https://github.com/mjarvis1997/devboard/blob/main/devboard/docs/devboard.md#project-board)); devboard itself reads no field. Without the standard mapping, the steps marked *mapping only* are left out and no field is touched. It runs as whatever account `gh` is logged in as, which needs at least Write on the board; adding collaborators stays with a human, and so does creating the board, unless `gh` is logged in as the owner ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#2-install-devboard)).

Wherever this file says to skip, end the board step without changing anything, keep the reason for the report, and carry on with SKILL.md step 4; running `/devboard:setup` again later picks the board up.

The board is shared, so:

- Make no change before the user confirms the proposal in section 3.
- Never delete an option, and never touch a field other than Status.
- Send the option list exactly as `devboard board-options` prints it. Never edit it by hand: an option sent without its `id` is a new option, and every item on the old one loses its Status.

Write scratch files to the session's scratchpad directory (`/tmp` only when there is none); `<scratch>` below.

## 1. Preconditions

```bash
command -v devboard
echo '[]' | devboard board-options
gh api user --jq .login
gh repo view --json owner,name --jq '.owner.login + " " + .name'
cat devboard.json
gh project list --owner <owner> --format json --limit 100
```

- No `devboard` on `PATH`: skip, with installing it ([repo-setup.md](${CLAUDE_PLUGIN_ROOT}/docs/repo-setup.md#2-install-devboard)) as the reason. `board-options` printing the usage instead of JSON means devboard is too old: skip, with upgrading it (`bun add -g @ragtag-dev/devboard`) as the reason.
- A `gh` error about the `project` scope: skip, with the reason that the token needs the classic `project` scope.
- A missing `devboard.json` is fine: SKILL.md step 5 creates it.
- Pick the board from the project list: the one whose title equals `devboard.json`'s `issues.project`. If there is no such title but others are visible, list them and ask which is the board. If none matches and `<login>` is `<owner>` (gh is logged in as the owner, not the bot), propose creating it: `gh project create --owner <owner> --title "<title>"`, with the title from `devboard.json` or the user. After a yes, create it, then carry on with section 2. It starts from GitHub's default Status options, which section 3 renames. Otherwise skip, with these admin steps (`<login>` filled in) as the reason:
  1. Create the board under `<owner>` (only the owner can, for a user account): `gh project create --owner <owner> --title "<title>"`, or the owner's Projects tab.
  2. Add `<login>` to the board with the **Write** role (a board Admin does this in the board's settings, under Manage access).

## 2. Read the board

Get the board's node id with `gh project view <number> --owner <owner> --format json --jq .id`, then read it:

```bash
gh api graphql -F id=<project id> -f query='
query($id: ID!) {
  node(id: $id) {
    ... on ProjectV2 {
      id title viewerCanUpdate
      repositories(first: 50) { nodes { nameWithOwner } }
      field(name: "Status") {
        ... on ProjectV2SingleSelectField { id options { id name color description } }
      }
    }
  }
}' > <scratch>/board.json
```

- `viewerCanUpdate` false: skip, with admin step 2 above as the reason.
- No Status field (`field` null), with the standard mapping: skip, with the reason that the board has no Status field; setup doesn't create fields.

*Mapping only*: snapshot every item's Status before changing anything:

```bash
gh api graphql --paginate --slurp -F id=<project id> -f query='
query($id: ID!, $endCursor: String) {
  node(id: $id) {
    ... on ProjectV2 {
      items(first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id
          content { ... on Issue { number repository { nameWithOwner } } ... on PullRequest { number } }
          fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { optionId name } }
        }
      }
    }
  }
}' | jq '[.[].data.node.items.nodes[] | { id, number: .content.number, repo: .content.repository.nameWithOwner, optionId: .fieldValueByName.optionId }]' > <scratch>/snapshot.json
```

## 3. Propose

*Mapping only*: plan the option changes. Without the mapping, treat `changes` as false and propose only the link.

```bash
jq '.data.node.field.options' <scratch>/board.json | devboard board-options > <scratch>/plan.json
```

If `changes` is false and the repo (`<owner>/<name>`) is among the linked repositories, note that the board is already set up and go to section 6.

Otherwise show, and ask for a yes:

- with the mapping, a table of `rows`: current option → new name, with rename, keep, or add;
- linking `<owner>/<name>` to the board, when it isn't linked.

Make no change until the user says yes. If they want a different mapping, skip rather than hand-editing the option list.

## 4. Apply

Skip the field update when `changes` is false. Otherwise send `plan.json`'s `options` unchanged in one mutation:

```bash
jq -n --arg field <status field id> --slurpfile plan <scratch>/plan.json '{
  query: "mutation($field: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]) { updateProjectV2Field(input: { fieldId: $field, singleSelectOptions: $options }) { projectV2Field { ... on ProjectV2SingleSelectField { options { id name } } } } }",
  variables: { field: $field, options: $plan[0].options }
}' > <scratch>/mutation.json
gh api graphql --input <scratch>/mutation.json
```

Check the response: every `id` in `plan.json`'s `options` must still be there. If one is missing, go straight to section 5's restore and report it.

Link the repo when proposed: `gh project link <number> --owner <owner> --repo <owner>/<name>`. If it fails, carry on and list it for the admin in the report.

## 5. Verify

*Mapping only*. Re-run the snapshot query into `<scratch>/after.json` and compare it with `snapshot.json` by item `id`. For each item whose `optionId` changed or went missing, restore it:

```bash
gh project item-edit --id <item id> --project-id <project id> --field-id <status field id> --single-select-option-id <snapshot optionId>
```

## 6. Back to setup

Carry into SKILL.md:

- the board's exact title, for `devboard.json`'s `issues.project`;
- one issue number on the board from this repo (an item whose `repo` is `<owner>/<name>`), for the `devboard status` check after the files are written (with the mapping), or none;
- for the report: what was renamed, added, and linked (or "already set up"), items whose Status had to be restored, by number, and anything left for the admin, such as linking the repo when this account couldn't.
