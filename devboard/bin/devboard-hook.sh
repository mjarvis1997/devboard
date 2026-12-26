#!/usr/bin/env bash
# Claude Code hook: forward the hook payload (stdin) to a local devboard, tagged with the
# session's DEVBOARD_ISSUE/DEVBOARD_VERB/DEVBOARD_RUNNER, at its DEVBOARD_REPO's prefix. A no-op when nothing is listening. See docs/sessions.md.
#
#   devboard-hook SessionStart < payload.json
# Never print to stdout and always exit 0: a PermissionRequest/PreToolUse hook's stdout and
# exit code are read as a decision.

port="${DEVBOARD_PORT:-}"
if [[ -z $port ]]; then
  # A session started outside devboard (e.g. _rc): the user's board port, read without starting Bun on every tool call.
  settings="${DEVBOARD_HOME:-$HOME/.devboard}/settings.json"
  if [[ -f $settings ]]; then
    port="$(sed -n 's/.*"port"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$settings" | head -n 1)"
  fi
fi

# A session the board launched names its repo; any other is routed by the payload's cwd. See docs/sessions.md.
path="hooks/${1:-unknown}"
if [[ -n ${DEVBOARD_REPO:-} ]]; then
  path="${DEVBOARD_REPO}/${path}"
fi

curl --silent --max-time 1 \
  -X POST \
  -H 'Content-Type: application/json' \
  -H "X-Devboard-Issue: ${DEVBOARD_ISSUE:-}" \
  -H "X-Devboard-Verb: ${DEVBOARD_VERB:-}" \
  -H "X-Devboard-Runner: ${DEVBOARD_RUNNER:-}" \
  --data-binary @- \
  "http://127.0.0.1:${port:-20000}/${path}" \
  >/dev/null 2>&1 || true
exit 0
