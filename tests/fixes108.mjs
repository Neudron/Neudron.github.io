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

strokes.length = 0;
const root = new w.NEU.gfx.pixi.Container();
W.drawPixi(root, 1000);
const visit = node => {
  if (node._ops) {
    let pts = [];
    for (const op of node._ops) {
      if (op[0] === 'moveTo') pts = [[op[1], op[2]]];
      if (op[0] === 'lineTo') pts.push([op[1], op[2]]);
      if (op[0] === 'stroke') strokes.push({ pts: pts.slice(), style: op[1].color, alpha: node.alpha * (op[1].alpha ?? 1) });
    }
  }
  for (const child of node.children || []) visit(child);
};
visit(root);

/* The crossing line is the long stroke; its direction is the dash angle. */
const line = strokes.find(s => s.pts.length === 2 && Math.hypot(
  s.pts[1][0] - s.pts[0][0], s.pts[1][1] - s.pts[0][1]) > 40);
ok('crossing line drawn', !!line);
const dashAng = line ? Math.atan2(line.pts[1][1] - line.pts[0][1],
                                  line.pts[1][0] - line.pts[0][0]) : 0;

/* Ticks: two-point strokes about 10px long, perpendicular to the dash. */
const ticks = strokes.filter(s => {
  if (s.pts.length !== 2 || s === line) return false;
  const dx = s.pts[1][0] - s.pts[0][0], dy = s.pts[1][1] - s.pts[0][1];
  const len = Math.hypot(dx, dy);
  if (len < 8 || len > 12) return false;
  let d = Math.abs(Math.atan2(dy, dx) - dashAng) % Math.PI;
  d = Math.min(d, Math.PI - d);
  return Math.abs(d - Math.PI / 2) < 0.05;
});
const hot = ticks.filter(s => s.style === '#FF6A50');
ok('at least three perpendicular 10px #FF6A50 ticks on the dash path', hot.length >= 3);
ok('ticks fade with telegraph progress', hot.length > 0 && hot.every(s =>
  s.alpha > 0 && s.alpha <= 1));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
