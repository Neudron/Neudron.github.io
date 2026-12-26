/* The end: he floods the crypt and comes up after you. PLAN.md section 6. Room px, y goes negative up the shaft. */
import { R, type Hero, type Script } from './types.ts';
import type { Ctx, Sim } from './sim.ts';

/** chamber-local tiles, the same numbers as CLIMB in js/act4/dungeon.ts (which carves them); the harness stops if they drift */
export const ROUTE = { x: 11, w: 18, top: -32,
  ledges: [[11, -1, 6], [21, -3, 5], [13, -5, 5], [23, -7, 6], [15, -9, 5], [11, -11, 6], [24, -15, 5], [11, -16, 5], [23, -20, 6], [14, -28, 12]],
  crumbles: [[18, -21, 3], [12, -22, 3], [18, -24, 3], [26, -26, 3]], crystals: [[19.5, -17]] };

/** the way up, in order. y = where the feet go; stand = false is a point in the air (the updraft, the crystal) */
interface Way { x: number; y: number; half: number; stand: boolean; }
const led = ([x, y, n]: number[]): Way => ({ x: (x + n / 2) * 16, y: y * 16, half: n * 8, stand: true });
const air = (x: number, y: number): Way => ({ x, y, half: 0, stand: false });
const L = ROUTE.ledges.map(led), C = ROUTE.crumbles.map(led);
export const WAY: Way[] = [...L.slice(0, 6), air(328, -228), L[6], air(320, -264), L[7], air(304, -310), L[8], ...C, L[9]];
/** where each stretch starts, and the stage */
export const CHECK = [0, 5, 11];
/** the ledges where his chain bars the way up */
const GATES = [3, CHECK[1], CHECK[2]];
const STAGE = WAY.length - 1;
/** his breath: each opens in turn, the one that carries him up to P6 and the one up to P7 */
export const DRAFTS = [{ x: 328, w: 48, y0: -256, y1: -180 }, { x: 304, w: 48, y0: -336, y1: -262 }];
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

interface Cel { player: { x: number; y: number }; ents: { t: string; x: number; y: number; w: number; h: number; cs: number; coll: boolean }[]; }
/** the kernel's crumbled step comes back even with the hero inside it, and would hold him for good: it stays air until he is out. Stateless, so a bot's restore cannot lose it */
export function unstick(cel: Cel): void {
  const p = cel.player;
  for (const e of cel.ents) if (e.t === 'crumble' && e.cs !== 2) e.coll = !(p.x + 4 > e.x && p.x - 4 < e.x + e.w && p.y > e.y && p.y - 11 < e.y + e.h);
}
/** what the game does with the climb's flags, once a tick after the sim's: the plug, the crumbled steps, and the jump back to a checkpoint */
export function climbHost(s: Sim, level: { entities?: { t: string; dead?: boolean }[] }, hero: { x: number; y: number; vx: number; vy: number }, ox: number, oy: number, snap: () => void, cel: Cel): void {
  if (s.act === 'climb') unstick(cel);
  /* the plug again, on the kernel's own objects: after a bot's restore the plat no longer holds them (cel px = world px / 2) */
  const x0 = ox / 2 + ROUTE.x * 8, y0 = oy / 2;
  for (const e of cel.ents) if (e.t === 'puppet' && e.x >= x0 && e.x < x0 + ROUTE.w * 8 && e.y >= y0 && e.y < y0 + 16) e.coll = s.plug;
  for (const e of level.entities || []) if (e.t === 'poltplug') e.dead = !s.plug;
  if (s.warp) { hero.x = ox + s.warp.x; hero.y = oy + s.warp.y; hero.vx = hero.vy = 0; s.warp = null; snap(); }
}

