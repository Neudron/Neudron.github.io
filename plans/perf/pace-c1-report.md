# PACE C1 measurement (P0-20)

Same-machine A/B. Uncapped = fake-rAF at panel cadence. Capped = 240 panel, fake-rAF at 120 Hz (2 draws per 60 Hz sim step); perf.ts PACE default NOT changed by this harness.

- exe: /home/neu/.cache/puppeteer/chrome/linux-131.0.6778.204/chrome-linux64/chrome
- UA: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36
- GL: ANGLE (NVIDIA, Vulkan 1.4.357 (NVIDIA NVIDIA GeForce RTX 4070 Laptop GPU (0x00002860)), NVIDIA)
- load start/end: 20.3 / 42.39
- runs/config: 1, measure ms: 3000

Frame p95/p99 under fake-rAF are synthetic (= cadence interval); CPU ms/s (CDP profiler total/wall) and NEU.perf work are the real cost. Long tasks real. SwiftShader = relative only.

## a1

| config | draws/s | CPU ms/s | p95 ms | p99 ms | workMean ms | workP99 ms | long tasks (n/ms) | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| 60 uncapped | 62.56 | 201.46 | 16.67 | 16.67 | 0.19 | 2 | 0/0 | engine.enter a1_clearing/default; drive(1,0) cine walk, flip at half-window |
| 120 uncapped | 121.46 | 228.34 | 8.33 | 8.33 | 0.15 | 1.2 | 0/0 | engine.enter a1_clearing/default; drive(1,0) cine walk, flip at half-window |
| 144 uncapped | 122.37 | 332.86 | 6.94 | 6.94 | 0.08 | 1.4 | 1/55 | engine.enter a1_clearing/default; drive(1,0) cine walk, flip at half-window |
| 240 uncapped | 188.59 | 196.13 | 4.17 | 4.17 | 0.09 | 1.6 | 1/74 | engine.enter a1_clearing/default; drive(1,0) cine walk, flip at half-window |
| 240 cap2x(120) | 110.43 | 167.86 | 8.33 | 8.33 | 0.1 | 1.4 | 2/109 | engine.enter a1_clearing/default; drive(1,0) cine walk, flip at half-window |

240 A/B CPU ms/s ratio uncapped/capped: **1.17x** (gate >2x).

## scal3

| config | draws/s | CPU ms/s | p95 ms | p99 ms | workMean ms | workP99 ms | long tasks (n/ms) | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| 60 uncapped | 62.69 | 152.97 | 16.67 | 16.67 | 0 | 0 | 0/0 | finalbreath startFrac=0.4 (P3: >25% gate, <=45%) simulate(2.2)+force(SummonSeekers)+simulate(0.5) state={"forced":true,"attack":"SummonSeekers","phase":2,"hp":470,"bullets":0} end= |
| 120 uncapped | 124.58 | 123.33 | 8.33 | 8.33 | 0 | 0 | 0/0 | finalbreath startFrac=0.4 (P3: >25% gate, <=45%) simulate(2.2)+force(SummonSeekers)+simulate(0.5) state={"forced":true,"attack":"SummonSeekers","phase":2,"hp":470,"bullets":0} end= |
| 144 uncapped | 164.13 | 228.14 | 6.94 | 6.94 | 0 | 0 | 0/0 | finalbreath startFrac=0.4 (P3: >25% gate, <=45%) simulate(2.2)+force(SummonSeekers)+simulate(0.5) state={"forced":true,"attack":"SummonSeekers","phase":2,"hp":470,"bullets":0} end= |
| 240 uncapped | 237.74 | 152.15 | 4.17 | 4.17 | 0 | 0 | 0/0 | finalbreath startFrac=0.4 (P3: >25% gate, <=45%) simulate(2.2)+force(SummonSeekers)+simulate(0.5) state={"forced":true,"attack":"SummonSeekers","phase":2,"hp":470,"bullets":0} end= |
| 240 cap2x(120) | 125.27 | 176.63 | 8.33 | 8.33 | 0 | 0 | 0/0 | finalbreath startFrac=0.4 (P3: >25% gate, <=45%) simulate(2.2)+force(SummonSeekers)+simulate(0.5) state={"forced":true,"attack":"SummonSeekers","phase":2,"hp":470,"bullets":0} end= |

240 A/B CPU ms/s ratio uncapped/capped: **0.86x** (gate >2x).

## polt

