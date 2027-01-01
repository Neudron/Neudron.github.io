/* The exo worm, drawn from its state only. Lane R1.
   Offsets and draw order: WotM HadesBodyBehavior.cs:438-487 (plates), HadesHeadEternity.cs:661-681 (head and jaws).
   One container per link so the plates sit in link space exactly as in the mod; sheet px = logical px (atlas.ts). */
import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import type { Rig } from './index.ts';
import { INK, type Light, type Stage } from '../gfx/stage.ts';
import type { Mech, Seg } from '../types.ts';
import type { Sim } from '../sim.ts';
import { TAU } from '../types.ts';
import { scaleOf, SEGS, VULN } from '../mech.ts';
import { derive, sheet, snap, snapA, sprite, type Sheet } from './atlas.ts';

type Paint = (px: Uint8ClampedArray, w: number, h: number) => void;
/* ---------- palette swaps ---------- */
const rgb = (s: string): number[][] => s.split(' ').map((c) => [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4), 16)]);
const CYAN = rgb('0D2E40 1C7A94 3BD0E2 D8FFFF'), HOT = rgb('3E1018 8E1F22 E0402E FF6A4A FFF1E0');
const WHITEHOT = rgb('8E1F22 E0402E F28A2E FFC27A FFF1B0 FFFBE4');
/* by heat level: what the seams glow, and the silhouette edge (empty = none yet) */
const SEAM = rgb('4A141B 8E1F22 E0402E FF8A4A'), EDGE = [[], [], ...rgb('A8322A F28A2E')];
const HAZE = rgb('10111C 191A2A 26273C 32334C 3A3B55'), RED = rgb('1E0709 5A1216 8E1F22 E0402E FF6A4A FFC0A8'), BONE = rgb('6A6670 B9B3AE EDE7DE FFFFFF');
/** every lit pixel goes to the ramp step of its brightness; the black outline stays */
function swap(px: Uint8ClampedArray, i: number, R: number[][], gain = 1): void {
  const l = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11, c = R[Math.min(R.length - 1, Math.floor(l * gain / 200 * R.length))];
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
const lum = (p: Uint8ClampedArray, i: number): number => Math.max(p[i], p[i + 1], p[i + 2]);
const all = (R: number[][], gain = 1): Paint => (p) => { for (let i = 0; i < p.length; i += 4) if (p[i + 3] && lum(p, i) > 14) swap(p, i, R, gain); };
/** the mods' rainbow lights -> our two: cold cyan while shut (top frame), hot red-orange once it opens */
const vents: Paint = (p, w, h) => {
  for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    if (!p[i + 3]) continue;
    const hi = lum(p, i), lo = Math.min(p[i], p[i + 1], p[i + 2]);
    if (hi - lo > 55 || hi > 225) swap(p, i, y < h / 5 ? CYAN : HOT, y < h / 5 ? 0.85 : 1.4);
  }
};
const hash = (x: number, y: number): number => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
/** burnt: browned and darkened in blotches, with a few live embers */
const scorch: Paint = (p, w, h) => {
  vents(p, w, h);
  for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    if (!p[i + 3] || lum(p, i) <= 14) continue;
    const ax = x >> 1, ay = y >> 1, blot = hash(ax >> 2, ay >> 2) + hash(ax, ay) * 0.35;
    const k = blot > 0.62 ? 0.34 : 0.7; p[i] = p[i] * k + (blot > 0.62 ? 14 : 8); p[i + 1] *= k * 0.86; p[i + 2] *= k * 0.78;
    if (blot > 1.08 && hash(ay, ax) > 0.7) { p[i] = 240; p[i + 1] = 110; p[i + 2] = 40; }
  }
};
/** heat that keeps the metal: the steel stays steel, its seams and then its edges light up, the lamps go hot */
const heated = (level: number): Paint => (p, w, h) => {
  const a = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) a[i] = p[i * 4 + 3];
  const clear = (x: number, y: number) => x < 0 || y < 0 || x >= w || y >= h || !a[y * w + x], seam = SEAM[level], edge = EDGE[level], was = p.slice();
  for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const hi = lum(p, i); if (!p[i + 3] || hi <= 14) continue;
    const lamp = hi - Math.min(p[i], p[i + 1], p[i + 2]) > 55 || hi > 225;
    if (lamp) swap(p, i, HOT, 1.4);
    else if (edge.length && clear(x, y + 4)) { p[i] = edge[0]; p[i + 1] = edge[1]; p[i + 2] = edge[2]; }
    else if (hi <= 36 && y > 3 && lum(was, i - w * 16) > 50) {   /* a shadow just under a lit plate: the seam */ p[i] = seam[0]; p[i + 1] = seam[1]; p[i + 2] = seam[2]; }
    else if (level > 1) { p[i] = Math.min(255, p[i] * (1 + level * 0.05)); p[i + 2] *= 1 - level * 0.05; }
  }
};
const HEATP: Paint[] = [0, 1, 2, 3].map(heated), FLAREP: Paint = all(WHITEHOT, 0.95), HOTP: Paint = all(HOT, 1.3), HAZEP: Paint = all(HAZE), REDP: Paint = all(RED, 1.5), BONEP: Paint = all(BONE, 1.8);
/** edge pixels facing one of 8 directions, white, to be tinted by the light's colour */
let rimScratch = new Uint8Array(0);
const RIM: Paint[] = Array.from({ length: 8 }, (_, d) => {
  const dx = Math.round(Math.cos(d * TAU / 8)), dy = Math.round(Math.sin(d * TAU / 8));
  return (p: Uint8ClampedArray, w: number, h: number) => {
    const wh = w * h;
    if (rimScratch.length < wh) rimScratch = new Uint8Array(wh);
    const a = rimScratch;
    for (let i = 0; i < wh; i++) a[i] = p[i * 4 + 3];
    const clear = (x: number, y: number) => x < 0 || y < 0 || x >= w || y >= h || !a[y * w + x];
    for (let i = 0, y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++, i += 4) {
        const on = a[row + x] && lum(p, i) > 14 && (clear(x + dx * 2, y + dy * 2) || clear(x + dx * 4, y + dy * 4));
        p[i] = p[i + 1] = p[i + 2] = 255; p[i + 3] = on ? 255 : 0;
      }
    }
  };
});
const RIMK = ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'], HEATK = ['h1', 'h2', 'h3', 'h4'];

