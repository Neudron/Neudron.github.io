/* Ares: the four-armed exo skeleton, drawn purely from state. Offsets, joint lengths, IK and draw order from Wrath of the Machines
   (AresHand.cs, AresBodyEternity.cs; Lucille Karma, MIT), frame ranges and art from Calamity. All offsets are Terraria px = logical px. */
import { CanvasSource, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { TAU, type Arm, type Gun, type Tone } from '../types.ts';
import { INK, type Stage } from '../gfx/stage.ts';
import type { Rig } from './index.ts';
import { sheet, snap, snapA, type Sheet } from './atlas.ts';
import { scaleOf } from '../mech.ts';

/* ---------- art: base frames, glow frames cut to the same rects, white silhouettes (flash, outline) ---------- */
interface Art { f: Texture[]; g: Texture[] | null; s: Texture[]; }
const SHEETS = {
  body: ['body', 6, 8, 1], upper: ['arm-top-part1', 1, 1, 0], fore: ['arm-top-part2', 1, 9, 1], seg: ['arm-top-segment', 1, 9, 1], shoulder: ['arm-top-shoulder', 1, 9, 1],
  conn: ['bottom-arm-connector', 1, 1, 0], low: ['bottom-arm-part1', 1, 9, 1], lowfore: ['bottom-arm-part2', 1, 9, 1], pad: ['bottom-arm-shoulder', 1, 9, 1],
  laser: ['laser-cannon', 6, 8, 1], tesla: ['tesla-cannon', 6, 8, 1], plasma: ['plasma-flamethrower', 6, 8, 1], gauss: ['gauss-nuke', 9, 12, 1], pulse: ['pulse-cannon', 4, 12, 1],
  katana: ['katana', 1, 1, 1], rgb: ['body-rgb', 1, 1, 0], skull: ['skull', 1, 1, 0]
} as const;
type Name = keyof typeof SHEETS;
const rect = (t: Texture, h = t.frame.height): Rectangle => new Rectangle(t.frame.x, t.frame.y, t.frame.width, h);

function cut(base: Sheet, glow: Sheet | null): Art {
  const c = document.createElement('canvas'); c.width = base.canvas!.width; c.height = base.canvas!.height;
  const g = c.getContext('2d')!; g.drawImage(base.canvas!, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  const white = new CanvasSource({ resource: c, scaleMode: 'nearest' });
  return {
    f: base.frames, s: base.frames.map((t) => new Texture({ source: white, frame: rect(t) })),
    /* the plasma glow sheet is one art row short: clamp */
    g: glow && base.frames.map((t) => new Texture({ source: glow.frames[0].source, frame: rect(t, Math.min(t.frame.height, glow.canvas!.height - t.frame.y)) }))
  };
}

/** scorch and cracks on 2 px blocks, kept inside the plate they are painted on */
function decal(w: number, h: number, seed: number, cracks: number, blots: readonly (readonly [number, number, number])[], mask: HTMLCanvasElement | null): Texture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
  let n = seed; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const px = (x: number, y: number, col: string) => { g.fillStyle = col; g.fillRect(x & ~1, y & ~1, 2, 2); };
  /* burnt-through plate: black, dithered at the edge, a broken line of embers under it */
  for (const [x, y, R] of blots) {
    for (let j = -R - 2; j <= R + 2; j += 2) for (let i = -R - 2; i <= R + 2; i += 2) {
      const d = Math.hypot(i, j * 1.3) / (R * (0.8 + 0.4 * r()));
      if (d < 0.7 || (d < 1 && ((i + j) & 2))) px(x + i, y + j, '#07070d');
      else if (d < 1.2 && j > 0 && r() > 0.45) px(x + i, y + j, r() > 0.6 ? '#ffc27a' : '#a84e18');
    }
  }
  for (let k = 0; k < cracks; k++) {
    let x = w * (0.22 + 0.56 * r()), y = h * (0.18 + 0.55 * r()), a = r() * TAU;
    const len = 12 + r() * 16;
    for (let i = 0; i < len; i++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * 2; y += Math.sin(a) * 2; px(x, y, '#05060b'); if (i > 2 && i < len - 3) px(x, y + 2, i % 7 < 3 ? '#ffc27a' : '#a84e18'); }
  }
  if (mask) { g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0, w, h, 0, 0, w, h); }
  return new Texture({ source: new CanvasSource({ resource: c, scaleMode: 'nearest' }) });
}

/** a bone patch over one part of the hull, shown when that part is struck */
function patch(x: number, y: number, rx: number, ry: number, mask: HTMLCanvasElement): Texture {
  const c = document.createElement('canvas'); c.width = BODY_W; c.height = BODY_H; const g = c.getContext('2d')!;
  g.fillStyle = '#ede7de';
  for (let j = -ry; j < ry; j += 2) for (let i = -rx; i < rx; i += 2) if (Math.hypot(i / rx, j / ry) < 1) g.fillRect(x + i, y + j, 2, 2);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0, BODY_W, BODY_H, 0, 0, BODY_W, BODY_H);
  return new Texture({ source: new CanvasSource({ resource: c, scaleMode: 'nearest' }) });
}

