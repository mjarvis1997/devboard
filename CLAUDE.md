# CLAUDE.md

devboard — Bun workspaces. `devboard/` is the package (the board and the CLI); its reference, written for agents, is [devboard/docs/index.md](./devboard/docs/index.md); people start at [docs/index.md](./docs/index.md). `plugin/` is the plugin the package carries; its docs are [plugin/docs/index.md](./plugin/docs/index.md). Docs on working in this repo are in [docs/index.md](./docs/index.md).

## Keeping documentation current

- When a change affects something a doc describes, update that doc in the same change.
- `docs/`, `plugin/docs/`, and `devboard/docs/` are [OKF](./plugin/docs/okf.md) bundles: keep each page's frontmatter valid (`type`, `title`, `description`), list a new page in its folder's `index.md`, and add a bullet under today's date at the top of that bundle's `log.md`. `devboard/src/okf.test.ts` checks all three. After changing a description or an `index.md` in `docs/`, run `bun plugin/templates/okf/okf.ts tree docs` from the root to regenerate the README's docs tree, which the same test checks.
- Prefer short, focused docs over long ones; keep top-of-file comments in code brief and pointing at the relevant doc rather than duplicating it.
- Don't hard-wrap prose with manual newlines — write each paragraph as one line and let the markdown viewer word-wrap it.

## Writing comments

- Keep comments short — usually one line stating *why*, not a paragraph.
- Don't restate what the code/command already says, and don't duplicate the docs in a comment (or vice versa). Link to the doc instead.
- Explain rationale or non-obvious trade-offs only when they aren't clear from the code. When in doubt, leave it out.
- Put comments on their own line above the code/command they describe — never inline/trailing on the same line. This applies to code, config, and shell snippets in docs.

## Testing

Run `bun test` and `bun run typecheck` in `devboard/` for any change there or to the docs or `plugin/templates/okf/`, and `bun run build` when `devboard/web` changes. Run `bash -n` on a changed shell template. CI also runs `claude plugin validate .` and `claude plugin validate ./plugin` from the root; run them after changing `.claude-plugin/` or a plugin manifest.

## Links in replies

Write every URL you give the user (PRs, issues, localhost or tailnet servers) as a bare URL or a markdown link, never inside backticks: a URL in a code span is not clickable, and the user often reads from a phone.

Whenever a reply mentions a PR or an issue, make the whole mention a link with `PR #<number>` or `Issue #<number>` as the text, never unlinked text or a bare `#133`.

## Versioning devboard

A PR that changes what the devboard package ships bumps `version` in `devboard/package.json` as its own commit, `(devboard) Bump version to <version>`. What ships is the `files` list in that `package.json` (`src` without tests, `bin`, `web/dist` built from `devboard/web`, `plugin` copied from `plugin/` when packing, `docs`, `devboard.example.json`, `LICENSE`) plus its `dependencies`. A PR that only touches tests or docs doesn't bump it; an edit to `devboard/docs/` alone waits for the next release.

While the version is 0.x, bump the minor for new or changed behaviour and the patch for a fix that changes nothing else. Bump once per PR, from the version on `main`; if `main` has moved past it by the time the PR is rebased, bump again from there. Merging the bump is the release ([Releasing](./devboard/docs/install.md#releasing)).

## Public repo

This repo is public. Don't write details of specific machines or people (machine or tailnet hostnames, hardware models, usernames, home-directory paths, email addresses) into checked-in files, commit messages, or issue and PR bodies; describe things generically, with placeholders like `<machine>.<tailnet>.ts.net` and `~/Code/<repo>` in docs, examples and tests.

The repo's own GitHub owner and slug are allowed where they name the repo (repo URLs, plugin manifests, the marketplace owner).

## Commits and PRs

Sessions push only `claude/*` branches and open PRs; humans merge, and the release workflow pushes the release tag when a devboard version bump merges ([Releasing](./devboard/docs/install.md#releasing)). Don't add Co-Authored-By or Claude-Session trailers to commits, or a "Generated with Claude Code" footer or session link to PR bodies: sessions commit as the bot or as the user, which already attributes the work.
