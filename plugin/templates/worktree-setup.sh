#!/usr/bin/env bash
# Prepare a fresh worktree for a Claude session: the CLAUDE.md "Worktree setup" step. Run from the worktree root.
# A script, because worktree-isolated sessions refuse `$(git …)` in a command line.
# From the devboard plugin's templates/worktree-setup.sh: edit only the settings block.
# Lives in bin/dev/ with a committed devboard.json, or next to a per-user one (plugin docs/repo-setup.md).
set -euo pipefail

# --- settings ---------------------------------------------------------------
# Gitignored files to copy from the main checkout (copied, not rendered, so an unattended run needs no vault access).
COPY_FROM_MAIN=(packages/backend/.env)
# Run after installing, e.g. generating a client; empty for none.
AFTER_INSTALL="bun run --cwd packages/backend prisma:generate"
# -----------------------------------------------------------------------------

main="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
for f in "${COPY_FROM_MAIN[@]}"; do
  if [[ ! -f "$main/$f" ]]; then
    echo "$main/$f missing; create it in the main checkout first (docs/guides/getting-started.md)" >&2
    exit 1
  fi
done

bun install --frozen-lockfile
for f in "${COPY_FROM_MAIN[@]}"; do
  mkdir -p "$(dirname "$f")"
  cp "$main/$f" "$f"
done
if [[ -n $AFTER_INSTALL ]]; then
  bash -c "$AFTER_INSTALL"
fi
echo "worktree ready: $(pwd)"
