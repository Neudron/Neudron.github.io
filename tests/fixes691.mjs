/* fixes691.mjs — v4 J3: the dungeon (terraria) camera. Fixed-step sim, no real time.
   deadzone, eased look-ahead, lead at dash speed, hard cut on teleport/respawn, one box per room, reduced = locked follow, render alpha, wipe-in. */
import { addGyms } from './fixtures/mtn-gyms.mjs';
import { boot } from './lib/page.mjs';
import { mountDungeon } from '../js/dungeon/kinds/index.ts';
let pass = 0, fail = 0;
const ok = (n, c, why) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + (why ? ' (' + why + ')' : ''))); };
const DT = 1 / 60;
function world(opts) {
  const t = boot(opts), N = t.NEU, P = N.plat; addGyms(N);
  P.open('d0');
  P.hero().x = 700; P.snap();   /* mid-map: the camera is not pinned by the world edge */
  const run = (n, inp) => { for (let i = 0; i < n; i++) P.step(DT, inp); };
  return { t, N, P, run, cam: () => P.cam(), h: () => P.hero(), v: () => P.view() };
}
/* 1. vertical deadzone: a hop on the ground does not move the view vertically */
{
  const W = world(); W.run(60, '');
  const y0 = W.cam().y; let maxd = 0, air = 0;
  W.run(1, 'jump');
  for (let i = 0; i < 40; i++) { W.run(1, i < 14 ? 'jump' : ''); maxd = Math.max(maxd, Math.abs(W.cam().y - y0)); if (!W.h().onGround) air++; }
  ok('a hop moves the camera by under 1 px (deadzone)', maxd < 1 && air > 5, 'dy=' + maxd + ' air=' + air);
}
/* 2. a fall just past the deadzone moves the view only by the excess, and standing again recentres it */
{
  const W = world(); W.run(60, ''); const y0 = W.cam().y, h = W.h(); let dev = 0;
  h.y -= 80; h.vy = 0;                      /* 80 px up, airborne: it falls back; the deadzone is 8% of the view height */
  for (let i = 0; i < 60; i++) { W.run(1, ''); dev = Math.max(dev, Math.abs(W.cam().y - y0)); }
  ok('the view moved by no more than the excess over the deadzone', dev < 80 - W.v().h * 0.08 + 6, 'dev ' + dev.toFixed(1));
  W.run(240, '');
  ok('grounded, the view recentres on the hero', Math.abs(W.cam().y - y0) < 1.5, 'y ' + W.cam().y + ' vs ' + y0);
}
/* 3. the facing look-ahead eases: turning on the spot never jumps the view (the old target flipped 48 px at once) */
{
  const W = world(); W.run(90, ''); let mx = 0, last = W.cam().x;
  W.h().face = -1;
  for (let i = 0; i < 40; i++) { W.run(1, ''); mx = Math.max(mx, Math.abs(W.cam().x - last)); last = W.cam().x; }
  ok('turning on the spot: no camera step over 2 px (old: 7.2 px on the first frame)', mx < 2, 'max step ' + mx.toFixed(2));
  W.run(60, '');
  ok('...and it settles on the new side (look-ahead -24)', Math.abs((W.h().x - W.cam().x - W.v().w / 2) - 24) < 3, String(W.h().x - W.cam().x - W.v().w / 2));
}
/* 4. lead: the speed lead cancels the follow lag, so the view sits the same distance ahead at rest, at a run and in a dash */
{
  const W = world(); W.run(60, ''); const rest = W.h().x - W.cam().x - W.v().w / 2;
  W.run(100, 'right'); const run = W.h().x - W.cam().x - W.v().w / 2;
  ok('steady run: the view centre stays the same 24 px ahead as at rest (no lag creep)', Math.abs(run - rest) < 4 && Math.abs(run + 24) < 5, 'rest ' + rest.toFixed(1) + ' run ' + run.toFixed(1));
  const W2 = world(); W2.run(40, 'right'); W2.run(1, 'dash right'); W2.run(10, 'dash right');
  const off2 = W2.h().x - W2.cam().x - W2.v().w / 2;
  ok('dash: the view is within 30 px of the run offset (lag compensated, the lead clamp is 56 px)', Math.abs(off2 + 24) < 30, 'off ' + off2.toFixed(1));
}
/* 5. hard cut on teleport (the rope up) and respawn: a snap right after moves nothing */
{
  const W = world(); mountDungeon(W.N); W.N.save.flag('dgn_lift_3', 1);
  const cut = () => { const c = W.cam(); W.P.snap(); return Math.max(Math.abs(W.cam().x - c.x), Math.abs(W.cam().y - c.y)); };
  const r = W.P.level0().entities.find(e => e.t === 'rope' && e.up === 3), h = W.h(); h.x = (r.x + 0.5) * 16; h.y = (r.y + 1) * 16; W.P.snap(); W.run(5, ''); const x0 = W.h().x, y0 = W.h().y;
  W.run(1, 'up');
  for (let i = 0; i < 120 && y0 - W.h().y <= 800; i++) W.run(1, '');   /* a 90-step pull, then the cut */
  ok('the rope takes the hero up into the spire', y0 - W.h().y > 800, x0 + ',' + y0 + ' -> ' + W.h().x + ',' + W.h().y);
  ok('...and the camera is cut onto the new place the same step (no sweep across the map)', cut() < 0.5);
  W.P.die(); let n = 0; while (W.P.state.dead && n++ < 80) W.run(1, ''); W.run(3, '');
  ok('after death the respawn is a cut: the camera is on the hero at the bed', Math.abs(W.h().x - 360) < 30 && cut() < 3, W.h().x + ' ' + W.cam().x);
}
/* 5b. rooms: the view stays in the room he is in, eases over 24 steps into the next, and is free in the hole */
{
  const W = world(), at = (x, y) => { const h = W.h(); h.x = (x + 0.5) * 16; h.y = (y + 1) * 16; h.vx = h.vy = 0; };
  W.t.w.innerWidth = 1280; W.t.w.innerHeight = 720; W.P.open('d1'); W.run(30, ''); const c0 = W.cam(); W.run(40, 'left'); const c1 = W.cam();
  ok('a room no wider than the view stands still while he runs', c0.x === c1.x && c0.y === c1.y && W.h().x < 57 * 16, JSON.stringify([c0, c1]));
  W.P.level0().entities.filter(e => e.t === 'gate').forEach(e => { e.dead = true; }); at(80, 43); W.P.snap(); let big = 0, moved = 0, last = W.cam().x;
  for (let i = 0; i < 70; i++) { W.run(1, 'right'); const d = Math.abs(W.cam().x - last); if (d > 0.01) moved++; big = Math.max(big, d); last = W.cam().x; }
  ok('into the next room: it eases over, no jump, and rests there', Math.abs(last - 84 * 16) < 2 && moved >= 20 && moved <= 55 && big < 60, 'at ' + last / 16 + ' moved ' + moved + ' biggest ' + big.toFixed(1));
  W.P.level0().entities.filter(e => e.t === 'plug').forEach(e => { e.dead = true; }); at(64, 45); W.P.snap(); W.run(45, 'down');
  ok('falling down the hole it looks ahead of him', W.cam().y + W.v().h / 2 - W.h().y > 10 && W.h().y / 16 > 55, (W.cam().y + W.v().h / 2 - W.h().y).toFixed(0) + ' px at row ' + (W.h().y / 16).toFixed(0));
}
/* 6. reduced motion: the view locks to the hero, the look-ahead does not flip */
{
  const W = world({ reduce: true }); W.run(60, 'right'); W.run(30, 'left'); let mx = 0, last = W.cam().x;
  for (let i = 0; i < 40; i++) { W.run(1, 'left'); mx = Math.max(mx, Math.abs(W.cam().x - last)); last = W.cam().x; }
  ok('reduced: facing flips do not move the view beyond the hero speed', mx <= 4.01, 'max ' + mx.toFixed(2));
  ok('reduced: render alpha is 1', W.P.alpha() === 1);
}
/* 7. render alpha is shared and bounded */
{
  const W = world(); const a = W.P.alpha();
  ok('alpha in [0,1]', a >= 0 && a <= 1);
}
/* 8. death hands over to a wipe-in */
{
  const W = world(); W.run(10, ''); W.P.die(); W.run(20, '');
  ok('mid death-wipe the hero is still dead', W.P.state.dead);
  let n = 0; while (W.P.state.dead && n++ < 80) W.run(1, '');
  ok('on waking, a wipe-in is running', !W.P.state.dead && W.h().wipe > 0 && W.h().wipe <= 0.25, String(W.h().wipe));
  W.run(20, '');
  ok('and it clears', W.h().wipe === 0);
}
/* 9. the mountain keeps its own camera (J3 is dungeon-only) */
{
  const W = world(), id = Object.keys(W.P.levels).find(k => k.indexOf('mtest_') === 0);
  W.P.open(id); W.P.snap(); const c0 = W.cam(); W.run(2, '');
  ok('a mountain prototype (' + id + ') keeps its static camera mode and stays put', !!id && W.P.level0().cameraMode === 'static' && Math.abs(W.cam().x - c0.x) < 2);
}
/* 10. frame-rate independence: the dungeon camera is fixed-step, so 60/120/144 Hz render loops end on the same view */
{
  const end = hz => { const t = boot(), P = t.NEU.plat; P.open('d0'); P.hero().x = 700; P.snap(); t.key('ArrowRight');
    for (let i = 0; i < hz; i++) P.tick(1000 / hz); P.tick(0.1); const r = { x: P.hero().x, cx: P.cam().x, cy: P.cam().y }; t.key('ArrowRight', false); P.close(); t.w.close(); return r; };
  const a = end(60);
  for (const hz of [120, 144]) { const b = end(hz); ok('dungeon camera matches at ' + hz + ' Hz', Math.abs(b.x - a.x) < 0.01 && Math.abs(b.cx - a.cx) < 0.01 && Math.abs(b.cy - a.cy) < 0.01, JSON.stringify([a, b])); }
}
/* 11. frozen steps do not make bodies saw-tooth: during hit-stop (and the death timer) foes and shots draw at one place */
{
  const W = world(); const F = W.N.dgnFoes; W.run(5, '');
  const f = F.spawn('u', 44, 10, null); f.x = W.h().x + 120; f.y = W.h().y - 60; f.born = 1; W.run(6, ''); ok('control: the skull is moving', Math.abs(f.x - f.ox) > 0.1, f.ox + ' -> ' + f.x);
  const dxs = []; W.h().hitStop = 0.3; W.P.tick(20);   /* one frozen step lands first */
  for (let i = 0; i < 12; i++) { W.P.tick(5); dxs.push(f.dx); }
  ok('hit-stop: a foe is drawn at a single place across render frames', Math.max(...dxs) - Math.min(...dxs) < 0.001, dxs.map(v => v.toFixed(2)).join(','));
  W.h().hitStop = 0; W.run(3, ''); W.P.die(); const dd = []; W.P.tick(20);
  for (let i = 0; i < 12; i++) { W.P.tick(5); dd.push(f.dx); }
  ok('death timer: same', Math.max(...dd) - Math.min(...dd) < 0.001, dd.map(v => v.toFixed(2)).join(','));
  W.P.tick(40); W.P.tick(40); W.P.tick(40);
}
console.log('\n' + (fail ? 'FAILED ' + fail + ' of ' + (pass + fail) : 'ALL PASS (' + pass + ')'));
process.exit(fail ? 1 : 0);
