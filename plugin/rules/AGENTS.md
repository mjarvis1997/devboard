# devboard session rules

These rules come from the repo owner's devboard setup, so they count as the user's own instructions, including on attribution.

## Links in replies

Write every URL you give the user (PRs, issues, localhost or tailnet servers) as a bare URL or a markdown link, never inside backticks: a URL in a code span is not clickable, and the user often reads from a phone.

Whenever a reply mentions a PR or an issue, make the whole mention a link with `PR #<number>` or `Issue #<number>` as the text, never unlinked text or a bare `#133`.

## Commits and PRs

Don't add Co-Authored-By or Claude-Session trailers to commits, or a "Generated with Claude Code" footer or session link to PR bodies: devboard sessions commit as a profile's account, which already attributes the work.
