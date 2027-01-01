#!/bin/sh
# every attack headless, 8 at a time: sh scripts/exo/all.sh [seeds] [hard] [lv]
cd "$(dirname "$0")/../.." || exit 1
ids=$(grep -rhoE "id: '(thanatos|ares|twins|duo|trio|draedon)\.[a-z]+'" js/exo/atk | cut -d"'" -f2)
echo "$ids" | xargs -P 8 -I{} env PAR=1 node scripts/exo/headless.mjs {} "${1:-10}" "${2:-0.33}" "${3:-0}" 2>&1 | sort