/* ---------- little textures of our own, one texture px = one art px (sprites use scale 2) ---------- */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function tex(n: number, f: (x: number, y: number) => string | null): Texture {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const col = f(x, y); if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } }
  return new Texture({ source: new CanvasSource({ resource: c, scaleMode: 'nearest' }) });
}
/** stepped, dithered glow (white: tint it) */
const halo = (r: number): Texture => tex(r * 2, (x, y) => {
  const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r, b = BAYER[(y & 3) * 4 + (x & 3)] / 16;
  const a = d < 0.36 ? 0.42 : d < 0.62 ? 0.22 : d < 0.84 ? 0.1 : d < 1 && b < 0.45 ? 0.07 : 0;
  return a ? `rgba(255,255,255,${a})` : null;
});
/** a hot ball: white heart, tone, dark edge */
const orb = (r: number, mid: string, edge: string): Texture => tex(r * 2 + 2, (x, y) => {
  const d = Math.hypot(x - r - 0.5, y - r - 0.5) / r;
  return d < 0.45 ? '#ffffff' : d < 0.75 ? mid : d <= 1.05 ? edge : null;
});
/** four corner ticks: "this one can be cut" */
const bracket = (n: number): Texture => tex(n, (x, y) => {
  const ex = Math.min(x, n - 1 - x), ey = Math.min(y, n - 1 - y), arm = (a: number, b: number) => a >= 1 && a <= 2 && b >= 1 && b <= 8;
  if (arm(ex, ey) || arm(ey, ex)) return ex === 1 || ey === 1 ? '#FFF1B0' : '#FF6A4A';
  return (ex <= 3 && ey <= 9) || (ey <= 3 && ex <= 9) ? '#14060A' : null;
});
/* ---------- plates: [x, y, sign of x push, x push per P, y lift per P] for left/right of each pair ---------- */
const PLATES = [
  [[-13, 20, -1, 0], [15, 19, 1, 0], [-15, 4, -1, 0.85], [15, 4, 1, 0.85], [-31, 13, -0.5, 0], [33, 13, 0.5, 0], [-43, -17, -0.5, 0], [41, -17, 0.5, 0]],
  [[-11, 33, -1, 0], [11, 33, 1, 0], [-20, 13, -1, 0.85], [19, 13, 1, 0.85], [-36, -13, -0.5, 0], [36, -13, 0.5, 0]]
];
const PLATE_UNDER = [2, 0];   /* how many plates lie under the spine */
/* wounds by team hp: under 70% (1) and 40% (2). link -> plate indices torn off; links burnt */
const TORN: Record<number, number[]>[] = [{},   /* even links have plates 0-7, odd 0-5 */
  { 6: [6], 11: [4], 20: [7, 2] },
  { 2: [6, 7], 5: [4, 5], 6: [6, 7], 9: [4, 2], 11: [4, 5], 14: [7, 5], 17: [4], 20: [7, 2, 6], 23: [5, 1], 26: [0, 6] }];
