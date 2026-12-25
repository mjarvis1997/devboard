#!/bin/sh
# Approves Read of the plugin's own files; silent for anything else. See ../docs/install.md#hooks.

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
  *\\*) exit 0 ;;
  /*) ;;
  *) exit 0 ;;
esac

# Resolved through the filesystem, so a skill's relative link (skills/p/../../docs/x.md) is approved too; never a symlinked file.
[ -f "$path" ] && [ ! -L "$path" ] || exit 0
dir=${path%/*}
real_dir=$(cd -P "${dir:-/}" 2>/dev/null && pwd -P) || exit 0
real_root=$(cd -P "$root" 2>/dev/null && pwd -P) || exit 0
case "$real_dir" in
  "$real_root" | "$real_root"/*) ;;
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
