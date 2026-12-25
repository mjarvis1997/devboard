#!/bin/sh
# Approves EnterWorktree into a session worktree `devboard worktree add` made; silent for anything else. See ../docs/install.md#hooks.

payload=$(tr -d '\n\r')

field() {
  printf '%s' "$payload" | sed -n 's/.*"'"$1"'"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p'
}

[ "$(field hook_event_name)" = "PermissionRequest" ] || exit 0
[ "$(field tool_name)" = "EnterWorktree" ] || exit 0

path=$(field path)
case "$path" in
  *\\* | */./* | */../* | */. | */..) exit 0 ;;
  /*) ;;
  *) exit 0 ;;
esac

# The session names devboard's helper accepts (sessionWorktree in devboard/src/traces.ts).
name=${path##*/}
printf '%s' "$name" | grep -Eq '^(work|plan|serve|review|no-plan)-[A-Za-z0-9._-]+$' || exit 0

# Resolved through the filesystem, so it must be a real folder (not a symlink) right under <main checkout>/.devboard/worktrees.
[ -d "$path" ] && [ ! -L "$path" ] || exit 0
real_parent=$(cd -P "${path%/*}" 2>/dev/null && pwd -P) || exit 0
common=$(git -C "$path" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || exit 0
real_main=$(cd -P "${common%/*}" 2>/dev/null && pwd -P) || exit 0
[ "$real_parent" = "$real_main/.devboard/worktrees" ] || exit 0

# Of the repo the session is in, not some other checkout's.
cwd_common=$(git -C "$(field cwd)" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || exit 0
[ "$(cd -P "${cwd_common%/*}" 2>/dev/null && pwd -P)" = "$real_main" ] || exit 0

# And registered with git as one of that checkout's worktrees.
git -C "$real_main" worktree list --porcelain 2>/dev/null | grep -Fxq "worktree $real_parent/$name" || exit 0

printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}'
