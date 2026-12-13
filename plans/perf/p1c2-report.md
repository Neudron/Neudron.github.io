# P1-C2 report — P1-12 pace/Hz/cap + P1-35 perf residue (measure first)

Base main 63faf09f, branch t3/p1c2. C1 verdict honoured: uncapped stays the
default (plans/perf/pace-c1-report.md, median 240 CPU ratio 1.17x <= 2x gate).

## P1-12 — landed (js/core/perf.ts, js/core/settings.ts)

- Hz detection: minimum rAF gap over a 240-sample ring, snapped to a standard
  rate (30/60/75/90/120/144/165/240/360) within 12%. Min not median, so slow
  frames cannot drag the estimate down. Exposed as NEU.perf.hz; shown in the
  meter and line().
- Hz-scaled degrade: slow/good thresholds are 1.68/1.32 panel periods
  (28/22 ms at 60 Hz, unchanged), never looser than the 60 Hz budget. Frame
  counts scale with hz (slow >= max(45, 0.75*hz), good >= max(300, 5*hz)) so
  time-to-degrade holds at every rate.
- Hz-aware verdict (perf.ts stats): budget is the detected period
  (ok = period+1, warn/fail capped at the old 20/33.3 ms). Identical verdicts
  at 60 Hz; a 240 Hz panel at an effective 60 fps now reports over, not ok.
  Dropped-frame threshold scales the same way (1.5 periods, capped 25 ms).
- User fps cap row (settings Display, settFpsCap): Auto/60/120/Display.
  Auto = uncapped (default, opt-in only). 60/120 set PACE via NEU.perf.setCap;
  Display tracks 1000/hz live. Stored as opt_fpsCap, applied in apply() (slot
  loads included). Comfort preset sets 120 (per C1/P0-45); defaults and the
  Display tab reset restore auto. NEU.settings.fpsCap reads the pick.
- Suites (local gitignored copies in this worktree): fixes-wp-p-hz 41/41
  (new rows: hz detection at 60/120/144/240, scaled degrade at 1.8 periods,
  16.7 ms verdict ok@60 vs not-ok@240, cap draws at 60/120/display/auto),
  fixes9973 18/18 (new rows 14-18: cap row, defaults, 120 pick, comfort,
  defaults-restore). Pre-P1-12 rows still pass unchanged: 60 Hz budgets are
  numerically identical, so main-checkout suite copies stay green pre-merge.

## P1-35 — measured first, nothing landed (all four already fixed at HEAD)

Profile harness medians (PERF_RUNS=3, PERF_MS=3000; loadavg before 5.4->18.2,
after 60.0->49.3 — after-run absolute numbers are load-inflated, compare js):

| scene | before p99 / js ms/f | after p99 / js ms/f |
|---|---|---|
| home | 16.8 / 0.18 | 16.8 / 0.07 |
| a1 | 16.8 / 0.39 | 33.4 / 0.49 |
| b1 | 16.8 / 0.40 | 33.4 / 0.32 |
| d1 | 16.8 / 0.40 | 33.4 / 0.48 |
| scal | 16.8 / 0.14 | 16.8 / 0.15 |
| rhythm | 16.8 / 0.19 | 16.8 / 0.24 |

Targeted timings (plans/perf/p1c2-residue.mjs, medians in-page):

| residue | before | after / experiment | verdict |
|---|---|---|---|
| assist replan, 200 bullets (danmaku.ts) | 0.6 ms/replan (load 30) | 0.3 ms/replan (load 47) | Flat scratch already landed at HEAD; ~0.05 ms/frame amortised (every 7th). No change. |
| destroyRootChildren (engine.ts:89-99) via room switches | a1 3.9 / b1 3.7 / d1 3.3 ms whole-enter (load 30) | backward-iteration detach (no slice copy): 6.5 / 1.1 / 2.0 ms (load 56) | No measurable win under noise -> experiment reverted, engine.ts untouched. Path runs on transitions only, not per frame. |
| hero cadence (scene.ts) | home js 0.18 ms/f; idle rAF 60.7/s callbacks | settled gate + STAR_IDLE_MS=8000 already at HEAD; render skipped when settled | Already fixed at HEAD. No change. |
| chunk parse / bake (engine.ts pumpBake) | cold d1 enter: 0 longtasks >50 ms in 3 s | same, 0 longtasks | Sliced 2 ms bake already landed. No change. |

Skipped honestly: dgn-polt assist() (per-frame danger scan) has no harness
scene and no exported timing hook; not touched without a measurement path.
Real-panel judder at high Hz remains owner-verified, per C1.
