#!/usr/bin/env bash
# Start or stop the dev stack in the background, for sessions that can't drive the mprocs TUI
# (/devboard:serve, through devboard.json's stations.servers). Run from a checkout root (main or a worktree).
# From the devboard plugin's templates/dev-stack.sh: edit only the settings block. See docs/guides/dev-stack.md.
#
# Lives in bin/dev/ with a committed devboard.json, or next to a per-user one (plugin docs/setup-output.md).
#   dev-stack.sh up     stop whatever a previous `up` started, start the app from this checkout
#   dev-stack.sh down   stop everything `up` started (shared services such as the database stay up)
set -euo pipefail

# --- settings ---------------------------------------------------------------
# Ports are machine-wide, so the state lives outside any checkout; devboard.json's lockDir points here.
STATE="${TMPDIR:-/tmp}/__APP__-dev-stack"
# The port the app is opened on (devboard.json's appPort).
APP_PORT=__APP_PORT__
# One process per entry: name|dir|command|port. Started in order, each waited for on its port.
PROCS=(
  "backend|.|bin/dev/backend-dev.sh|__API_PORT__"
  "frontend|packages/frontend|bun run dev|__APP_PORT__"
)
# Shared services every checkout uses (e.g. the database), started before the procs and left up by down; empty for none.
SHARED_UP="bun run dev:db"
# Gitignored files the stack needs in this checkout.
REQUIRED=(packages/backend/.env)
# -----------------------------------------------------------------------------

TAILSCALE=/Applications/Tailscale.app/Contents/MacOS/Tailscale

listeners() {
  lsof -tiTCP:"$1" -sTCP:LISTEN 2>/dev/null || true
}

field() {
  echo "$1" | cut -d'|' -f"$2"
}

tailnet_url() {
  local host bin
  bin="$(command -v tailscale || true)"
  [[ -z $bin && -x $TAILSCALE ]] && bin=$TAILSCALE
  if [[ -n $bin ]]; then
    host="$($bin status --json 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))' 2>/dev/null || true)"
  fi
  if [[ -n ${host:-} ]]; then
    echo "http://$host:$APP_PORT"
  else
    echo "http://localhost:$APP_PORT (tailscale not running; no tailnet URL)"
  fi
}

wait_for_port() {
  local port=$1 name=$2 i
  for i in $(seq 1 120); do
    if [[ -n "$(listeners "$port")" ]]; then
      return 0
    fi
    sleep 1
  done
  echo "$name did not start listening on :$port within 120s; see $STATE/$name.log" >&2
  return 1
}

# Start a command in a dir as its own session with no tty or inherited pipes, so it outlives the
# caller and a Claude Code Bash call that ran this script returns. macOS has no setsid(1).
spawn() {
  local name=$1 dir=$2 cmd=$3
  (
    cd "$dir"
    python3 -c 'import os, sys; os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])' bash -c "exec $cmd" \
      < /dev/null > "$STATE/$name.log" 2>&1 &
    echo $! > "$STATE/$name.pid"
  )
}

# spawn() made each proc a process-group leader, so this reaches its children too, and nothing else.
signal_group() {
  kill "$1" -- -"$2" 2>/dev/null || kill "$1" "$2" 2>/dev/null || true
}

do_down() {
  mkdir -p "$STATE"
  local pids=() pid entry name
  for entry in "${PROCS[@]}"; do
    name="$(field "$entry" 1)"
    if [[ -f $STATE/$name.pid ]]; then
      pids+=("$(cat "$STATE/$name.pid")")
      rm -f "$STATE/$name.pid"
    fi
  done
  # Only kill our own process groups, never a port's listener blind: that could be the user's mprocs.
  if ((${#pids[@]})); then
    for pid in "${pids[@]}"; do
      signal_group -TERM "$pid"
    done
    sleep 1
    for pid in "${pids[@]}"; do
      if kill -0 "$pid" 2>/dev/null; then
        signal_group -KILL "$pid"
      fi
    done
  fi
  rm -f "$STATE/servers.lock"
  echo "dev stack down (shared services left running)"
}

do_up() {
  local f entry port
  if [[ ! -f package.json ]]; then
    echo "run this from the repo (or worktree) root" >&2
    exit 1
  fi
  for f in "${REQUIRED[@]}"; do
    if [[ ! -f $f ]]; then
      echo "$f missing; see docs/guides/getting-started.md (or copy it from the main checkout)" >&2
      exit 1
    fi
  done
  do_down
  for entry in "${PROCS[@]}"; do
    port="$(field "$entry" 4)"
    if [[ -n "$(listeners "$port")" ]]; then
      # Serving is last-one-wins, but a port this script didn't start is the user's own; leave it.
      echo "port $port is in use by something this script did not start (mprocs?); leaving it alone:" >&2
      lsof -iTCP:"$port" -sTCP:LISTEN >&2
      exit 1
    fi
  done

  if [[ -n $SHARED_UP ]]; then
    bash -c "$SHARED_UP"
  fi
  # The holder record devboard reads for the dev-servers station.
  {
    echo "pid=$$"
    echo "issue=${DEVBOARD_ISSUE:-}"
    echo "branch=$(git branch --show-current 2>/dev/null || echo '?')"
    echo "since=$(date '+%Y-%m-%d %H:%M:%S')"
    echo "root=$(pwd)"
  } > "$STATE/servers.lock"
  for entry in "${PROCS[@]}"; do
    spawn "$(field "$entry" 1)" "$(field "$entry" 2)" "$(field "$entry" 3)"
  done
  for entry in "${PROCS[@]}"; do
    wait_for_port "$(field "$entry" 4)" "$(field "$entry" 1)"
  done
  echo "dev stack up from $(pwd)"
  echo "logs: $STATE/*.log"
  echo "app: $(tailnet_url)"
}

case "${1:-}" in
  up) do_up ;;
  down) do_down ;;
  *) echo "usage: $0 up | down" >&2; exit 1 ;;
esac