/* ---------- pooled drawing ---------- */
/** lines, blocks and diamonds out of white sprites: no allocation once warm */
class Ink {
  c = new Container(); private a: Sprite[] = []; private n = 0; private add: boolean;
  constructor(add = false) { this.add = add; }
  private next(x: number, y: number, w: number, h: number, rot: number, ay: number, ax: number, col: number, al: number): void {
    let s = this.a[this.n];
    if (!s) { s = new Sprite(Texture.WHITE); if (this.add) s.blendMode = 'add'; this.a.push(s); this.c.addChild(s); }
    this.n++; s.visible = true; s.anchor.set(ax, ay); s.position.set(x, y); s.scale.set(w / Texture.WHITE.width, h / Texture.WHITE.height); s.rotation = rot; s.tint = col; s.alpha = al;
  }
  begin(): void { this.n = 0; }
  block(x: number, y: number, size: number, col: number, al = 1): void { this.next(snap(x), snap(y), size, size, 0, 0.5, 0.5, col, al); }
  dia(x: number, y: number, size: number, col: number, al = 1): void { this.next(snap(x), snap(y), size * 0.72, size * 0.72, Math.PI / 4, 0.5, 0.5, col, al); }
  line(x0: number, y0: number, x1: number, y1: number, w: number, col: number, al = 1): void { this.next(x0, y0, Math.hypot(x1 - x0, y1 - y0), w, Math.atan2(y1 - y0, x1 - x0), 0.5, 0, col, al); }
  end(): void { for (let i = this.n; i < this.a.length; i++) this.a[i].visible = false; }
}

/** what the whole mech wears this frame */
const BONE = 0xede7de;
const look = { tint: 0xffffff, glow: 1, glowTint: 0xffffff, flash: 0, k: 1, rx: 0, ry: 0, rim: 0xffffff, rimA: 0 };
/** a sheet part: a white copy peeking out toward the light (the rim), base, glow map, and a white copy for a hit */
class Part {
  rim = new Sprite(); base = new Sprite(); glow = new Sprite(); flash = new Sprite();
  constructor(parent: Container) { this.flash.tint = BONE; parent.addChild(this.rim, this.base, this.glow, this.flash); }
  set(a: Art, i: number, x: number, y: number, rot: number, flip: boolean, ax = 0.5, ay = 0.5, glow = look.glow, glowTint = look.glowTint): void {
    const X = snap(x), Y = snap(y), R = snapA(rot), sx = flip ? -look.k : look.k;
    for (const s of [this.base, this.glow, this.flash]) { s.anchor.set(ax, ay); s.position.set(X, Y); s.rotation = R; s.scale.set(sx, look.k); }
    this.rim.visible = look.rimA > 0;
    if (this.rim.visible) { this.rim.texture = a.s[i]; this.rim.anchor.set(ax, ay); this.rim.position.set(X + look.rx, Y + look.ry); this.rim.rotation = R; this.rim.scale.set(sx, look.k); this.rim.tint = look.rim; this.rim.alpha = look.rimA; }
    this.base.visible = true; this.base.texture = a.f[i]; this.base.tint = look.tint;
    this.glow.visible = !!a.g && glow > 0.02; if (a.g) { this.glow.texture = a.g[i]; this.glow.alpha = glow; this.glow.tint = glowTint; }
    this.flash.visible = look.flash > 0; if (look.flash > 0) { this.flash.texture = a.s[i]; this.flash.alpha = look.flash; }
  }
  hide(): void { this.rim.visible = this.base.visible = this.glow.visible = this.flash.visible = false; }
}

/* ---------- weapons ---------- */
/** [near white, tone, mid, dark]: a live light always reads in this order */
type Ramp = [number, number, number, number];
const RED: Ramp = [0xffe6da, 0xff6a4a, 0xe0402e, 0x8e1f22], CYAN: Ramp = [0xd8ffff, 0x3bd0e2, 0x1c7a94, 0x0d2e40], GREEN: Ramp = [0xf0ffe6, 0xc8ffb0, 0x5fd06a, 0x2a7a44],
  GOLD: Ramp = [0xfffbe0, 0xfff1b0, 0xe6c15a, 0x96702a], VIOLET: Ramp = [0xf0eaff, 0xd9ccff, 0x9a7cff, 0x5b46a8];
interface Wpn { art: Name; tone: Tone; ramp: Ramp; /** muzzle from the hand's centre, sprite facing right */ mx: number; my: number; /** first charge frame and count, first fire frame and count */ c: number; cn: number; f: number; fn: number; }
const W6 = { c: 12, cn: 24, f: 36, fn: 12 };
const WPN: Record<Gun, Wpn | null> = {
  laser: { art: 'laser', tone: 'red', ramp: RED, mx: 74, my: 2, ...W6 },
  tesla: { art: 'tesla', tone: 'cyan', ramp: CYAN, mx: 82, my: 0, ...W6 },
  plasma: { art: 'plasma', tone: 'green', ramp: GREEN, mx: 72, my: 0, ...W6 },
  gauss: { art: 'gauss', tone: 'gold', ramp: GOLD, mx: 80, my: 0, c: 12, cn: 30, f: 41, fn: 7 },
  pulse: { art: 'pulse', tone: 'violet', ramp: VIOLET, mx: 70, my: 6, ...W6 },
  katana: { art: 'katana', tone: 'red', ramp: RED, mx: 48, my: 0, c: 0, cn: 1, f: 0, fn: 1 },
  none: null
};
const BLADE = 274, BEND = 30;
/** idle core: slow walk through the weapon colours */
const CYCLE = [0x9a7cff, 0x3bd0e2, 0x5fd06a, 0xe6c15a, 0xf28a2e, 0xe0402e];
const ORDER = [0, 3, 1, 2], BANDS = 8, TRAIL = 12, BODY_W = 220, BODY_H = 252;

