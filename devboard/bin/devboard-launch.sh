#!/usr/bin/env bash
# Start a devboard plugin skill (p, work, serve, refine, review) in a detached tmux session running the
# runner's harness, as the board's profile, or stop one. Run by the devboard server, which passes
# DEVBOARD_ROOT, DEVBOARD_PREFIX, DEVBOARD_ENV_FILE (the profile's), and for a launch DEVBOARD_CMD (the
# harness argv as a JSON array), DEVBOARD_PROMPT, DEVBOARD_READY (the regex of the line that means the
# harness is ready for the prompt; empty when the prompt is in the command), and DEVBOARD_RUNNER, with the
# profile's env already loaded. A free session (`session <n>`) has no issue and an empty DEVBOARD_PROMPT.
# See docs/sessions.md#launching-sessions.
#
#   devboard-launch.sh plan 42          tmux session <prefix>-plan-42, then types DEVBOARD_PROMPT
#   devboard-launch.sh session 3        tmux session <prefix>-session-3, with no prompt
#   devboard-launch.sh stop plan 42     kill <prefix>-plan-42
set -euo pipefail

repo_root="${DEVBOARD_ROOT:?run by the devboard server}"
prefix="${DEVBOARD_PREFIX:?run by the devboard server}"
env_file="${DEVBOARD_ENV_FILE:-}"
# Seconds to wait for the harness's input prompt before sending the command.
PROMPT_WAIT=30

usage() {
  echo "usage: $0 plan|work|serve|refine|review <issue> | session <n> | stop <verb> <issue> | stop session <n>" >&2
  exit 2
}

check_verb_issue() {
  # A free session's number.
  local n=$2
  if [[ $1 == session ]]; then
    [[ $n =~ ^[1-9][0-9]*$ ]] || usage
    return
  fi
  [[ $1 =~ ^(plan|work|serve|refine|review)$ ]] || usage
  # An issue id, the same shape as ISSUE_ID_SOURCE in src/issueId.ts.
  [[ $2 =~ ^([1-9][0-9]*|[A-Za-z][A-Za-z0-9_]*-[0-9]+)$ ]] || usage
}

launch() {
  local name=$1 issue=$2 verb=$3
  local command=${DEVBOARD_PROMPT:-} ready=${DEVBOARD_READY:-}
  if [[ -z $command && $verb != session ]]; then
    echo "DEVBOARD_PROMPT is empty: run by the devboard server" >&2
    exit 1
  fi

  if tmux has-session -t "=$name" 2>/dev/null; then
    echo "$name is already running" >&2
    exit 1
  fi
  # An unattended launch cannot answer op's Touch ID prompt, so never call op here.
  if [[ -z ${GH_TOKEN:-} ]]; then
    echo "GH_TOKEN is unset: start the server with devboard start, which loads your profile's env file" >&2
    exit 1
  fi

  # Pass the profile's env through tmux (the tmux server's own env is not the caller's): GH_TOKEN,
  # every variable the env file sets, plus the devboard tags the hooks report.
  local env_args=(-e "DEVBOARD_ISSUE=$issue" -e "DEVBOARD_VERB=$verb" -e "DEVBOARD_RUNNER=${DEVBOARD_RUNNER:-}")
  local vars=(GH_TOKEN DEVBOARD_PORT DEVBOARD_REPO DEVBOARD_HOME) var
  if [[ -n $env_file ]]; then
    vars+=($(sed -n 's/^\([A-Z_][A-Z0-9_]*\)=.*/\1/p' "$env_file"))
  fi
  for var in "${vars[@]}"; do
    if [[ -n ${!var+x} ]]; then
      env_args+=(-e "$var=${!var}")
    fi
  done

  # One argument per line; bash 3.2 (macOS) has no mapfile.
  local cmd=() arg
  while IFS= read -r arg; do
    cmd+=("$arg")
  done < <(bun -e 'for (const a of JSON.parse(process.env.DEVBOARD_CMD || "[]")) console.log(a)')
  if ((${#cmd[@]} == 0)); then
    echo "DEVBOARD_CMD is empty: run by the devboard server" >&2
    exit 1
  fi
  tmux new-session -d -s "$name" -x 200 -y 50 -c "$repo_root" "${env_args[@]}" -- "${cmd[@]}"

  # A free session has no prompt; the prompt is part of the command.
  if [[ -z $command || -z $ready ]]; then
    echo "$name"
    return
  fi

  local i
  for ((i = 0; i < PROMPT_WAIT * 2; i++)); do
    if tmux capture-pane -p -t "=$name:" 2>/dev/null | grep -qE "$ready"; then
      break
    fi
    if ! tmux has-session -t "=$name" 2>/dev/null; then
      echo "$name exited before its prompt appeared" >&2
      exit 1
    fi
    sleep 0.5
  done
  if ((i >= PROMPT_WAIT * 2)); then
    echo "no harness prompt in $name after ${PROMPT_WAIT}s; left running, send '$command' by hand (tmux attach -t $name)" >&2
    exit 1
  fi

  # Literal text, then Enter as its own key so the slash-command menu does not swallow it.
  tmux send-keys -t "=$name:" -l "$command"
  sleep 0.3
  tmux send-keys -t "=$name:" Enter
  echo "$name"
}

case "${1:-}" in
  plan|work|serve|refine|review)
    [[ $# -eq 2 ]] || usage
    check_verb_issue "$1" "$2"
    launch "$prefix-$1-$2" "$2" "$1"
    ;;
  session)
    [[ $# -eq 2 ]] || usage
    check_verb_issue "$1" "$2"
    launch "$prefix-session-$2" "$2" session
    ;;
  stop)
    [[ $# -eq 3 ]] || usage
    check_verb_issue "$2" "$3"
    tmux kill-session -t "=$prefix-$2-$3"
    echo "stopped $prefix-$2-$3"
    ;;
  *) usage ;;
esac
