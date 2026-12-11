# Setup: the docs bundle

Step 5.6 of [SKILL.md](./SKILL.md), run only with a committed config: with a per-user one, setup writes no docs into the repo. The repo's `docs/` becomes, or stays, an [OKF](${CLAUDE_PLUGIN_ROOT}/docs/okf.md) bundle with a check, plus the workflow pages the other steps link. Templates are in `${CLAUDE_PLUGIN_ROOT}/templates/okf/` and `templates/docs/`.

## Already a bundle

Add only what is missing:

* the check, `test/okf.ts` and `test/docs.test.ts` from `templates/okf/`;
* the workflow pages below;
* their `index.md` entries;
* a `docs/log.md` bullet.

## No docs, or the user declined the migration

With no `docs/` at all, create a bundle: `index.md` and `log.md` from the templates, with today's date and the repo's name. Then add the workflow pages. When the user declined the migration, leave the existing docs alone, write the workflow pages into `docs/dev/` without frontmatter, and leave the check out.

## Migration

The diff can be large, so keep it mechanical and show a summary (pages moved, pages given frontmatter) with the diff in SKILL.md step 6.

1. **Layout**: keep the existing folders unless one clearly fits a suggested folder in okf.md. Moving a page means fixing every link to it, in the docs, the README, `CLAUDE.md`, skills, and code comments (`grep -rn '<old path>'`).
2. **Frontmatter** on every page that isn't `index.md` or `log.md`:
   * `type`, from what the page is (a feature page is `Feature`, a runbook `Playbook`, a how-to `Guide`, an API or schema page `Reference`), reusing the same few types throughout;
   * `title`, the page's `#` heading;
   * `description`, one sentence from its first paragraph;
   * `resource`, the main code path it documents, when there is an obvious one;
   * `tags`, the folder or area.

   Change no prose except links that must move.
3. **Index**: `docs/index.md` gets the `okf_version: "0.2"` frontmatter and a `# Section` per folder. It replaces the README's docs map. If the README had a tree of the docs, keep one: put the `okf-tree` markers from `okf.ts` where the tree was and run `bun test/okf.ts tree`. Order each folder's index like the old tree, since the generated tree follows index order. Otherwise the map becomes one line linking `docs/index.md`. Each folder gets an `index.md` that lists its pages with their descriptions, as `* [Title](file.md) - description`. A `README.md` inside `docs/` that already lists a folder becomes that folder's `index.md`.
4. **Log**: `docs/log.md` starts with `## <today>` and an **Initialization** bullet.
5. **`CLAUDE.md`**: point "Finding documentation" (or its equivalent) and **Docs** at `docs/index.md`.

## The check

Copy `templates/okf/okf.ts` to `test/okf.ts` and `templates/okf/docs.test.ts` to `test/docs.test.ts`. The test resolves `../docs` from its own folder. Make sure the repo's test command runs it. If the root `test` script filters to packages (`bun --filter … test`), append `&& bun test ./test/` to it (the `./` makes it a path, not a name filter). Add the same to CI if CI calls the packages directly. Run it, and fix what it reports until it passes.

## Workflow pages

From `templates/docs/`:

* `dev/claude-ticket-workflow.md`, with the commit areas from SKILL.md step 5.8;
* `guides/dev-stack.md`, when step 5.3 wrote `bin/dev/dev-stack.sh` (a committed config; the page points at the script, so it is skipped when the script is outside the checkout), with the app name and port;
* `dev/claude-github.md`, from [account.md](./account.md).

Fill in every `<…>` placeholder, and drop a page's `resource` when its target doesn't exist. List each page in its folder's `index.md`, and the folder in `docs/index.md`. Add a `docs/log.md` bullet naming them.
