#!/usr/bin/env bash
# Provision a fresh worktree from a main checkout: symlink node_modules and
# tests/node_modules, copy .githooks and gitignored local fixtures without
# clobbering tracked files. Idempotent.
# usage: scripts/provision-local.sh SRC_CHECKOUT [DST_CHECKOUT=.]
set -euo pipefail
dst=$(cd "${2:-.}" && git rev-parse --show-toplevel)
src=$(cd "${1:-$(git -C "$dst" worktree list --porcelain | sed -n '1s/^worktree //p')}" && pwd)
[ "$src" != "$dst" ] || { echo "provision-local: SRC and DST are the same" >&2; exit 2; }
ln -sfn "$(readlink -f "$src/node_modules")" "$dst/node_modules"
mkdir -p "$dst/tests"
[ -d "$src/tests/node_modules" ] && ln -sfn "$(readlink -f "$src/tests/node_modules")" "$dst/tests/node_modules"
[ -d "$src/.githooks" ] && cp -a "$src/.githooks" "$dst/"
for d in memory _scripts plans scripts/v3/out; do
  [ -d "$src/$d" ] || continue
  mkdir -p "$dst/$d"
  cp -a "$src/$d/." "$dst/$d/"
done
if [ -d "$src/.opencode/plans" ]; then
  mkdir -p "$dst/.opencode/plans"
  cp -a "$src/.opencode/plans/." "$dst/.opencode/plans/"
fi
# Copy only gitignored tests/ files (skip tests/node_modules, never overwrite tracked files).
git -C "$src" ls-files --others --ignored --exclude-standard tests/ | grep -v '^tests/node_modules/' | while IFS= read -r f; do
  [ -e "$dst/$f" ] && continue
  mkdir -p "$dst/$(dirname "$f")"
  cp -a "$src/$f" "$dst/$f"
done
for f in .well-known/README.md audio/README.txt img/act4/CREDITS.md; do
  [ -f "$src/$f" ] || continue
  mkdir -p "$dst/$(dirname "$f")"
  cp -a "$src/$f" "$dst/$f"
done
echo "provision-local: $(ls "$dst"/tests/fixes*.mjs 2>/dev/null | wc -l) fixes suites -> $dst"