| config | draws/s | CPU ms/s | p95 ms | p99 ms | workMean ms | workP99 ms | long tasks (n/ms) | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| 60 uncapped | 62.64 | 223.61 | 16.67 | 16.67 | 0 | 0 | 0/0 | finalbreath dmgMul=80 hurtBoss until P3, then god+dmgMul=1 state={"phase":3,"hp":1,"running":true,"bullets":17} end={"phase":3,"hp":1,"running":true,"bullets":14,"state":{"vulnerab |
| 120 uncapped | 124.68 | 218.19 | 8.33 | 8.33 | 0 | 0 | 0/0 | finalbreath dmgMul=80 hurtBoss until P3, then god+dmgMul=1 state={"phase":3,"hp":1,"running":true,"bullets":17} end={"phase":3,"hp":1,"running":true,"bullets":0,"state":{"vulnerabl |
| 144 uncapped | 162.78 | 208.36 | 6.94 | 6.94 | 0 | 0 | 0/0 | finalbreath dmgMul=80 hurtBoss until P3, then god+dmgMul=1 state={"phase":3,"hp":1,"running":true,"bullets":4} end={"phase":3,"hp":1,"running":true,"bullets":16,"state":{"vulnerabl |
| 240 uncapped | 227.49 | 277.53 | 4.17 | 4.17 | 0 | 0 | 0/0 | finalbreath dmgMul=80 hurtBoss until P3, then god+dmgMul=1 state={"phase":3,"hp":1,"running":true,"bullets":4} end={"phase":3,"hp":1,"running":true,"bullets":23,"state":{"vulnerabl |
| 240 cap2x(120) | 124.14 | 284.28 | 8.33 | 8.33 | 0 | 0 | 0/0 | finalbreath dmgMul=80 hurtBoss until P3, then god+dmgMul=1 state={"phase":3,"hp":1,"running":true,"bullets":17} end={"phase":3,"hp":1,"running":true,"bullets":19,"state":{"vulnerab |

240 A/B CPU ms/s ratio uncapped/capped: **0.98x** (gate >2x).

## rhythm

| config | draws/s | CPU ms/s | p95 ms | p99 ms | workMean ms | workP99 ms | long tasks (n/ms) | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| 60 uncapped | 62.62 | 198.51 | 16.67 | 16.67 | 0 | 0 | 0/0 | finalbreath song3(ENCORE) setSongRate(4) start={"song":3,"tier":6,"pos":-3.98,"notes":329} end={"pos":36.9,"running":false} |
| 120 uncapped | 124.46 | 212.82 | 8.33 | 8.33 | 0 | 0 | 0/0 | finalbreath song3(ENCORE) setSongRate(4) start={"song":3,"tier":6,"pos":-3.96,"notes":329} end={"pos":37,"running":false} |
| 144 uncapped | 165.17 | 241.14 | 6.94 | 6.94 | 0 | 0 | 0/0 | finalbreath song3(ENCORE) setSongRate(4) start={"song":3,"tier":6,"pos":-3.98,"notes":329} end={"pos":30.1,"running":false} |
| 240 uncapped | 245.52 | 164.5 | 4.17 | 4.17 | 0 | 0 | 0/0 | finalbreath song3(ENCORE) setSongRate(4) start={"song":3,"tier":6,"pos":-3.98,"notes":329} end={"pos":30.9,"running":false} |
| 240 cap2x(120) | 125.06 | 105.05 | 8.33 | 8.33 | 0 | 0 | 0/0 | finalbreath song3(ENCORE) setSongRate(4) start={"song":3,"tier":6,"pos":-3.99,"notes":329} end={"pos":17.2,"running":false} |

240 A/B CPU ms/s ratio uncapped/capped: **1.57x** (gate >2x).

## Verdict (C1 gate)

Median 240 CPU ratio **1.17x <= 2x**: C1 gate NOT met. Keep uncapped default.

Caveats: 1 run per config; machine load was very high and rising (20.3 -> 42.39, parallel lanes), so absolute CPU ms/s is inflated and ratios near 1x are noisy. Scal "phase:2" is the third phase (0-based gates 75/45/25%), startFrac 0.4. Polt reached phase 3 at 1 HP (signature edge) with bullets still flying. Boss scenes record workMean 0 because NEU.perf.work is only fed by the room loop; their cost column is the CDP CPU ms/s. Renderer was ANGLE Vulkan on a real RTX 4070 Laptop GPU, not SwiftShader, despite the generic note above.
