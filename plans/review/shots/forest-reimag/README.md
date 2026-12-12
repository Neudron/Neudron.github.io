# Forest reimagined — one continuous wood, two rivers, log gates

Branch: t3/83299259 from 0fcd1d8a. Main checkout clean at same HEAD when
started and when finished: no overlap, no rebase notes.

## What changed

- js/act4/rooms-a.ts: tile redesign inside the existing 16 areas of
  a_woods (same rects, spawns, entity origins, items, flags: compat
  harness proves all 61 baseline spawn keys + pickups + exits survive).
  Tile 'L' = fallen log plank (walkable, painted over water).
  21 blue shroom clusters became interactive 'shroom' entities with
  explicit per-cluster flags: food (eat cap: mend, then coins), glow
  (light steady + navigation line), quest (quiet 7 for 40 coins).
  One vista sign east of the pines log.
- js/act4/look-woods.ts: 'L' log painter in the floor pass; 'shroom'
  kind (same sprite/pulse as old decor, wider glow once flagged).

Nothing else: no new rooms, no new save flags beyond woods_shroom_*,
no cube-push anywhere new (hollow stones remain the only blocks).

## Per-area function

| area | job |
|---|---|
| a1_clearing | entry threshold; save; hollow-tree knock (secret); crack + hooded figure (tv_restored); castle glimpse NE |
| a2_path | north river band; ford log (only N-S crossing); mush1 NPC south bank; channel plank south to cave |
| a3_fork | gate clearing; save by the steps; MAIN castle door; lucky coin in south grass |
| a1_hollow | two stones / two plates interior (only puzzle blocks in forest); spring stub in south wall |
| wex_hollow_trunk | rest stop (fire+save+coin); river cols 5-6, log on row 5; west exo socket |
| wex_moonwell | river cols 5-6 + inflow; seam log east to wellgate; west+south exo sockets |
| f_grove | hub + save; loop junction trunk/grove/cave/ridge |
| f_cave | root-cave loop (a2 north, grove west, stream south); spring pool feeding north river |
| f_wellgate | terrace; river inflow strip row 5 + seam log; south entry row 6 |
| f_stream | river band; LLL log = only north-south crossing; south bank is the reward side |
| f_pool | pool blob; inflow log at west seam; east-bank spawn via south shaft |
| f_homepath | river cols 6-7; log row 5; inflow row 4; coin south-west |
| f_deep | dark grove; river cols 9-10; log row 5; coin far south-east |
| f_pines | ridge descent; river cols 8-9; log row 11 + vista sign east of it |
| f_ridge | castle vista wall (painted); pond + ravine log (backdoor approach); gatehouse arch to ash court |
| f_backwall | castle east face; BACK door into hearth (b3) |

## Research -> design

Dark Souls interconnectivity (loops/shortcuts you open from the far
side; look up to see where areas connect):
https://nordic.ign.com/bloodborne/23715/how-dark-souls-and-sekiros-maps-double-as-spacial-awareness-puzzles
-> castle closes into loops (main door, ridge gatehouse, back door all
land beside saves you already know); log planks are the shortcut levers.

Zelda critical path + offshoots, terrain/item gates (riverbanks and
ridges as walls; shortcuts to places already reachable by longer route):
https://gamedeveloper.com/business/overworld-overload-an-analysis-of-link-to-the-past-s-light-world-part-2
https://gamedeveloper.com/design/learning-from-the-masters-level-design-in-i-the-legend-of-zelda-i-
-> lit path stays the critical path east; rivers are the walls, logs
the gates; mushroom glow lines point down-river like a trail of crumbs.

Hollow Knight map (crossroads heart, fungus zones guiding movement,
areas differentiated then interconnected):
https://pcgamer.com/how-to-design-a-great-metroidvania-map
-> a1 clearing is the crossroads; trunk/grove/cave are the depth layer
under the north path; mushrooms are the fungal layer made functional.

## Proof (forest-proof.mjs, 35/35)

- stranded() flood with solid entities: every spawn reaches every exit.
- compat: 61 baseline spawn keys, pickup origins, exits intact; blocks
  only in hollow (2).
- rivers: exactly 2 connected systems (north 76 cells, south spine 262),
  each >=60.
- logs: 10 clusters, each over water, each severing its banks locally,
  each reachable.
- mushrooms: 21/21 functional (7 food, 7 glow, 7 quest), all reachable.
- hollow: push-BFS solves both plates.
- keypress walkthrough (tile-step simulation over real loaded grids,
  BFS-derived direction presses): tavern->main door (76 steps),
  tavern->back door (hearth, other doors forbidden), home->main door
  (78 steps, bed_free assumed earned - pre-existing locked door
  e_home(5,7)), and b_world back out main/ridge/hearth. All PASS.

Gaps, plainly: walkthrough is a tile-step simulation mirroring engine
reach rules (reach.mjs), not pixel-input browser play; screenshots are
top-down renders from the real merged grid + entities (all 16 areas +
full map beside this file), not in-engine canvas captures; home route
needs the pre-existing bed_free flag; wellgate north pocket is entered
from the stream side only (south river strip seals it from the west).

Files: forest-proof.mjs (harness), forest-proof.txt (35/35 run),
forest-proof-baseline.txt (pre-redesign failures), forest-full.png,
area-<id>.png x16.