export function* climb(c: Ctx): Script {
  const s = c.s, b = c.b, fresh = s.t < 3;   /* fresh: a death came back to a checkpoint, so no cutscene */
  const st = { w: 372, at: CHECK[s.stretch], got: -1, rise: true, follow: true, red: true, thrown: 0, busy: [false, false], gated: 0, stake: null as Spot | null, top: -520 };
  s.clear(); b.soft = 0; b.open = 0; b.a = 0; b.vx = b.vy = 0; s.red = 1; s.ledges = [false, false, true]; s.waterTo = 0;
  for (const k of s.hooks) k.st = 'cut';

  if (!fresh) {
    /* half a second of nothing, then the ceiling gives way */
    s.pose('dying'); s.emit('music', { n: -2 });
    yield 30;
    /* the ceiling strains before it goes */
    s.emit('music', { n: 2 });
    for (let i = 0; i < 4; i++) { c.shake(0.3 + i * 0.15); c.burst(R.cx + c.r.range(-130, 130), 34, 8, 'shard', Math.PI / 2); c.sfx('stick'); yield 28; }
    c.flash(0.9, 'red'); c.shake(1); c.sfx('roar'); s.plug = false;
    c.burst(R.cx, 16, 40, 'shard', Math.PI / 2); c.burst(224, 24, 16, 'shard', Math.PI / 2); c.ring(R.cx, 16, 200);
    c.go(c.fly(R.cx, 390, 40));
  } else { s.plug = false; b.x = R.cx; b.y = 420; }
  s.pose('lunge'); b.alpha = 1;
  const hook = [s.hooks[0], s.hooks[1]]; for (const k of hook) { k.st = 'free'; k.x = b.x; k.y = b.y; }

  if (fresh) {
    const w = WAY[st.at]; s.warp = { x: w.x, y: w.y }; st.w = w.y + 120; s.camY = clamp(w.y - 220, -520, 8);
    yield 2;
  } else {
    /* the flood carries him up through the hole: in along the floor first, then up */
    const to = WAY[0].x;
    let i = 0;
    st.rise = false; st.top = WAY[0].y - 210;   /* the water and the camera wait until he has his feet */
    for (; i < 240 && !(c.p.y < WAY[0].y - 34 && Math.abs(c.p.x - to) < 44); i++) {
      const p = c.p, dx = to - p.x;
      if (Math.abs(dx) > 10 && Math.abs(p.vx) < 3 && p.vx * dx < 3 * Math.abs(dx) / 10) s.push.x = Math.sign(dx) * 40;
      if (Math.abs(dx) < 44 && p.y > WAY[0].y - 40) s.lift = 300;
      step(c, st); s.aim = { x: to, y: WAY[0].y - 40, r: 0 }; yield;
    }
    /* set him down on the first ledge, not past it */
    for (let j = 0; j < 90 && !(c.p.ground && on(c.p, WAY[0])); j++) {
      const p = c.p, want = clamp((to - p.x) / 12, -3, 3);
      if (Math.abs(want - p.vx) > 0.4) s.push.x = Math.sign(want - p.vx) * 24;
      step(c, st); yield;
      if (j === 89) i = 240;
    }
    if (i >= 240) s.warp = { x: to, y: WAY[0].y };
    st.rise = true; st.top = -520;
  }

  let slamAt = 60, ringAt = 40, draftAt = 0, drafts = 0, rings = 0, n = 0;
  while (st.at !== STAGE) {
    step(c, st);
    const at = st.at;
    s.stretch = at >= CHECK[2] ? 2 : at >= CHECK[1] ? 1 : 0;
    /* three times his chain bars the way: cut the claw that holds it */
    if (GATES.includes(at) && !(st.gated & 1 << at) && !st.busy[0]) { st.gated |= 1 << at; c.go(gate(c, st, WAY[at])); slamAt = 150; ringAt = 30; }
    if (st.stake) { ringAt = Math.max(ringAt, 30); draftAt = 1; }
    /* claws take the ledge he last stood on: move on and it is behind him; at a shut chain, dawdle and they come for you too */
    if (--slamAt <= 0 && WAY[at].stand && (st.stake || at < CHECK[1] || at === CHECK[2])) { const i = n++ % 2; if (!st.busy[i]) c.go(slam(c, st, i, WAY[at])); slamAt = c.warn(45) + Math.round(c.d(70, 30)); }
    if (s.stretch === 1) {
      if (--draftAt <= 0) { s.drafts.push({ ...DRAFTS[drafts++ % 2], t: 0, life: 100 }); c.sfx('rise'); draftAt = 130; }
      if (--ringAt <= 0) { ring(c, st.w, rings++ === 0); ringAt = Math.round(c.d(200, 115)); }
    } else { draftAt = drafts = 0; ringAt = 40; }
    yield;
  }

  /* the last ledge: he comes up past you, hangs there while time crawls, and one blow from above ends it */
  st.rise = false; s.drafts.length = 0;
  const stage = WAY[STAGE].y;
  let struck = false;
  /* first his claws have the last ledge, half of it at a time */
  for (let j = 0; j < 5; j++) {
    c.go(slam(c, st, j % 2, { x: R.cx + (c.p.x < R.cx ? -48 : 48), y: stage, half: 48, stand: true }));
    for (let i = 0, n = c.warn(45) + 24; i < n; i++) { step(c, st); yield; }
  }
  /* he goes past twice before he dares to hang there: the third time is yours */
  for (let pass = 0; !struck; pass++) {
    const lx = clamp(c.p.x + (c.p.x < R.cx ? 58 : -58), 224, 416), warn = c.warn(pass ? 30 : 45), top = stage - 24, y0 = st.w + 20, up = Math.ceil((y0 - top) / 12);
    st.follow = false; b.x = lx; b.y = y0; b.soft = 0; s.pose('wind');
    c.hz({ k: 'zone', look: 'lane', x: lx, y: (y0 + top) / 2, w: 44, h: y0 - top, warn, on: 0, hold: true });
    c.hz({ k: 'orb', look: 'body', boss: true, x: lx, y: y0, r: 22, warn, on: up, vy: -(y0 - top) / up, hold: true, cull: 2000 });
    c.sfx('claw/wind');
    for (let i = 0; i < warn + up + 1; i++) { step(c, st); yield; }
    if (pass < 2) { b.x = lx; b.y = top; s.pose('lunge'); c.shake(0.3); for (let v = 0; b.y < st.w + 40;) { v += 0.6; b.y += v; step(c, st); yield; } st.follow = true; continue; }
    c.sfx('roar'); c.shake(0.5); s.emit('cue', { s: 'slow' }); s.pose('lunge'); b.x = lx; b.y = top; b.soft = 1; b.hurt = 0;
    for (let i = 0, end = Math.round(c.d(150, 90)); i < end && !struck; i++) {
      s.dim = Math.min(0.75, i / 24);   /* the world goes quiet round him */
      b.y = top + i * 0.12; s.aim = { x: b.x, y: b.y - 26, r: 14 }; step(c, st);
      yield;
      struck = b.hurt > 0.8 && !c.p.ground && c.p.y < b.y - 14;
    }
    s.dim = 0;
    if (!struck) { b.soft = 0; s.aim = null; for (let v = 0; b.y < st.w + 40;) { v += 0.4; b.y += v; step(c, st); yield; } st.follow = true; for (let i = 0; i < 50; i++) { step(c, st); yield; } }
  }

  /* the end: the blow, silence, then everything he had swallowed leaves him */
  st.follow = st.red = false; b.soft = 0; s.aim = null; s.clear(); s.pose('dying');
  c.flash(1); c.shake(1); s.emit('impact', { s: 'fall', x: b.x, y: b.y, n: 3, tone: 'gold' }); s.emit('music', { n: -2 }); s.lift = 300;
  for (let v = -3; b.y < st.w + 30;) { v = Math.min(9, v + 0.35); b.y += v; b.a += 0.04; step(c, st); yield; }
  c.burst(b.x, st.w, 30, 'shard', -Math.PI / 2); c.ring(b.x, st.w, 180);
  for (let i = 0; i < 30; i++) { step(c, st); yield; }
  for (let i = 0; i < 240; i++) {
    if (i % 10 === 0 && i < 120) { c.burst(b.x + c.r.range(-90, 90), st.w - 6, 3, 'skull', -Math.PI / 2); c.sfx('soul'); }
    s.dim = 0.75 * (1 - i / 240); b.alpha = Math.max(0, 1 - i / 120); if (i > 80) st.w += 1.4;
    step(c, st); yield;
  }
  b.alpha = 0; s.pose('gone'); for (const k of s.hooks) k.st = 'cut';
}

