#!/bin/sh
# Approves Read of the plugin's own files; silent for anything else. See ../docs/repo-setup.md.

payload=$(tr -d '\n\r')
root=${CLAUDE_PLUGIN_ROOT%/}

case "$root" in
  /*) ;;
  *) exit 0 ;;
esac

field() {
  printf '%s' "$payload" | sed -n 's/.*"'"$1"'"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p'
}

[ "$(field tool_name)" = "Read" ] || exit 0

path=$(field file_path)
case "$path" in
  *\\* | */../* | */..) exit 0 ;;
  "$root"/?*) ;;
  *) exit 0 ;;
esac

case "$(field hook_event_name)" in
  PermissionRequest)
    printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}'
    ;;
  PreToolUse)
    printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"allow","permissionDecisionReason":"devboard plugin file"}}'
    ;;
esac
exit 0
