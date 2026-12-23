---
type: Reference
title: Releasing
description: Read when releasing devboard, or when a release run fails.
resource: ../../.github/workflows/release.yml
tags: [devboard, release]
---

# Releasing

A release is a merged PR that bumps `version` in `devboard/package.json`.

- On that merge the [release workflow](../../.github/workflows/release.yml) tests, typechecks, builds the page, publishes `@ragtag-dev/devboard` to npm with provenance, pushes the tag `v<version>`, and creates a GitHub Release with generated notes.
- The release tests on Linux only; every push to `main` also runs the tests on macOS ([test workflow](../../.github/workflows/test.yml)).
- Publishing uses npm [trusted publishing](https://docs.npmjs.com/trusted-publishers): the repository holds no npm token. The package's settings on npmjs.com name this repository and `release.yml` as its trusted publisher; renaming either means updating that entry.
- A merge that touches `devboard/package.json` without a new version does nothing, because the tag already exists.
- A failed run: re-run it from the Actions tab. It skips a version that is already published and carries on to the tag.
- The Release is best-effort and never fails the run. If it is missing: `gh release create v<version> --verify-tag --generate-notes`.
