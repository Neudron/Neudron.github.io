#!/usr/bin/env bash
# Make a fresh worktree ready to commit and test: links to the installed modules, and copies of the gitignored files that
# the gate compares and the suites read. Takes a second, overwrites its own copies when run again, never a tracked file.
# usage, in the worktree: scripts/provision-local.sh [SRC_CHECKOUT=the main checkout] [DST_CHECKOUT=.]
set -euo pipefail
dst=$(cd "${2:-.}" && git rev-parse --show-toplevel)
src=$(cd "${1:-$(git -C "$dst" worktree list --porcelain | sed -n '1s/^worktree //p')}" && pwd)
[ "$src" != "$dst" ] || { echo "provision-local: SRC and DST are the same" >&2; exit 2; }
git -C "$src" ls-files -z --others --ignored --exclude-standard -- tests ':!tests/node_modules' .githooks CLAUDE.md AGENTS.md .opencode/plans/full-repair-map.md \
  | tar -C "$src" --null -T - -cf - | tar -C "$dst" -xf -
for d in node_modules tests/node_modules; do [ -e "$dst/$d" ] || ln -s "$(readlink -f "$src/$d")" "$dst/$d"; done
echo "provision-local: $(ls "$dst"/tests/fixes*.mjs | wc -l) fixes suites -> $dst"