const clamp = (v: number, a = 0, b = 1): number => v < a ? a : v > b ? b : v;
const mix = (a: number, b: number, u: number): number => ((((a >> 16) + ((b >> 16) - (a >> 16)) * u) | 0) << 16) | ((((a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * u) | 0) << 8) | (((a & 255) + ((b & 255) - (a & 255)) * u) | 0);
/** stable noise -1..1 */
const noise = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
/** out-params, so nothing allocates */
let ox = 0, oy = 0;
/** base + (x,y) turned by a and scaled by the mech */
function at(bx: number, by: number, x: number, y: number, a: number): void { const c = Math.cos(a) * look.k, s = Math.sin(a) * look.k; ox = bx + x * c - y * s; oy = by + x * s + y * c; }
/** two-limb IK: where the elbow goes (Luminance CalculateElbowPosition) */
function elbow(sx: number, sy: number, ex: number, ey: number, a: number, b: number, up: boolean): void {
  const c = Math.max(Math.hypot(ex - sx, ey - sy), 1), t = Math.acos(clamp((c * c + a * a - b * b) / (2 * c * a), -1, 1)) * (up ? 1 : -1) + Math.atan2(ey - sy, ex - sx);
  ox = sx + Math.cos(t) * a; oy = sy + Math.sin(t) * a;
}

interface ArmView {
  under: Container; upperInk: Ink; foreInk: Ink; p: Part[];
  /** the hand: its own container, lifted over the box while it reaches in */
  hc: Container; cable: Ink; rim: Sprite[]; hand: Part; crack: Sprite;
  flip: boolean; up: boolean; wob: number; wv: number; spd: number; flinch: number; kick: number;
  /** recoil history (travels up the arm), blade trail (x, y, angle), unsheathed 0..1 */
  hist: Float32Array; trail: Float32Array; trailN: number; blade: number;
}

export function aresRig(st: Stage): Rig {
  const sheets = new Map<Name, [Sheet, Sheet | null]>();
  for (const k in SHEETS) { const [n, c, r, g] = SHEETS[k as Name]; sheets.set(k as Name, [sheet('ar-' + n, c, r), g ? sheet('ar-' + n + '-glow', c, r) : null]); }
  let A: Record<Name, Art> | null = null;

  const root = new Container(), lift = new Container(), fx = new Container(), lifted = new Container();
  const fxInk = new Ink(true), solid = new Ink(), ribbon = new Graphics();
  lift.addChild(lifted, ribbon, solid.c); fx.addChild(fxInk.c);
  const arms: ArmView[] = [];
  const hands = new Container();
  for (const i of ORDER) {
    const under = new Container(), upperInk = new Ink(), foreInk = new Ink(), back = i === 0 || i === 3, p: Part[] = [];
    const part = () => { p.push(new Part(under)); };
    /* back: upper, pad, shoulder | cables | segment, forearm.  front: connector | magnet | upper | cable | forearm */
    if (back) { part(); part(); part(); under.addChild(upperInk.c, foreInk.c); part(); part(); }
    else { part(); under.addChild(upperInk.c); part(); under.addChild(foreInk.c); part(); }
    root.addChild(under);
    const hc = new Container(), cable = new Ink(), rim = Array.from({ length: 8 }, () => new Sprite()), crack = new Sprite();
    /* outer ring first, or it paints over the bone line */
    hc.addChild(cable.c, ...rim.slice(4), ...rim.slice(0, 4));
    const hand = new Part(hc); hc.addChild(crack); crack.anchor.set(0.5); crack.visible = false;
    hands.addChild(hc);
    arms[i] = { under, upperInk, foreInk, p, hc, cable, rim, hand, crack, flip: i < 2, up: false, wob: 0, wv: 0, spd: 0, flinch: 0, kick: 0, hist: new Float32Array(8), trail: new Float32Array(TRAIL * 3), trailN: 0, blade: 0 };
  }
  const body = new Container(), darkRim = Array.from({ length: 4 }, () => new Sprite()), trunk = new Part(body), scar = new Sprite(), bands: Sprite[] = [], coreHit = new Sprite(), headHit = new Sprite(), skull = new Sprite();
  body.addChildAt(darkRim[0], 0); darkRim.forEach((s, i) => body.addChildAt(s, i));
  body.addChild(scar);
  for (let i = 0; i < BANDS; i++) { const s = new Sprite(); bands.push(s); body.addChild(s); }
  const coreInk = new Ink(true);
  coreHit.alpha = headHit.alpha = 0.55;
  body.addChild(coreInk.c, trunk.flash, coreHit, headHit, skull);
  root.addChild(body, hands);

  let scars: Texture[] = [], crackTex = Texture.EMPTY, bandTex: Texture[] = [];
  let lastT = -1;
  /* when each part was last struck: arms 0..3, core 4, head 5 */
  const hitAt = new Float64Array(6).fill(-99);
  const struck = (part: number, T: number): boolean => T - hitAt[part] < 3;

  let coreTex = Texture.EMPTY, headTex = Texture.EMPTY;
  const hits = [[coreHit, 4, () => coreTex], [headHit, 5, () => headTex]] as const;
  function build(): boolean {
    if (A) return true;
    for (const [a, g] of sheets.values()) if (!a.ready || (g && !g.ready)) return false;
    A = {} as Record<Name, Art>;
    for (const [k, [a, g]] of sheets) A[k] = cut(a, g);
    const mask = sheets.get('body')![0].canvas;
    /* on the plates that catch the light: pauldron, pylon, chest, brow */
    const PLATES = [[64, 84, 13], [166, 66, 11], [142, 112, 12], [52, 40, 9], [92, 104, 10], [124, 52, 8]] as const;
    scars = [decal(BODY_W, BODY_H, 7, 5, PLATES.slice(0, 2), mask), decal(BODY_W, BODY_H, 31, 11, PLATES, mask)];
    coreTex = patch(110, 148, 34, 34, mask!); headTex = patch(110, 66, 36, 40, mask!);
    crackTex = decal(72, 36, 99, 5, [[22, 18, 9], [48, 14, 7]], null);
    const src = A.rgb.s[0].source, h = Math.ceil(BODY_H / BANDS);
    bandTex = bands.map((_, i) => new Texture({ source: src, frame: new Rectangle(0, i * h, BODY_W, Math.min(h, BODY_H - i * h)) }));
    return true;
  }
  const parent = (c: Container, p: Container): void => { if (c.parent !== p) p.addChild(c); };
  /** a 1 art px rim on the side facing the nearest light; the storm's cold one from the upper left otherwise.
      Far away or as a death silhouette, a violet one holds the shape against the dark */
  function rimFrom(x: number, y: number, far: number, dark: number): void {
    const flat = far > 0.4 || dark > 0.15;
    let a = flat ? -1.57 : -2.2, tone = flat ? 0x5b46a8 : 0x7c93b4, al = dark > 0.15 ? 1 : 0.7;
    for (const l of flat ? [] : st.lightsNear(x, y)) {
      const d = Math.hypot(l.x - x, l.y - y);
      if (d > l.r + 110 || l.p < 0.3) continue;
      if (d > 30) a = Math.atan2(l.y - y, l.x - x);
      tone = INK[l.tone]; al = Math.min(1, 0.4 + l.p * 0.6); break;
    }
    look.rx = Math.round(Math.cos(a) * 1.3) * 2; look.ry = Math.round(Math.sin(a) * 1.3) * 2; look.rim = tone; look.rimA = al;
  }

  return {
    draw(m, s, st2) {
      if (!build()) return;
      const art = A!, k = scaleOf(m), T = s.t, inPlane = m.z <= 0.6 && m.z >= -0.4;
      const layer = st2.layer(m);
      parent(root, layer); parent(lift, inPlane ? st2.L.box : layer); parent(fx, inPlane ? st2.L.add : layer);
      root.visible = lift.visible = fx.visible = true; root.alpha = lift.alpha = fx.alpha = m.alpha;

      let ticks = lastT < 0 || T < lastT ? 1 : Math.min(8, T - lastT);
      if (T < lastT) hitAt.fill(-99);
      if (T < lastT) for (const v of arms) { v.hist.fill(0); v.trailN = 0; v.blade = 0; v.wob = v.wv = v.spd = 0; }
      lastT = T;

      /* the mech's own condition */
      const team = s.teams.ares, hp = team && team.max ? team.hp / team.max : 1, d70 = hp <= 0.7, d40 = hp <= 0.4;
      const dark = clamp(m.dark), far = clamp((m.z - 0.3) / 1.2), un = clamp(m.unstable), flick = un > 0 && noise(T >> 2, 3) < un * 1.4 - 0.7;
      look.k = k;
      look.tint = mix(mix(mix(0xffffff, 0xffa850, clamp(m.heat) * 0.7), 0x565880, far * 0.75), 0x1A1E30, clamp(dark * 0.85));
      look.glow = (flick ? 0.15 : 1) * (1 - dark * 0.75); look.glowTint = 0xffffff;
      /* which weapon is talking */
      let active: Wpn | null = null, power = 0;
      for (const a of m.arms) { const w = WPN[a.gun], p = Math.max(a.charge, a.kick, a.swing >= 0 ? 0.8 : 0); if (a.on && w && p > power) { power = p; active = w; } }

      /* a hit lights only what it struck: the hit event carries the target's position. Not again for 10 ticks, so a stream cannot hold a part white */
      for (const e of st2.ev) {
        if (e.k !== 'impact' || e.s !== 'hit' || m.hurt < 0.7) continue;
        let part = -1, best = 48;
        m.arms.forEach((a, i) => { const d = Math.hypot(a.x - e.x, a.y - e.y); if (a.on && d < best) { best = d; part = i; } });
        if (part < 0 && Math.hypot(m.x - e.x, m.y - e.y) < (m.hitR + 50) * k) part = e.y < m.y - 30 * k ? 5 : 4;
        if (part < 0 || T - hitAt[part] < 10) continue;
        hitAt[part] = T; if (part < 4) arms[part].flinch = 1;
      }

      const rot = m.a, laugh = m.pose === 'laugh';
      const jx = un > 0 ? Math.round(noise(T, 1) * un * 3) * 2 : 0, jy = un > 0 ? Math.round(noise(T, 2) * un * 2) * 2 : 0;
      const bob = laugh ? (Math.floor(T / 5) & 1) * 4 : Math.round(Math.sin(T * 0.045) * 2.2) * 2;
      const CX = m.x + jx, CY = m.y + (bob + jy) * k;
      const anim = Math.floor(T / 5) % 9;

      fxInk.begin(); solid.begin(); coreInk.begin(); ribbon.clear();

      /* ---------- arms ---------- */
      for (const i of ORDER) {
        const a: Arm = m.arms[i], v = arms[i], side = i >= 2 ? 1 : -1, back = i === 0 || i === 3, flip = side === 1, w = WPN[a.gun];
        if (!a) continue;

        for (let q = ticks; q > 0; q--) {
          v.hist[(T - q + 1) & 7] = a.kick;
          const spd = Math.hypot(a.vx, a.vy);
          v.wv = (v.wv + (v.spd - spd) * 0.012 * side - v.wob * 0.24) * 0.8; v.wob = clamp(v.wob + v.wv, -0.3, 0.3); v.spd = spd;
          v.flinch *= 0.82;
          v.blade = clamp(v.blade + (a.gun === 'katana' && a.swing >= 0 && a.on ? 0.14 : -0.14));
        }
        const r0 = v.hist[T & 7], r2 = v.hist[(T - 2) & 7], r4 = v.hist[(T - 4) & 7], ax = Math.cos(a.a), ay = Math.sin(a.a);
        if (a.kick > v.kick + 0.3 && w) st2.parts.add('smoke', a.x + ax * w.mx * k, a.y + ay * w.mx * k, { n: 5, a: a.a, spread: 1.2, v: 3, life: 20, tone: w.tone });
        v.kick = a.kick;

        const charge = clamp(a.charge), rumble = charge * charge * charge * 3;
        let fd = 0, fe = 0;
        if (v.flinch > 0.05) { const d = Math.hypot(a.x - s.F.x, a.y - s.F.y) || 1; fd = (a.x - s.F.x) / d * 7 * v.flinch; fe = (a.y - s.F.y) / d * 7 * v.flinch; }
        const HX = a.x + fd - ax * r0 * 16 * k + noise(T, i) * rumble, HY = a.y + fe - ay * r0 * 16 * k + noise(T, i + 9) * rumble + (charge < 0.05 && !a.kick ? Math.round(Math.sin(T * 0.045 + i * 1.7)) * 2 : 0);

        /* the arm: shoulder and elbow recoil after the hand */
        const tone = w && Math.max(a.charge, a.kick) > 0.05 ? w : null;
        const gl = look.glow * (0.12 + 0.88 * clamp(a.glow)), glT = tone ? mix(0xffffff, tone.ramp[1], clamp(Math.max(a.charge, a.kick))) : 0xffffff;
        const cab = tone ? tone.ramp : CYAN, cabA = (0.35 + 0.65 * clamp(a.glow)) * (1 - dark) * (flick ? 0.2 : 1);
        v.upperInk.begin(); v.foreInk.begin(); v.cable.begin();
        look.flash = struck(i, T) ? 0.55 : 0;
        rimFrom(a.x, a.y, far, dark);

        /* torn off: the upper arm hangs, sparking */
        let EX = HX - ax * r2 * 5, EY = HY - ay * r2 * 5;
        if (!a.on) { at(CX, CY, side * (back ? 214 : 170), (back ? 40 : 110) + Math.sin(T * 0.03 + i) * 8, rot); EX = ox; EY = oy; }
        let endX = 0, endY = 0;

        if (back) {
          at(CX, CY, side * 164, -54, rot); const shx = ox - ax * r4 * 7, shy = oy - ay * r4 * 7;
          at(CX, CY, side * 100, -72, rot); const pdx = ox - ax * r4 * 5, pdy = oy - ay * r4 * 5;
          const sx = shx + side * 22 * k, sy = shy + 2 * k;
          if (EY > sy + 20) v.up = side !== 1; else if (EY < sy - 20) v.up = side === 1;
          elbow(sx, sy, EX, EY, 116 * k, 177.6 * k, v.up);
          const th = Math.atan2(oy - sy, ox - sx), upRot = th + Math.PI + (flip ? Math.PI : 0);
          v.p[0].set(art.upper, 0, sx, sy, upRot, flip, 0.81, 0.66);
          v.p[1].set(art.pad, anim, pdx, pdy, rot, flip, 0.5, 0.5, gl, glT);
          v.p[2].set(art.shoulder, anim, shx, shy, rot, !flip, 0.5, 0.5, gl, glT);
          const ex = sx + Math.cos(th) * 92 * k, ey = sy + Math.sin(th) * 92 * k;
          const to = Math.atan2(EY - ey, EX - ex), foreRot = to + Math.PI + (flip ? Math.PI : 0);
          at(ex, ey, side * 20, 16, foreRot); const fx0 = ox, fy0 = oy;
          if (a.on) {
            at(fx0, fy0, side * 86, -0.3 * 86, foreRot); const mgx = ox, mgy = oy;
            tether(v.foreInk, ex, ey, mgx, mgy, T, i, cab, cabA);
            at(mgx, mgy, 0, -16, foreRot); tether(v.foreInk, ox, oy, HX, HY, T, i + 4, cab, cabA);
            v.p[3].set(art.seg, anim, ex, ey, to + (flip ? Math.PI : 0), flip, 0.5, 0.5, gl, glT);
            v.p[4].set(art.fore, anim, fx0, fy0, foreRot, flip, 1, 1, gl, glT);
            endX = ox; endY = oy;
          } else { v.p[3].set(art.seg, anim, ex, ey, th + Math.PI / 2, flip, 0.5, 0.5, 0); v.p[4].hide(); endX = ex; endY = ey; }
        } else {
          at(CX, CY, side * 114, -22, rot); const cx = ox - ax * r4 * 7, cy = oy - ay * r4 * 7;
          at(cx, cy, side * 32, -6, rot); const sx = ox, sy = oy;
          if (EY > sy + 20) v.up = side !== 1; else if (EY < sy - 20) v.up = side === 1;
          elbow(sx, sy, EX, EY, 134 * k, 177.6 * k, v.up);
          const elx = ox - ax * r2 * 6, ely = oy - ay * r2 * 6;
          const upRot = Math.atan2(ely - sy, elx - sx) + Math.PI + (flip ? Math.PI : 0);
          v.p[0].set(art.conn, 0, cx, cy, 0, flip);
          at(0, 0, side * 50, -22, upRot); const mx = ox, my = oy;
          tether(v.upperInk, sx + mx, sy + my, elx + mx, ely + my, T, i + 8, cab, cabA);
          v.p[1].set(art.low, anim, sx, sy, upRot, flip, 0.81, 0.66, gl, glT);
          if (a.on) {
            const fsx = elx + side * 32 * k, fsy = ely - 6 * k, to = Math.atan2(EY - fsy, EX - fsx);
            tether(v.foreInk, fsx, fsy, HX, HY, T, i, cab, cabA);
            v.p[2].set(art.lowfore, anim, fsx, fsy, to + Math.PI + (flip ? Math.PI : 0), flip, 0.81, 0.5, gl, mix(glT, 0xf5deb3, 0.5));
            endX = fsx; endY = fsy;
          } else { v.p[2].hide(); endX = elx; endY = ely; }
        }

        if (!a.on || !w) {
          v.hc.visible = false;
          if (!a.on) {
            /* stump: a jumping arc and falling sparks */
            let px = endX, py = endY;
            for (let q = 1; q <= 4; q++) { const nx = endX + side * q * 7 * k + noise(T >> 1, q + i) * 12, ny = endY + q * 9 * k + noise(T >> 1, q + i + 5) * 10; if ((T >> 2) & 1) fxInk.line(px, py, nx, ny, 2, q < 3 ? 0xd8ffff : 0x3bd0e2); px = nx; py = ny; }
            fxInk.dia(endX, endY, 10, (T >> 1) & 1 ? 0xfff1b0 : 0xf28a2e);
            if (ticks && T % 9 === i * 2) st2.parts.add('spark', endX, endY, { n: 3, a: 1.57, spread: 1.6, v: 4, g: 0.25, tone: 'gold' });
            if (ticks && T % 13 === i) st2.parts.add('smoke', endX, endY, { n: 1, a: -1.57, spread: 0.8, v: 1.2, life: 40 });
          }
          v.upperInk.end(); v.foreInk.end(); v.cable.end(); continue;
        }

        /* ---------- the hand ---------- */
        const reach = inPlane && a.x > s.rect.AX - 36 && a.x < s.rect.AX + s.rect.AW + 36 && a.y > s.rect.AY - 36 && a.y < s.rect.AY + s.rect.AH + 36;
        parent(v.hc, reach ? lifted : hands); v.hc.visible = true;
        if (ax > 0.15) v.flip = false; else if (ax < -0.15) v.flip = true;
        const hf = v.flip, turn = a.a + (charge > 0.4 || a.kick > 0.1 ? 0 : v.wob), hr = hf ? turn + Math.PI : turn;
        const wart = art[w.art];
        let frame = 0;
        if (a.gun !== 'katana') frame = a.kick > 0.2 ? w.f + Math.min(w.fn - 1, Math.floor((1 - a.kick) / 0.8 * w.fn)) : charge > 0.02 ? w.c + Math.floor(charge * (w.cn - 1)) : Math.floor(T / 5 + i * 3) % 12;
        /* the cable to the hand runs over the box with it */
        if (reach) tether(v.cable, back ? endX : endX, endY, HX, HY, T, i, cab, cabA * 0.9);
        v.hand.set(wart, frame, HX, HY, hr, hf, 0.5, 0.5, gl, 0xffffff);
        for (let q = 0; q < 8; q++) {
          const o = v.rim[q], outer = q >= 4;
          o.visible = reach && dark < 0.5;
          if (!o.visible) continue;
          const d = outer ? 4 : 2, dx = (q & 3) === 0 ? d : (q & 3) === 1 ? -d : 0, dy = (q & 3) === 2 ? d : (q & 3) === 3 ? -d : 0;
          o.texture = wart.s[frame]; o.anchor.set(0.5); o.position.set(v.hand.base.x + dx, v.hand.base.y + dy); o.rotation = v.hand.base.rotation; o.scale.copyFrom(v.hand.base.scale);
          o.tint = outer ? w.ramp[(T >> 3) & 1 ? 2 : 3] : 0xede7de;
        }
        const cracked = d40 && i === 2;
        v.crack.visible = cracked;
        if (cracked) {
          v.crack.texture = crackTex; at(HX, HY, 24, 0, turn); v.crack.position.set(snap(ox), snap(oy)); v.crack.rotation = snapA(hr); v.crack.scale.set(hf ? -k : k, k); v.crack.tint = look.tint;
          if (ticks && T % 11 < 1) st2.parts.add('spark', ox, oy, { n: 4, v: 4, g: 0.2, tone: 'gold' });
          if ((T >> 2) % 9 === 0) fxInk.dia(ox, oy, 14, 0xf28a2e, 0.8);
        }
        v.upperInk.end(); v.foreInk.end(); v.cable.end();
        if (dark >= 0.5) continue;

        /* muzzle: charge, then the star */
        at(HX, HY, w.mx, hf ? -w.my : w.my, a.a);
        const mx = ox, my = oy, [c0, c1, c2, c3] = w.ramp;
        if (a.gun === 'katana') katana(v, a, w, HX, HY, side, T, ticks, k, st2);
        else {
          if (charge > 0.02) {
            const R = (30 + 46 * charge) * k;
            for (let q = 0; q < 12; q++) {
              const u = T * (0.035 + 0.02 * charge) + q / 12, f = u - Math.floor(u), an = q * 2.4 + Math.floor(u) * 1.7, d = R * (1 - f * f) + 6, e = d + 5 + f * 10;
              fxInk.line(mx + Math.cos(an) * e, my + Math.sin(an) * e, mx + Math.cos(an) * d, my + Math.sin(an) * d, 2, f > 0.6 ? c1 : c2, 0.35 + 0.65 * f);
            }
            const sz = snap((6 + 20 * charge) * k) + (charge > 0.9 && T & 2 ? 4 : 0);
            solid.dia(mx, my, sz * 2.1, c3, 0.45); solid.dia(mx, my, sz * 1.35, c2, 0.85); fxInk.dia(mx, my, sz * 0.8, c1); solid.dia(mx, my, sz * 0.4, c0);
            st2.light(mx, my, (40 + 70 * charge) * k, w.tone, charge);
          }
          if (a.kick > 0.55) {
            const big = a.kick > 0.82 ? 1 : 0.6, L = 46 * big * k;
            for (let q = 0; q < 8; q++) {
              const an = a.a + q * TAU / 8, l = q === 0 ? L * 1.15 : q % 2 ? L * 0.45 : L * 0.8, c = Math.cos(an), si = Math.sin(an);
              fxInk.line(mx, my, mx + c * l, my + si * l, q % 2 ? 2 : 6 * big, c2); fxInk.line(mx, my, mx + c * l * 0.55, my + si * l * 0.55, q % 2 ? 2 : 4, c0);
            }
            solid.dia(mx, my, 30 * big * k, c1); solid.dia(mx, my, 16 * big * k, c0);
          }
          if (a.kick > 0.15) st2.light(mx, my, 130 * k, w.tone, clamp(a.kick));
          if (charge > 0.6 || a.kick > 0.4) st2.heat(mx, my, 44 * k, Math.max(charge * 0.5, a.kick));
        }
        if (reach) st2.light(HX, HY, 70 * k, w.tone, 0.45);
      }

      /* ---------- body ---------- */
      const frame = laugh ? 36 + Math.floor(m.poseT / 5) % 12 : Math.floor(T / 5) % 12;
      const br = snapA(rot), bx = snap(CX), by = snap(CY);
      rimFrom(CX, CY, far, dark);
      look.flash = 0;
      trunk.set(art.body, frame, CX, CY, rot, false);
      for (const [o, part, tex] of hits) {
        o.visible = struck(part, T); if (!o.visible) continue;
        o.texture = tex(); o.anchor.set(0.5); o.position.set(bx, by); o.rotation = br; o.scale.set(k);
      }
      for (let q = 0; q < 4; q++) {
        const o = darkRim[q]; o.visible = dark > 0.15; if (!o.visible) continue;
        o.texture = art.body.s[frame]; o.anchor.set(0.5); o.position.set(bx + (q === 0 ? 2 : q === 1 ? -2 : 0), by + (q === 2 ? 2 : q === 3 ? -2 : 0)); o.rotation = br; o.scale.set(k); o.tint = 0x5b46a8; o.alpha = clamp(dark * 2);
      }
      scar.visible = d70;
      if (d70) { scar.texture = scars[d40 ? 1 : 0]; scar.anchor.set(0.5); scar.position.set(bx, by); scar.rotation = br; scar.scale.set(k); scar.tint = mix(0xffffff, 0x000000, clamp(dark * 1.6)); }
      /* the RGB lights: a scrolling band gradient, taken over by whichever weapon is working */
      const charging = m.pose === 'charge', speed = active || charging ? 4 : 14, malf = un > 0.2;
      for (let q = 0; q < BANDS; q++) {
        const o = bands[q], h = Math.ceil(BODY_H / BANDS);
        o.visible = dark < 0.5 && !flick;
        o.texture = bandTex[q]; o.anchor.set(0.5, (BODY_H / 2 - q * h) / bandTex[q].frame.height); o.position.set(bx, by); o.rotation = br; o.scale.set(k);
        const step = Math.floor(T / speed) - q;
        o.tint = malf ? (((T / 12) | 0) + q) & 1 ? 0xff4040 : 0x40ffff : active ? active.ramp[[1, 1, 2, 3, 2][((step % 5) + 5) % 5]] : CYCLE[(((Math.floor(step / 3)) % 6) + 6) % 6];
        o.alpha = (active || malf ? 0.9 : charging ? 0.8 : 0.45) * (1 - dark * 2);
      }
      /* the core eye */
      at(CX, CY, 0, 22, rot); const ex = ox, ey = oy;
      const ramp = active ? active.ramp : VIOLET, beat = (Math.floor(T / (charging || power > 0.3 ? 4 : 16)) & 1) * 4;
      if (dark < 0.5 && !flick) {
        if (power > 0.05 || charging) { coreInk.dia(ex, ey, (46 + beat) * k, ramp[3], 0.5); coreInk.dia(ex, ey, (26 + beat) * k, ramp[2], 0.6); }
        coreInk.block(ex, ey, 6 * k, ramp[0]);
        st2.light(ex, ey, (80 + 60 * power) * k, active ? active.tone : 'violet', 0.35 + 0.5 * power);
      }
      skull.visible = dark > 0.5;
      if (skull.visible) { skull.texture = art.skull.f[0]; skull.anchor.set(0.5); skull.position.set(bx, by); skull.rotation = br; skull.scale.set(k); skull.alpha = clamp((dark - 0.5) * 2); }

      /* ---------- hurt machine ---------- */
      if (ticks && dark < 0.5) {
        if (d70 && T % 23 === 0) { at(CX, CY, noise(T, 4) * 80, noise(T, 5) * 80, rot); st2.parts.add('spark', ox, oy, { n: d40 ? 7 : 4, v: 5, g: 0.25, tone: 'gold' }); }
        if (d40 && T % 5 === 0) { at(CX, CY, 100 + noise(T, 6) * 14, -84, rot); st2.parts.add('smoke', ox, oy, { n: 1, a: -1.57, spread: 0.7, v: 1.6, life: 50 }); }
        if (un > 0 && T % 4 === 0) { at(CX, CY, noise(T, 7) * 100, noise(T, 8) * 110, rot); st2.parts.add(T % 8 ? 'smoke' : 'spark', ox, oy, { n: 1 + Math.round(un * 3), a: -1.57, v: 2 + un * 3, life: 30 }); }
      }
      if (d40 && dark < 0.5 && (T >> 1) % 23 < 3) arc(fxInk, CX, CY, T, 11);
      if (un > 0.1) for (let q = 0; q < Math.ceil(un * 3); q++) if (noise(T >> 1, q + 20) > 0.1) arc(fxInk, CX, CY, T, q * 13);
      /* muzzle and hand arcs for a tesla cannon at work */
      for (const a of m.arms) if (a.on && a.gun === 'tesla' && a.charge > 0.25 && dark < 0.5 && (T >> 1) & 1) bolt(fxInk, a.x, a.y, CX, CY + 22 * k, a.charge * 0.35, T, a.charge > 0.8 ? 0xd8ffff : 0x1c7a94);

      fxInk.end(); solid.end(); coreInk.end();
    },
    hide() { root.visible = lift.visible = fx.visible = false; },
    release() { root.destroy({ children: true }); lift.destroy({ children: true }); fx.destroy({ children: true }); }
  };

  /** the energy blade: a curved stepped-ramp edge and, while it swings, the ribbon it leaves */
  function katana(v: ArmView, a: Arm, w: Wpn, x: number, y: number, side: number, T: number, ticks: number, k: number, st2: Stage): void {
    for (let q = 0; q < ticks; q++) { v.trail.copyWithin(3, 0, (TRAIL - 1) * 3); v.trail[0] = x; v.trail[1] = y; v.trail[2] = a.a; v.trailN = a.swing >= 0 ? Math.min(TRAIL, v.trailN + 1) : 0; }
    if (v.blade <= 0) return;
    const [c0, c1, c2, c3] = w.ramp, len = BLADE * v.blade * k;
    /* blade point u of the way out, for a hand at (hx,hy) aiming an */
    const point = (hx: number, hy: number, an: number, u: number) => {
      const c = Math.cos(an), s = Math.sin(an), o = -side * BEND * v.blade * u * u * k;
      ox = hx + c * (w.mx * k + len * u) - s * o; oy = hy + s * (w.mx * k + len * u) + c * o;
    };
    /* ribbon: a thin crescent behind the tip, narrowing as it ages */
    for (let q = 0; q + 1 < v.trailN; q++) {
      const i = q * 3, j = i + 3;
      let da = v.trail[j + 2] - v.trail[i + 2]; da -= Math.round(da / TAU) * TAU;
      if (Math.abs(da) < 0.02) continue;
      const n = Math.max(1, Math.ceil(Math.abs(da) / 0.16)), age = q / (TRAIL - 1);
      const P = (f: number, u: number) => point(v.trail[i] + (v.trail[j] - v.trail[i]) * f, v.trail[i + 1] + (v.trail[j + 1] - v.trail[i + 1]) * f, v.trail[i + 2] + da * f, u);
      for (let e = 0; e < n; e++) {
        const f0 = e / n, f1 = (e + 1) / n, in0 = 0.66 + 0.34 * (q + f0) / (TRAIL - 1), in1 = 0.66 + 0.34 * (q + f1) / (TRAIL - 1);
        P(f0, in0); const ax = ox, ay = oy; P(f0, 1); const bx = ox, by = oy; P(f1, 1); const cx = ox, cy = oy; P(f1, in1);
        ribbon.poly([ax, ay, bx, by, cx, cy, ox, oy]).fill({ color: age < 0.2 ? c2 : c3, alpha: Math.ceil((1 - age) * 4) / 6 });
        if (age < 0.5) fxInk.line(bx, by, cx, cy, 4, age < 0.2 ? c0 : c1, 1 - age);
      }
    }
    const N = 9;
    let px = 0, py = 0;
    point(x, y, a.a, 0); px = ox; py = oy;
    for (let q = 1; q <= N; q++) {
      const u = q / N; point(x, y, a.a, u);
      const t = q === N ? 0.45 : q === N - 1 ? 0.75 : 1, j = noise(T >> 1, q) * 2;
      solid.line(px, py, ox, oy, snap(22 * t * k) + j * 2, c3, 0.6); solid.line(px, py, ox, oy, snap(13 * t * k) + 1, c2); fxInk.line(px, py, ox, oy, 6 * t * k, c1, 0.8); solid.line(px, py, ox, oy, Math.max(2, snap(5 * t * k)), c0);
      px = ox; py = oy;
    }
    fxInk.dia(px, py, 12 * k, c0);
    point(x, y, a.a, 0); solid.dia(ox, oy, 22 * k, c2); solid.dia(ox, oy, 11 * k, c0);
    point(x, y, a.a, 0.3); st2.light(ox, oy, 80 * k, w.tone, 0.6 * v.blade);
    point(x, y, a.a, 0.75); st2.light(ox, oy, 90 * k, w.tone, 0.7 * v.blade);
    /* its light on the arm */
    fxInk.dia(x, y, 56 * k, c3, 0.3 * v.blade);
  }
}

/** the magnetic connection: a dim band and a thin line that will not hold still */
function tether(ink: Ink, x0: number, y0: number, x1: number, y1: number, T: number, seed: number, ramp: Ramp, al: number): void {
  if (al <= 0.02) return;
  const d = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / d * look.k, ny = (x1 - x0) / d * look.k;
  let px = x0, py = y0;
  for (let q = 1; q <= 7; q++) {
    const u = q / 7, j = q < 7 ? noise(T >> 1, seed * 8 + q) * 5 : 0, x = x0 + (x1 - x0) * u + nx * j, y = y0 + (y1 - y0) * u + ny * j;
    ink.line(px, py, x, y, 10 * look.k, ramp[2], 0.26 * al);
    ink.line(px, py, x, y, 2, noise(T >> 2, seed + q) > 0.45 ? ramp[0] : ramp[1], al * 0.9);
    /* a bead of charge running down the cable */
    if (q === ((T >> 2) + seed) % 9) ink.block(x, y, 6 * look.k, ramp[0], al);
    px = x; py = y;
  }
}
/** jagged line a to b, share of the way */
function bolt(ink: Ink, x0: number, y0: number, x1: number, y1: number, share: number, T: number, col: number): void {
  const dx = (x1 - x0) * share, dy = (y1 - y0) * share;
  let px = x0, py = y0;
  for (let q = 1; q <= 5; q++) { const x = x0 + dx * q / 5 + noise(T, q) * 14, y = y0 + dy * q / 5 + noise(T, q + 40) * 14; ink.line(px, py, x, y, 2, col); px = x; py = y; }
}
/** a short electric crawl somewhere on the hull */
function arc(ink: Ink, cx: number, cy: number, T: number, seed: number): void {
  let px = cx + noise(T >> 3, seed) * 90 * look.k, py = cy + noise(T >> 3, seed + 1) * 90 * look.k;
  for (let q = 1; q <= 4; q++) { const x = px + noise(T >> 1, seed + q * 3) * 18, y = py + noise(T >> 1, seed + q * 3 + 1) * 18; ink.line(px, py, x, y, 2, q & 1 ? 0xd8ffff : 0x3bd0e2); px = x; py = y; }
}
