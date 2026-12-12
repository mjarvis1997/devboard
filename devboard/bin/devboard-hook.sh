#!/usr/bin/env bash
# Claude Code hook: forward the hook payload (stdin) to a local devboard, tagged with the
# session's DEVBOARD_ISSUE/DEVBOARD_VERB/DEVBOARD_RUNNER. A no-op when nothing is listening. See docs/devboard.md.
#
#   devboard-hook SessionStart < payload.json
# Never print to stdout and always exit 0: a PermissionRequest/PreToolUse hook's stdout and
# exit code are read as a decision.

port="${DEVBOARD_PORT:-}"
if [[ -z $port ]]; then
  # A session started outside devboard (e.g. _rc): this repo's board port, read without starting Bun on every tool call.
  root="$(git rev-parse --show-toplevel 2>/dev/null)"
  if [[ -n $root && -f $root/devboard.json ]]; then
    port="$(sed -n 's/.*"port"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$root/devboard.json" | head -n 1)"
  fi
fi

curl --silent --max-time 1 \
  -X POST \
  -H 'Content-Type: application/json' \
  -H "X-Devboard-Issue: ${DEVBOARD_ISSUE:-}" \
  -H "X-Devboard-Verb: ${DEVBOARD_VERB:-}" \
  -H "X-Devboard-Runner: ${DEVBOARD_RUNNER:-}" \
  --data-binary @- \
  "http://127.0.0.1:${port:-4300}/hooks/${1:-unknown}" \
  >/dev/null 2>&1 || true
exit 0
