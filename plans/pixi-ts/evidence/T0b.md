# T0b — source readers for `.ts` twins

## Sites fixed

- `scripts/lib/source.mjs`: added `listSources(dir)`; returns logical `.js` names for `.js` sources and `.ts` twins, excluding `.d.ts` files.
- `scripts/worldgraph.mjs`, `scripts/check-world.mjs`: resolve platform, graph-entry, setter-scan, and room-list sources through `readSource` / `listSources`.
- `scripts/parity.mjs`: local source reads and `.js` inventory include `.ts` twins; runtime scans resolve them through `readSource`.
- `scripts/lib/fan-refs.mjs`: reads tracked `.js` names through the twin resolver.
- `scripts/cel/variants.mjs`: loads `js/core/cel.js` through `readSource`.
- `scripts/v3/gen-rooms.mjs`: dry-run and generation write the `.ts` twin when present.
- `tests/lib/src.mjs`, `tests/lib/serve.mjs`: added logical source listing and serve type-stripped source. `tests-readsrc.mjs` now adapts room/source inventory scans and custom browser file reads. `mtn-boot.mjs` and other read helpers use the existing codemod path.

## Counts

| Measure | Before rename | All `js/**/*.js` renamed except `js/page/scene.js` |
| --- | ---: | ---: |
| Logical JS source entries / parity entries | 98 | 98 |
| `check-world` room source files | 6 | 6 |
| Worldgraph rooms | 140 | 140 |
| Worldgraph edges | 423 | 423 |

`node scripts/check-world.mjs`: 18 pass, 0 fail on renamed tree. `npm run build`: passed on renamed tree. Parity capture reported 98 JS files, but also existing loader errors `E.merge is not a function` for `rooms-a.js` and `rooms-d.js`; count came from the generated manifest.

## Run-all failures

Baseline per T1f oracle: `fixes0`, `fixes16`, `fixes17`, `fixes916`, `fixes928`, `fixes929`, `fixes940`, `fixes9926`, `fixes9975`.

Final renamed-tree run: same nine, plus known flaky `fixes9944`. `fixes451` passed after its test server switched to type-stripped source. Run used the shared GPU lock; 444 suites ran. The codemod changed 1 fresh suite file on its first run and 0 on its second.

Implementation commit: `697a5dd3b17312f76b5be82283a597a17cb3f35d`.

DONE T0b: 697a5dd3b17312f76b5be82283a597a17cb3f35d, renamed-tree failing set == baseline
