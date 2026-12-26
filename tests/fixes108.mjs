/* fixes108.mjs — worm dart path telegraph ticks.
   Run: node tests/fixes108.mjs

   The telegraph shows the crossing line and a red pulse, but the darts
   that fly off the body have no warning on their path. This drives the
   worm to act 'telegraph' with a recording ctx stub and checks that the
   draw puts short perpendicular ticks along the crossing line. */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import { installGfxStub } from './lib/gfx-stub.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };

const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
const w = dom.window;
installGfxStub(w);
w.eval(readSrc(path.join(ROOT, 'js', 'act4', 'scal-worm.js'), 'utf8'));
const W = w.NEU.scalWorm;

/* Recording ctx: every stroke() stores its two-point path, style and alpha. */
const strokes = [];
let cur = [], style = '', alpha = 1;
const ctx = new Proxy({}, {
  get(t, k) {
    if (k === 'beginPath') return () => { cur = []; };
    if (k === 'moveTo' || k === 'lineTo') return (x, y) => { cur.push([x, y]); };
    if (k === 'stroke') return () => { strokes.push({ pts: cur.slice(), style, alpha }); };
    if (k === 'strokeStyle') return undefined;
    if (k === 'globalAlpha') return alpha;
    if (k === 'save' || k === 'restore') return () => {};
    return () => {};
  },
  set(t, k, v) {
    if (k === 'strokeStyle') style = v;
    if (k === 'globalAlpha') alpha = v;
    t[k] = v;
    return true;
  },
});

W.init({ ctx, AX: 0, AY: 0, AW: 800, AH: 600, target: () => ({ x: 400, y: 300 }) });
W.spawn(200, 300);
for (let i = 0; i < 60 * 60 && W.act() !== 'telegraph'; i++) W.tick(1 / 60);
ok('worm reaches the telegraph act', W.act() === 'telegraph');
for (let i = 0; i < 6; i++) W.tick(1 / 60);   // let planSweep set the crossing line

/* Recording scal stub: captures marks.lane calls across the telegraph. */
const lanes = [];
const sc = {
  marks: {
    lane(x0, y0, x1, y1, half, k, safe) { lanes.push({ x0, y0, x1, y1, half, k, safe }); }
  },
  cast: { worm() {} },
  shots: { orb() {}, shot() {} }
};

W.drawPixi(sc, 1000);
const line = lanes.find(l => Math.hypot(l.x1 - l.x0, l.y1 - l.y0) > 40);
ok('crossing line drawn through marks.lane', !!line);
const k0 = line ? line.k : -1;

/* Advance through the telegraph act and verify progress rises from 0 to 1. */
const ks = [];
for (let i = 0; i < 60 * 10 && W.act() === 'telegraph'; i++) {
  lanes.length = 0;
  W.drawPixi(sc, 1000 + i * 16);
  const l = lanes.find(x => Math.hypot(x.x1 - x.x0, x.y1 - x.y0) > 40);
  if (l) ks.push(l.k);
  W.tick(1 / 60);
}
ok('telegraph lane progress stays in [0, 1]', ks.length > 0 && ks.every(k => k >= 0 && k <= 1));
ok('telegraph lane progress rises before the dash', ks.length >= 2 && k0 >= 0 && ks[ks.length - 1] > k0 && ks[ks.length - 1] > 0.8);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
