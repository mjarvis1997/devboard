---
type: Reference
title: Commit messages
description: The default commit subject convention for the work and no-plan skills, and how a repo's Commit areas and Commit format change it.
resource: ../skills/work/ticket.md
tags: [workflow, git]
---

# Commit messages

By default every commit the `work` ticket flow writes has the subject `#<issue>: (<area>) <blurb>`, so `git log` shows which part of the repo it touched.

- The areas, and how to derive them from the staged paths, are the repo's **Commit areas**. Without that key: `#<issue>: <blurb>`.
- `/devboard:no-plan` uses `(<area>) <blurb>`, with no issue.
- A repo whose **Commit format** (`workflow.commitFormat`) states another rule uses it instead. Its default, which `devboard init` writes, is this convention.

Examples:

- `#144: (backend) Record ui_click events`
- `#149: (backend) address review: use the query builder`
