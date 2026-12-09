// `devboard shell`: the workflow's shell helpers for every repo, for `eval "$(devboard shell)"` in ~/.zshrc
// (bash works too). Replaces the per-repo shell.zsh aliases. See docs/devboard.md#shell.
export const SHELL_INIT = String.raw`# devboard shell helpers (devboard shell); see the devboard docs.

# Claude Code as your ~/.config/devboard profile, steerable from the Claude app; starts this repo's devboard
# first unless --no-devb. In a repo without a devboard.json, the session alone.
_rc() { devboard rc "$@"; }

# This repo's devboard, run from its root so it reads its devboard.json.
_devboard() { (cd "$(git rev-parse --show-toplevel)" && devboard start); }

# Hard-reset the current branch to its upstream, e.g. after a PR branch was force-pushed or main moved on.
# Untracked files survive reset --hard, so only tracked changes block it.
_reset() {
  local branch remote upstream
  branch=$(git symbolic-ref --short -q HEAD) || {
    echo "error: not on a branch (detached HEAD?)" >&2
    return 1
  }
  if ! git diff --quiet || ! git diff --cached --quiet; then
    echo "error: worktree has uncommitted changes on '$branch'; commit or stash first" >&2
    git status --short >&2
    return 1
  fi
  upstream=$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null) || {
    echo "error: '$branch' has no upstream configured" >&2
    return 1
  }
  remote=${"$"}{upstream%%/*}
  echo "fetching $remote..."
  git fetch "$remote" "$branch" || return 1
  echo "resetting '$branch' to '$upstream'..."
  git reset --hard "$upstream"
}

# Check out a remote branch (e.g. a claude/<issue>-<slug> PR branch) to review it locally, fast-forwarding if already checked out.
# Switching can carry changes across branches, so untracked files block it too.
_check() {
  local branch="$1"
  if [[ -z "$branch" ]]; then
    echo "usage: _check <branch>" >&2
    return 1
  fi
  if [[ -n "$(git status --porcelain)" ]]; then
    echo "error: worktree has uncommitted changes" >&2
    git status --short >&2
    return 1
  fi
  git fetch origin "$branch" || return 1
  git switch -c "$branch" --track "origin/$branch" 2>/dev/null || git switch "$branch" || return 1
  git merge --ff-only "origin/$branch" || {
    echo "hint: '$branch' has diverged from origin; run _reset to discard local commits" >&2
    return 1
  }
}
`