interface Spot { x: number; y: number; r: number; }
interface Climb { w: number; at: number; got: number; rise: boolean; follow: boolean; red: boolean; thrown: number; busy: boolean[]; gated: number; stake: Spot | null; top: number; }
/** once a tick: where he is, the water under him, the camera, the next place to go */
function step(c: Ctx, st: Climb): void {
  const s = c.s, b = c.b, p = c.p;
  if (s.warp) return;
  if (p.ground) { for (let i = 0; i < WAY.length; i++) if (WAY[i].stand && on(p, WAY[i])) { st.at = i; st.got = -1; } }
  let k = Math.min(STAGE, Math.max(st.at, st.got) + 1);
  if (!WAY[k].stand && Math.hypot(p.x - WAY[k].x, p.y - WAY[k].y) < 34) st.got = k++;
  const w = WAY[k];
  s.aim = st.stake ?? { x: w.stand ? clamp(p.x, w.x - w.half + 14, w.x + w.half - 14) : w.x, y: w.y - 16, r: 0 };

  /* the floor rises no faster than he climbs, waits for him, and never leaves the frame */
  const v = c.d(0.42, 0.85);
  if (st.rise && st.red) st.w = Math.max(Math.min(st.w, p.y + c.d(140, 80)), st.w - v);
  s.camY += (Math.max(st.top, Math.min(s.camY, p.y - 200, st.w - 336)) - s.camY) * 0.1;
  if (st.red) st.w = Math.min(st.w, s.camY + 344);
  if (st.follow) { b.x += (p.x - b.x) * 0.03; b.y += (st.w + 16 - b.y) * 0.15; }
  /* the red water: a hazard as wide as the hole it is in, a new slice each tick so what is drawn is what hurts */
  const wide = st.w > 40 ? 576 : ROUTE.w * 16, o = { k: 'zone' as const, look: 'lane' as const, x: R.cx, y: st.w + 70, w: wide, h: 140 };
  c.hz(st.red ? { ...o, warn: 0, on: 2 } : { ...o, warn: 0, on: 0, off: 2 });   /* on 2: a hazard of one tick is gone before it can hurt. After the blow: drawn, harmless, sinking */
  if (st.red && p.y > st.w - 10) {
    st.thrown = 22;
    /* what is under water cannot be landed on again: send him to the first ledge that is still dry */
    const dry = WAY.findIndex((q) => q.stand && q.y < st.w - 24); if (dry > 0 && WAY[st.at].y >= st.w - 24) { st.at = dry - 1; st.got = -1; }
  }
  if (st.thrown > 0) { st.thrown--; s.lift = 420; s.dash = true; const dx = s.aim.x - p.x; if (Math.abs(p.vx) < 2) s.push.x = Math.sign(dx) * 14; }
  for (let i = 0; i < 2; i++) if (!st.busy[i]) { const h = s.hooks[i]; h.x += (b.x + (i ? 46 : -46) - h.x) * 0.2; h.y += (b.y - 18 - h.y) * 0.2; }
}
const on = (p: Hero, w: Way): boolean => Math.abs(p.y + 10 - w.y) < 4 && Math.abs(p.x - w.x) < w.half + 8;

