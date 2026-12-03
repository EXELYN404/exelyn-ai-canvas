#!/usr/bin/env bash
# Checkpoints the working tree to refs/heads/<branch> on the remote without
# touching HEAD, the index, or the working tree. A sandbox that is reclaimed
# mid-task then costs nothing: `git fetch origin autosave` restores the tree.
#
# Includes tracked changes and new files that are not gitignored.
set -uo pipefail

remote="${AUTOSAVE_REMOTE:-origin}"
branch="${AUTOSAVE_BRANCH:-autosave}"

git rev-parse --git-dir >/dev/null 2>&1 || exit 0
git remote get-url "$remote" >/dev/null 2>&1 || exit 0

tmp_index="$(mktemp)"
trap 'rm -f "$tmp_index"' EXIT

GIT_INDEX_FILE="$tmp_index" git read-tree HEAD || exit 0
GIT_INDEX_FILE="$tmp_index" git add -A || exit 0
GIT_INDEX_FILE="$tmp_index" git diff --cached --quiet HEAD && exit 0

tree="$(GIT_INDEX_FILE="$tmp_index" git write-tree)" || exit 0
commit="$(
  GIT_AUTHOR_NAME="EXELYN404" GIT_AUTHOR_EMAIL="gegenasrul@gmail.com" \
  GIT_COMMITTER_NAME="EXELYN404" GIT_COMMITTER_EMAIL="gegenasrul@gmail.com" \
  git commit-tree "$tree" -p HEAD -m "wip: autosave $(date -u +%Y-%m-%dT%H:%M:%SZ)"
)" || exit 0

git push -q --force "$remote" "$commit:refs/heads/$branch"