const BURNT: number[][] = [[], [2, 5, 9, 12, 17, 20, 24], [1, 2, 4, 5, 6, 9, 10, 12, 14, 17, 19, 20, 22, 23, 24, 26, 27]];

interface Link { c: Container; shade: Sprite; base: Sprite; glow: Sprite; rim: Sprite; spine: Sprite; plates: Sprite[]; lit: Sprite; halo: Sprite; ring: Sprite; core: Sprite; }
interface Bit { s: Sprite; x: number; y: number; vx: number; vy: number; va: number; t: number; life: number; }

export function thanatosRig(st: Stage): Rig {
  const body = [sheet('th-body1', 1, 5), sheet('th-body2', 1, 5)], bodyG = [sheet('th-body1-glow', 1, 5), sheet('th-body2-glow', 1, 5)];
  const tail = sheet('th-tail', 1, 5), tailG = sheet('th-tail-glow', 1, 5), head = sheet('th-head', 1, 5), headG = sheet('th-head-glow', 1, 5);
  const jawS = [sheet('th-jaw-l', 1, 5), sheet('th-jaw-r', 1, 5)], spineS = [sheet('th-spine1'), sheet('th-spine2')];
  const plateS = [4, 3].map((n, t) => Array.from({ length: n * 2 }, (_, p) => sheet(`th-plate-body${t + 1}part${(p >> 1) + 1}-${p & 1 ? 'r' : 'l'}`)));
  const HALO = halo(22), HALO_S = halo(5), RING = [bracket(36), bracket(42)], RINGH = [bracket(56), bracket(62)];
  const ORBC = Array.from({ length: 10 }, (_, i) => orb(i + 2, '#3BD0E2', '#1C7A94')), ORBH = Array.from({ length: 10 }, (_, i) => orb(i + 2, '#FF6A4A', '#8E1F22'));

  const root = new Container(), add = new Container(), aGlow = new Container(), aMark = new Container();
  add.addChild(aGlow, aMark); root.visible = add.visible = false;
  const spr = (p: Container, blend = false, ax = 0.5, ay = 0.5): Sprite => { const s = sprite(ax, ay); if (blend) s.blendMode = 'add'; p.addChild(s); return s; };

  const links: Link[] = [];
  for (let i = SEGS - 1; i >= 0; i--) {   /* tail first: each link lies over the one behind */
    const c = new Container(); root.addChild(c);
    const t = i % 2, spine = spr(c), plates = plateS[t].map(() => sprite());
    c.removeChildren(); plates.forEach((p, n) => { if (n === PLATE_UNDER[t]) c.addChild(spine); c.addChild(p); }); if (!PLATE_UNDER[t]) c.addChildAt(spine, 0);
    const shade = sprite(); shade.tint = 0; shade.alpha = 0.55; shade.position.set(0, 8); c.addChildAt(shade, 0);   /* its shadow on the link behind: the joint reads */
    links[i] = { c, shade, spine, plates, base: spr(c), rim: spr(c), glow: spr(c), lit: spr(aGlow, true), halo: spr(aGlow, true), ring: spr(aMark), core: spr(aMark, true) };
  }
  /* torn plates lie over the body, under the head */
  const debrisL = new Container(); root.addChild(debrisL);
  const bit = (p: Container): Bit => ({ s: spr(p), x: 0, y: 0, vx: 0, vy: 0, va: 0, t: 1, life: 1 });
  const debris = Array.from({ length: 24 }, () => bit(debrisL));
  for (const b of debris) b.s.visible = false;

  const headC = new Container(); root.addChild(headC);
  /* the mandibles hinge near their base and reach past the horns */
  const jaws = [spr(headC, false, 0.62, 0.46), spr(headC, false, 0.38, 0.46)];
  const hBase = spr(headC), hRim = spr(headC), hGlow = spr(headC);
  const hLit = spr(aGlow, true), eyes = [0, 1].map(() => spr(aGlow, true));
  const mawH = spr(aGlow, true), maw = spr(aMark), hRing = spr(aMark);
  const arcs = Array.from({ length: 140 }, () => { const s = sprite(0, 0); s.texture = Texture.WHITE; s.width = s.height = 2; s.blendMode = 'add'; s.visible = false; aMark.addChild(s); return s; });

  let lastT = -1, jx = 0, jv = 0, hurtAt = -1, flare = 0, wasHot = false, blinkAt = -99, hurtWas = 0, wound = 0, seed = 1, shown = false;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /** which palette this link is drawn in */
  function skin(src: Sheet, flash: number, far: number, heat: number, burnt: boolean): Sheet {
    if (flash === 2) return derive(src, 'bone', BONEP);
    if (flash === 1) return derive(src, 'red', REDP);
    if (far) return derive(src, 'haze', HAZEP);
    if (heat > 4) return derive(src, 'flare', FLAREP);   /* white hot, a few ticks, by the jaws only */
    if (heat) return derive(src, HEATK[heat - 1], HEATP[heat - 1]);
    return burnt ? derive(src, 'burnt', scorch) : derive(src, 'vent', vents);
  }
  /** stepped light on the edge facing the strongest light nearby; with none, the storm's cold one from the upper left */
  function rim(s: Sprite, src: Sheet, frame: number, x: number, y: number, rot: number, lights: Light[]): void {
    let dir = -2.2, tone = 0x7C93B4, best = 0.12;
    for (const l of lights) {
      const dx = l.x - x, dy = l.y - y, d2 = dx * dx + dy * dy, reach = l.r * 2;
      if (d2 > reach * reach || d2 < 900) continue;   /* out of reach, or its own vent */
      const w = l.p * (1 - Math.sqrt(d2) / reach);
      if (w > best) { best = w; dir = Math.atan2(dy, dx); tone = INK[l.tone]; }
    }
    const alpha = best > 0.12 ? (best > 0.45 ? 0.75 : 0.5) : 0.32;
    dir -= rot;
    const d = ((Math.round(dir / (TAU / 8)) % 8) + 8) % 8, r = derive(src, RIMK[d], RIM[d]);
    s.visible = r !== src; s.texture = r.frames[frame]; s.tint = tone; s.alpha = alpha;
  }
  function tear(t: number, p: number, q: Seg, k: number): void {
    for (const b of debris) {
      if (b.t < b.life) continue;
      const o = PLATES[t][p], a = q.a + TAU / 4, side = Math.sign(o[0]), v = 3 + rnd() * 5;
      b.x = q.x; b.y = q.y; b.vx = Math.cos(a) * side * v; b.vy = Math.sin(a) * side * v - 2; b.va = (rnd() - 0.5) * 0.4; b.t = 0; b.life = 50;
      b.s.texture = plateS[t][p].frames[0]; b.s.scale.set(k); b.s.rotation = snapA(q.a + TAU / 4);
      st.parts.add('spark', q.x, q.y, { n: 14, tone: 'gold' });
      return;
    }
  }
  function fly(list: Bit[], dt: number, grav: number, drag: number): void {
    for (const b of list) {
      if (b.t >= b.life) { b.s.visible = false; continue; }
      b.t += dt; b.vx *= drag ** dt; b.vy = b.vy * drag ** dt + grav * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      b.s.visible = b.t < b.life; b.s.position.set(snap(b.x), snap(b.y));
    }
  }
  /** jagged light from one point to another, in art px */
  let arcN = 0;
  function arc(x0: number, y0: number, x1: number, y1: number, tint: number): void {
    let px = x0, py = y0;
    for (let j = 1; j <= 4; j++) {
      const nx = x0 + (x1 - x0) * j / 4 + (j < 4 ? (rnd() - 0.5) * 34 : 0), ny = y0 + (y1 - y0) * j / 4 + (j < 4 ? (rnd() - 0.5) * 34 : 0), n = Math.ceil(Math.hypot(nx - px, ny - py) / 2);
      for (let i = 0; i < n && arcN < arcs.length; i++) { const s = arcs[arcN++]; s.visible = true; s.position.set(snap(px + (nx - px) * i / n), snap(py + (ny - py) * i / n)); s.tint = tint; }
      px = nx; py = ny;
    }
  }

  function draw(m: Mech, s: Sim, stage: Stage): void {
    const L = stage.layer(m); if (root.parent !== L) L.addChild(root); if (add.parent !== stage.L.add) stage.L.add.addChild(add);
    const t = s.t, dt = !shown || t < lastT ? 0 : Math.min(8, t - lastT); lastT = t;
    const k = scaleOf(m), far = m.z > 0.6 ? 1 : 0, near = m.z < -0.4, dark = m.dark, lit = 1 - dark * 0.85;
    const T = s.teams.thanatos, hp = T.hp / T.max, hurtStage = hp < 0.4 ? 2 : hp < 0.7 ? 1 : 0;
    root.visible = true; add.visible = !far; root.alpha = add.alpha = m.alpha;   /* far: the far layer drifts, the light layer does not */
    const v = Math.round(255 - dark * 236), tint = near ? 0x8890A4 : (v << 16) | (v << 8) | Math.min(255, v + Math.round(dark * 8));
    /* a hit flashes the link it landed on and its neighbours (-1 = the head); sparks come with the event (parts.ts) */
    for (const e of stage.ev) {
      if (e.k !== 'impact' || e.s !== 'hit') continue;
      let best = -1, bd = Math.hypot(m.x - e.x, m.y - e.y);
      for (let i = 0; i < m.segs.length; i++) { const d = Math.hypot(m.segs[i].x - e.x, m.segs[i].y - e.y); if (d < bd) { bd = d; best = i; } }
      if (bd < 90) hurtAt = best;
    }
    if (m.heat >= 0.9 && !wasHot && shown) flare = 12;
    wasHot = m.heat >= 0.9; flare = Math.max(0, flare - dt);
    /* one blink per burst: steady fire lands every few ticks and would leave him white */
    if (t < blinkAt) blinkAt = -99; if (m.hurt > hurtWas + 0.01 && t - blinkAt > 14) blinkAt = t; hurtWas = m.hurt;
    const flash = t - blinkAt < 2 ? 2 : t - blinkAt < 5 ? 1 : 0;
    let run = 0;
    const openAny = m.segs.some(isOpen), lights = stage.lightsNear(640, 372);
    for (let i = 0; i < m.segs.length; i++) {
      const q = m.segs[i], o = links[i], isTail = i === m.segs.length - 1, type = i % 2;
      const rot = snapA(q.a + TAU / 4), x = snap(q.x), y = snap(q.y), open = q.dead ? 0 : q.open, frame = Math.min(4, Math.floor(open * 5));
      o.c.position.set(x, y); o.c.rotation = rot; o.c.scale.set(k);
      const f = flash && Math.abs(i - hurtAt) <= 2 ? flash : 0;
      const heat = m.heat > 0.02 ? Math.max(0, Math.min(4, Math.round(m.heat * 4 + 0.4 * Math.sin(i * 0.8 - t * 0.12)))) : 0;
      const burnt = q.dead || BURNT[hurtStage].indexOf(i) >= 0;
      const torn = isTail ? undefined : TORN[hurtStage][i];
      /* manual plating when something is wrong with it (the mod does the same once a plate moves) */
      const loose = !isTail && (q.dead || !!torn || Math.abs(q.plate) > 0.5 || m.unstable > 0.05);
      const src = isTail ? tail : body[type];
      o.base.visible = !loose; o.spine.visible = loose;
      for (const p of o.plates) p.visible = loose && !q.dead;
      if (loose) {
        const P = q.plate + (m.unstable > 0.05 ? m.unstable * 7 * hash(i, Math.floor(t / 3)) : 0);
        /* torn open: the bare spine runs hot */
        const sp = skin(spineS[type], f, far, q.dead || far || f ? 0 : Math.max(heat, torn ? 3 : 0), q.dead || burnt); o.spine.texture = sp.frames[0]; o.spine.tint = tint;
        for (let p = 0; p < o.plates.length && !q.dead; p++) {
          const off = PLATES[type][p], w = o.plates[p];
          if (torn && torn.indexOf(p) >= 0) { w.visible = false; continue; }
          w.texture = skin(plateS[type][p], f, far, heat, burnt).frames[0]; w.tint = tint;
          w.position.set(Math.round((off[0] + off[2] * P) / 2) * 2, Math.round((off[1] - off[3] * P) / 2) * 2);
        }
      } else { o.base.texture = skin(src, f, far, heat, burnt).frames[frame]; o.base.tint = tint; }
      o.shade.visible = !loose; o.shade.texture = o.base.texture;
      const gs = isTail ? tailG : bodyG[type], g = heat > 1 ? derive(gs, 'hot', HOTP) : derive(gs, 'vent', vents);
      o.glow.visible = !q.dead; o.glow.texture = g.frames[frame]; o.glow.alpha = lit * (far ? 0.7 : 1);
      if (far || loose) o.rim.visible = false; else { rim(o.rim, src, frame, q.x, q.y, rot, lights); o.rim.alpha += dark * 0.5 + (m.touch ? 0.35 : 0); }
      /* the chase of light, head to tail */
      const c = Math.max(0, Math.cos(t * 0.09 - i * 0.42)), pulse = Math.round(c * c * c * c * 4) / 4;
      o.lit.visible = !q.dead; o.lit.texture = g.frames[frame]; o.lit.position.set(x, y); o.lit.rotation = rot; o.lit.scale.set(k);
      o.lit.alpha = lit * (frame ? 0.45 + 0.4 * pulse : 0.12 + 0.75 * pulse);
      /* the vent itself: halo, core, smoke, light, and the bracket once a blade would bite */
      const fw = isTail ? 0 : type ? 12 : 28, vx = snap(q.x + Math.cos(q.a) * fw * k), vy = snap(q.y + Math.sin(q.a) * fw * k);
      o.halo.visible = open > 0.08;
      if (open > 0.08) {
        const beat = 0.5 + 0.5 * Math.sin(t * 0.3 - i * 0.6);
        o.halo.texture = HALO; o.halo.tint = open >= VULN ? 0xF2502E : 0xA8262A; o.halo.position.set(x, y); o.halo.scale.set(2 * k); o.halo.alpha = lit * open * (0.45 + 0.25 * Math.round(beat * 3) / 3);
        stage.light(q.x, q.y, 110 * k, 'red', open * 0.8);
        stage.heat(vx, vy, 40 * k, open);
        if (open > 0.9 && !far && rnd() < dt * 0.05) {   /* the vent exhales sideways */
          const side = q.a + (rnd() < 0.5 ? -TAU / 4 : TAU / 4), px = q.x + Math.cos(side) * 34 * k, py = q.y + Math.sin(side) * 34 * k;
          stage.parts.add('smoke', px, py, { n: 1, a: side, spread: 0.4, v: 3.5, size: 0, life: 24 });
          stage.parts.add('ember', px, py, { n: 2, a: side, spread: 0.6, v: 6, tone: 'orange' });
        }
      }
      const hit = isOpen(q) && !far && dark < 0.5;
      o.core.visible = hit;
      /* in a run of open links every other one is bracketed, so they stay countable */
      if (!hit) run = 0; else run++;
      o.ring.visible = hit && (run & 1) === 1;
      if (hit) {
        const beat = Math.floor((t + i * 5) / 9) & 1;
        o.ring.texture = RING[beat]; o.ring.position.set(x, y); o.ring.scale.set(2 * k);
        o.core.texture = ORBH[beat ? 4 : 3]; o.core.position.set(vx, vy); o.core.scale.set(2 * k);
      }
    }
    drawHead(m, s, stage, k, far, tint, lit, flash && hurtAt < 2 ? flash : 0, t, dt, lights);
    /* wounds: plates fly off as each threshold is crossed; arcs crawl under 40% */
    if (hurtStage > wound && shown) for (const key in TORN[hurtStage]) { const i = +key, q = m.segs[i]; for (const p of TORN[hurtStage][i]) if (!TORN[wound][i] || TORN[wound][i].indexOf(p) < 0) tear(i % 2, p, q, k); }
    wound = hurtStage;
    arcN = 0;
    const wild = Math.max(hurtStage === 2 ? 1 : 0, Math.ceil(m.unstable * 4));
    if (wild && !far) {
      const keep = seed; seed = 1 + Math.floor(t / 3) * 7919;
      for (let a = 0; a < wild + 1; a++) { const i = (Math.floor(t / 4) + a * 11) % (m.segs.length - 2), p = m.segs[i], q = m.segs[i + 1 + (a & 1)]; arc(p.x, p.y, q.x, q.y, a & 1 ? 0xD8FFFF : 0x3BD0E2); }
      seed = keep;
    }
    for (let i = arcN; i < arcs.length; i++) arcs[i].visible = false;
    if (dt && (hurtStage || m.unstable > 0.1) && rnd() < dt * (0.05 * hurtStage + 0.2 * m.unstable)) { const q = m.segs[Math.floor(rnd() * m.segs.length)]; stage.parts.add('spark', q.x, q.y, { n: 5, tone: 'gold' }); }
    fly(debris, dt, 0.35, 0.985);
    for (const b of debris) if (b.s.visible) { b.s.rotation = snapA(b.s.rotation + b.va * dt); b.s.alpha = b.t > b.life - 12 ? 0.5 : 1; }
    if (openAny && !far) stage.light(m.x, m.y, 90 * k, 'red', 0.3);
    shown = true;
  }

  function drawHead(m: Mech, s: Sim, stage: Stage, k: number, far: number, tint: number, lit: number, f: number, t: number, dt: number, lights: Light[]): void {
    /* the jaws snap with a spring, so they overshoot and settle */
    const want = m.jaw * 0.62 + (m.jaw < 0.05 ? 0.035 * Math.sin(t * 0.05) : 0);
    if (!shown) jx = want;
    for (let n = 0; n < dt; n++) { jv = (jv + (want - jx) * 0.2) * 0.74; jx += jv; }
    if (!dt) jx = shown ? jx : want;
    const rot = snapA(m.a + TAU / 4), open = Math.max(0, Math.min(1, m.jaw)), frame = Math.min(4, Math.floor(open * 5));
    const back = f ? -6 : m.pose === 'charge' ? -Math.min(8, m.poseT / 3) : 0;   /* recoil, anticipation */
    const x = snap(m.x + Math.cos(m.a) * back * k), y = snap(m.y + Math.sin(m.a) * back * k);
    headC.position.set(x, y); headC.rotation = rot; headC.scale.set(k);
    const heat = flare ? 5 : Math.max(0, Math.min(4, Math.round(m.heat * 4)));
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      jaws[i].texture = skin(jawS[i], f, far, heat, false).frames[frame]; jaws[i].tint = tint;
      jaws[i].position.set(side * 32, 0); jaws[i].rotation = snapA(side * jx);
    }
    hBase.texture = skin(head, f, far, heat, false).frames[frame]; hBase.tint = tint;
    if (far) hRim.visible = false; else { rim(hRim, head, frame, m.x, m.y, rot, lights); hRim.alpha += m.dark * 0.5 + (m.touch ? 0.35 : 0); }
    const g = heat > 1 ? derive(headG, 'hot', HOTP) : derive(headG, 'vent', vents); hGlow.texture = g.frames[frame]; hGlow.alpha = lit;
    const c = Math.max(0, Math.cos(t * 0.09 + 0.6)), pulse = Math.round(c * c * c * c * 4) / 4;
    hLit.texture = g.frames[frame]; hLit.position.set(x, y); hLit.rotation = rot; hLit.scale.set(k); hLit.alpha = lit * (0.15 + 0.6 * pulse + 0.3 * open);
    const ca = Math.cos(rot), sa = Math.sin(rot), at = (sp: Sprite, lx: number, ly: number) => sp.position.set(snap(x + (lx * ca - ly * sa) * k), snap(y + (lx * sa + ly * ca) * k));
    const hot = open > 0.3 || m.heat > 0.5, blink = 0.75 + 0.25 * Math.round(Math.sin(t * 0.11) * 2) / 2;
    for (let i = 0; i < 2; i++) { at(eyes[i], i ? 13 : -13, 6); eyes[i].texture = HALO_S; eyes[i].tint = hot ? 0xFF4A2E : 0x3BD0E2; eyes[i].scale.set(2 * k); eyes[i].alpha = lit * blink; }
    /* the maw gathers light as the jaws part; a charging pose swells it */
    const charge = Math.max(0, open - 0.15) / 0.85 * (m.pose === 'charge' || m.pose === 'fire' ? Math.min(1, 0.45 + m.poseT / 90) : 0.55);
    maw.visible = mawH.visible = charge > 0.05 && !far;
    if (maw.visible) {
      const n = Math.min(9, Math.floor(charge * 9 + (Math.floor(t / 3) & 1) * 0.9)), heatUp = m.heat > 0.5 || m.pose !== 'charge';
      at(maw, 0, -58); at(mawH, 0, -58); maw.texture = (heatUp ? ORBH : ORBC)[n]; maw.scale.set(2 * k); maw.alpha = lit;
      mawH.texture = charge > 0.45 ? HALO : HALO_S; mawH.tint = heatUp ? 0xF2502E : 0x3BD0E2; mawH.scale.set(2 * k); mawH.alpha = lit * (0.5 + 0.5 * charge);
      stage.light(maw.x, maw.y, 80 + 120 * charge, heatUp ? 'red' : 'cyan', charge);
      /* light pulled in */
      if (dt && charge > 0.3 && rnd() < dt * 0.4) { const a = rnd() * TAU; stage.parts.add('spark', maw.x + Math.cos(a) * 60, maw.y + Math.sin(a) * 60, { n: 1, a: a + Math.PI, spread: 0, v: 4, life: 14, tone: heatUp ? 'orange' : 'cyan' }); }
    }
    hRing.visible = m.jaw > 0.5 && !far && m.dark < 0.5;
    if (hRing.visible) { hRing.texture = RINGH[Math.floor(t / 9) & 1]; hRing.position.set(x, y); hRing.scale.set(2 * k); }
  }

  return {
    draw,
    hide() { root.visible = add.visible = false; shown = false; wound = 0; for (const b of debris) b.t = b.life; },
    release() { root.destroy({ children: true }); add.destroy({ children: true }); for (const x of [HALO, HALO_S, ...RING, ...RINGH, ...ORBC, ...ORBH]) x.destroy(true); }
  };
}
const isOpen = (q: Seg): boolean => q.open >= VULN && !q.dead;