/** one claw goes up from him and comes down on a ledge: the ledge is outlined for the whole warning */
function* slam(c: Ctx, st: Climb, i: number, w: Way): Script {
  const k = c.s.hooks[i], warn = c.warn(45), x0 = k.x, y0 = k.y, x1 = w.x + (i ? 30 : -30);
  st.busy[i] = true;
  c.hz({ k: 'zone', look: 'lane', x: w.x, y: w.y - 14, w: w.half * 2 + 8, h: 28, warn, on: 10, off: 8, hold: true });
  c.sfx('claw/wind');
  yield* c.over(warn - 5, (u) => { k.x = x0 + (x1 - x0) * u; k.y = y0 + (w.y - 92 - y0) * u; });
  yield* c.over(5, (u) => { k.x = x1 + (w.x - x1) * u; k.y = w.y - 92 + 82 * u; });
  c.sfx('claw/sweep'); c.shake(0.3); c.burst(w.x, w.y, 10, 'shard', -Math.PI / 2);
  yield 14;
  st.busy[i] = false;
}

/** a claw drives into the wall beside the ledge and draws its chain across the shaft above: one swing on the claw lets it go */
function* gate(c: Ctx, st: Climb, w: Way): Script {
  const k = c.s.hooks[0], warn = c.warn(45), x = w.x + (w.x < R.cx ? -1 : 1) * (w.half - 8), y = w.y - 26;
  st.busy[0] = true; st.stake = { x, y, r: 14 };
  const bar = c.hz({ k: 'zone', look: 'lane', x: R.cx, y: w.y - 62, w: ROUTE.w * 16, h: 10, warn, on: 1e9, hold: true });
  k.st = 'free'; const x0 = k.x, y0 = k.y;
  c.sfx('claw/wind');
  yield* c.over(warn, (u) => { k.x = x0 + (x - x0) * u; k.y = y0 + (y - y0) * u; });
  c.stick(0, 1e9);
  while ((k.st as string) === 'stuck' && c.p.y > w.y - 80) yield;   /* already past it (dashed up before it closed): never trap him */
  bar.dead = true; st.stake = null; c.burst(R.cx, w.y - 62, 24, 'shard'); c.sfx('fall');
  yield 40;
  k.st = 'free'; k.x = c.b.x; k.y = c.b.y; st.busy[0] = false;
}

/** a breath out from him: take the gap or dash through */
function ring(c: Ctx, w: number, first: boolean): void {
  const b = c.b, gr = c.d(1.6, 2.4), a = Math.atan2(c.p.y - b.y, c.p.x - b.x) + (c.r() < 0.5 ? -1 : 1) * c.r.range(0.2, 0.4);
  c.hz({ k: 'ring', look: 'ring', x: b.x, y: w + 16, r: 46, gr, w: 10, gaps: [a, c.d(0.42, 0.22)], warn: c.warn(first ? 45 : 30), on: Math.ceil(300 / gr), off: 0, hold: true });
  c.sfx('roar');
}
