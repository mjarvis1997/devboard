#!/usr/bin/env bash
# Installs devboard globally from a git ref (default origin/main) instead of npm.
# See devboard/docs/install.md#installing-from-the-repo.
set -euo pipefail

repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
ref=${1:-origin/main}

git -C "$repo" fetch --quiet origin
sha=$(git -C "$repo" rev-parse --short "$ref")

work=$(mktemp -d)
trap 'git -C "$repo" worktree remove --force "$work/src" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
git -C "$repo" worktree add --quiet --detach "$work/src" "$sha"

cd "$work/src"
bun install --frozen-lockfile
cd devboard
bun run build
bun pm pack --destination "$work" --quiet >/dev/null

# Kept outside the temp dir: Bun's global manifest points at the tarball.
store=${DEVBOARD_HOME:-$HOME/.devboard}/local-builds
mkdir -p "$store"
rm -f "$store"/devboard-*.tgz
tarball="$store/devboard-$sha.tgz"
mv "$work"/*.tgz "$tarball"

bun add -g "@ragtag-dev/devboard@$tarball"
version=$(devboard --version)
# Green with a bold version at a terminal, plain when piped or with NO_COLOR (docs/cli.md#output).
if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  printf '\033[32minstalled devboard \033[1m%s\033[22m from %s (%s)\033[39m\n' "$version" "$ref" "$sha"
else
  echo "installed devboard $version from $ref ($sha)"
fi
