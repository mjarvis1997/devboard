---
type: Reference
title: OKF docs bundles
description: The devboard profile of the Open Knowledge Format v0.2 - how a devboard repo lays out and checks its docs/ folder.
resource: ../templates/okf/okf.ts
tags: [docs, okf]
sources:
  - id: okf-spec
    resource: https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md
    title: Open Knowledge Format v0.2
---

# OKF docs bundles

A devboard repo keeps its docs as an [Open Knowledge Format](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md) v0.2 bundle in `docs/`[^okf-spec]. That gives the skills one known place to ground issues, plans, and scout findings (the **Docs** key defaults to `docs/index.md`; [repo-setup.md](./repo-setup.md#3-add-a-ticket-workflow-section-to-claudemd)), and every page says what it is and which code it documents. The spec is deliberately lenient. The devboard profile is a little stricter, so a test can catch drift in CI.

# Layout

* `docs/index.md`: the docs map. Its frontmatter holds only `okf_version: "0.2"`. The body is `# Section` headings with `* [Title](path) - description` bullets, pointing at each folder's `index.md` (or a top-level page).
* `docs/log.md`: the update log, with no frontmatter. Entries are `## YYYY-MM-DD` headings, newest first, each with `* **<Kind>**: …` bullets that link the pages touched.
* `<folder>/index.md`: one per folder, with no frontmatter, listing every page and subfolder in it the same way.
* Every other `.md` is a concept page with YAML frontmatter:
  * `type` (required): what the page is, e.g. `Guide`, `Reference`, `Feature`, `Database Table`, `API Endpoint`, `Metric`, `Playbook`. Types are free text, but reuse the bundle's existing ones;
  * `title` and `description` (required in this profile): the description is one sentence and is repeated in the folder index;
  * `resource`: the code path the page documents, relative to the page or `/`-rooted at `docs/`, or a URL;
  * `tags`: short strings;
  * `sources`: `{ id, resource, title? }` entries for anything cited. Cite them in the body with footnotes whose label is the `id` (`text[^id]` plus `[^id]: …`);
  * `generated: { by, at }`, when a tool wrote the page.
* Links starting with `/` are relative to `docs/`. Relative links are relative to the page. Links out of the bundle (`../README.md`, source files) are fine.

Suggested folders for a web app: `guides/` (getting started, dev stack, testing), `concepts/` (features and domain rules), `data/` (the database and external APIs), `dev/` (the machine account, ticket workflow, commit areas), `prod/` (deploy and operations).

# The check

[`templates/okf/okf.ts`](../templates/okf/okf.ts) checks a bundle. It enforces the spec's conformance rules: frontmatter with a non-empty `type` on every concept page, reserved `index.md` and `log.md`, and dated log headings. It also enforces this profile:

* `title` and `description` on every concept page;
* `resource` and `sources` paths exist, and footnote labels match a `sources` id;
* every link in prose resolves (code spans and fences are skipped);
* the log is newest first;
* every page and folder is listed in its parent's `index.md`, and a page's entry repeats its frontmatter `description` word for word. The description is the one source of truth, and the check keeps the indexes from drifting away from it.

A README can keep the whole map at a glance as an annotated tree. Put the `okf-tree` start and end markers (`TREE_START` and `TREE_END` in `okf.ts`) under its docs heading and run `bun test/okf.ts tree`. The tree is rendered from the folder indexes, in their order, with each page's description, so it is generated, never hand-edited. The test fails while it is stale.

`/devboard:setup` copies it with [`templates/okf/docs.test.ts`](../templates/okf/docs.test.ts) into the repo's `test/`, so the repo's normal `bun test` and CI run it. `devboard doctor` checks that the bundle exists.

# Keeping it current

When a change touches what a page describes, update the page in the same change. Keep its frontmatter valid, list a new page in its folder's `index.md` (with its description), and add a bullet under today's date at the top of `log.md`. When the README has a generated tree, run `bun test/okf.ts tree` after changing a description or an index. The `work` and `no-plan` skills do this. Scout's docs category also flags pages whose `resource` is gone or whose description no longer holds.

# Migrating existing docs

`/devboard:setup` proposes the migration for a repo whose `docs/` is not a bundle ([setup docs.md](../skills/setup/docs.md)):

1. Build `index.md` from the README's docs map.
2. Add a folder `index.md` wherever a folder has pages.
3. Add frontmatter to each page.
4. Start `log.md` with an **Initialization** entry.
5. Point the README and `CLAUDE.md` at `docs/index.md`.
6. Add the check.

[^okf-spec]: Open Knowledge Format v0.2 specification.
