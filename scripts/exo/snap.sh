#!/bin/sh
# snapshot every file (untracked too) under refs/wip/exo without touching index, hooks or stash
cd "$(git rev-parse --show-toplevel)" || exit 1
i=$(mktemp -u); GIT_INDEX_FILE=$i git add -A && t=$(GIT_INDEX_FILE=$i git write-tree); rm -f "$i"
p=$(git rev-parse -q --verify refs/wip/exo || git rev-parse HEAD)
c=$(git commit-tree "$t" -p "$p" -m "wip exo $(date -Is)") && git update-ref refs/wip/exo "$c" && echo "$c"
