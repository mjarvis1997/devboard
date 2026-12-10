#!/usr/bin/env bash
# Start a devboard plugin skill (p, work, serve, refine, scout) in a detached tmux session running
# Claude Code in auto mode, as the board's profile, or stop one. Run by the devboard server, which
# passes DEVBOARD_ROOT, DEVBOARD_PREFIX, DEVBOARD_ENV_FILE (the profile's), and DEVBOARD_CLAUDE_ARGS
# (a JSON array that starts with --plugin-dir for the bundled plugin), with the profile's env already loaded.
# See docs/devboard.md.
#
#   devboard-launch.sh plan 42          tmux session <prefix>-plan-42 running /devboard:p 42
#   devboard-launch.sh promote 51       <prefix>-promote-51 running /devboard:scout promote 51
#   devboard-launch.sh scout security   <prefix>-scout running /devboard:scout code security
#   devboard-launch.sh stop plan 42     kill <prefix>-plan-42
#   devboard-launch.sh stop scout       kill <prefix>-scout
set -euo pipefail

repo_root="${DEVBOARD_ROOT:?run by the devboard server}"
prefix="${DEVBOARD_PREFIX:?run by the devboard server}"
env_file="${DEVBOARD_ENV_FILE:-}"
# Seconds to wait for Claude's input prompt before sending the command.
PROMPT_WAIT=30
# The skills' plugin, as named in plugin/.claude-plugin/plugin.json.
PLUGIN=devboard

usage() {
  echo "usage: $0 plan|work|serve|refine|promote <issue> | scout [<focus>] | stop <verb> <issue> | stop scout" >&2
  exit 2
}

check_verb_issue() {
  [[ $1 =~ ^(plan|work|serve|refine|promote)$ ]] || usage
  [[ $2 =~ ^[0-9]+$ ]] || usage
}

launch() {
  local name=$1 issue=$2 verb=$3 command=$4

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
  local env_args=(-e "DEVBOARD_ISSUE=$issue" -e "DEVBOARD_VERB=$verb")
  local vars=(GH_TOKEN DEVBOARD_PORT DEVBOARD_HOME) var
  if [[ -n $env_file ]]; then
    vars+=($(sed -n 's/^\([A-Z_][A-Z0-9_]*\)=.*/\1/p' "$env_file"))
  fi
  for var in "${vars[@]}"; do
    if [[ -n ${!var+x} ]]; then
      env_args+=(-e "$var=${!var}")
    fi
  done

  # One argument per line; bash 3.2 (macOS) has no mapfile.
  local claude_args=() arg
  while IFS= read -r arg; do
    claude_args+=("$arg")
  done < <(bun -e 'for (const a of JSON.parse(process.env.DEVBOARD_CLAUDE_ARGS || "[]")) console.log(a)')
  tmux new-session -d -s "$name" -x 200 -y 50 -c "$repo_root" "${env_args[@]}" -- \
    claude --permission-mode auto --remote-control "$name" ${claude_args[@]+"${claude_args[@]}"}

  local i
  for ((i = 0; i < PROMPT_WAIT * 2; i++)); do
    if tmux capture-pane -p -t "=$name:" 2>/dev/null | grep -q '^❯'; then
      break
    fi
    if ! tmux has-session -t "=$name" 2>/dev/null; then
      echo "$name exited before its prompt appeared" >&2
      exit 1
    fi
    sleep 0.5
  done
  if ((i >= PROMPT_WAIT * 2)); then
    echo "no Claude prompt in $name after ${PROMPT_WAIT}s; left running, send '$command' by hand (tmux attach -t $name)" >&2
    exit 1
  fi

  # Literal text, then Enter as its own key so the slash-command menu does not swallow it.
  tmux send-keys -t "=$name:" -l "$command"
  sleep 0.3
  tmux send-keys -t "=$name:" Enter
  echo "$name"
}

case "${1:-}" in
  plan|work|serve|refine)
    [[ $# -eq 2 ]] || usage
    check_verb_issue "$1" "$2"
    # The planning skill is named p, since the built-in /plan would shadow a bare plan.
    skill=$1
    if [[ $skill == plan ]]; then
      skill=p
    fi
    launch "$prefix-$1-$2" "$2" "$1" "/$PLUGIN:$skill $2"
    ;;
  promote)
    [[ $# -eq 2 ]] || usage
    check_verb_issue "$1" "$2"
    launch "$prefix-promote-$2" "$2" promote "/$PLUGIN:scout promote $2"
    ;;
  scout)
    shift
    focus="$*"
    # One line only: a newline would submit the prompt early.
    if [[ $focus == *$'\n'* || $focus == *$'\r'* ]]; then
      echo "the scout focus must be one line" >&2
      exit 2
    fi
    launch "$prefix-scout" "" scout "/$PLUGIN:scout code${focus:+ $focus}"
    ;;
  stop)
    if [[ $# -eq 2 && $2 == scout ]]; then
      tmux kill-session -t "=$prefix-scout"
      echo "stopped $prefix-scout"
      exit 0
    fi
    [[ $# -eq 3 ]] || usage
    check_verb_issue "$2" "$3"
    tmux kill-session -t "=$prefix-$2-$3"
    echo "stopped $prefix-$2-$3"
    ;;
  *) usage ;;
esac
