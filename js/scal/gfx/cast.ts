/* Calamitas cast renderer: brothers, Sepulcher, hearts, seekers, portals, worm crack, deaths and particles.
   Uses exact 1/2 art-pixel sheets and 64-direction baked sprites; zero Graphics per frame, pooled sprites & quads. */
import { Container, Sprite, type Texture } from 'pixi.js';
import { quad, quadSrc, type Quad } from '../../exo/gfx/post.ts';
import { createCastTex, dirIdx, type CastTex, type SheetFrames } from './cast-tex.ts';
import { RAMP, type Bead, type Cast, type Ev, type Frame, type Layers } from './types.ts';

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;

const PORTAL_FRAG = `
uniform float uK, uTime;
uniform vec3 uColA, uColB, uColC;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main(){
  vec2 p = floor(vUV * 128.0) + 0.5;
  vec2 d = (p - 64.0) / 56.0;
  float r = length(d);
  float a = atan(d.y, d.x);
  float open = smoothstep(0.0, 0.22, uK) * (1.0 - smoothstep(0.72, 1.0, uK));
  if (open <= 0.01) discard;
  float swirl = a + r * 3.2 - uTime * 1.35;
  float n = vnoise(vec2(swirl * 1.6, r * 4.5 - uTime * 1.8));
  float n2 = vnoise(vec2(a * 4.0 - uTime * 1.4, r * 6.5));
  float torn = (n * 0.65 + n2 * 0.35 - 0.5) * 0.24;
  float rr = r / max(0.08, open);
  float edge = rr + torn;
  float b4 = bayer(p);
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  if (edge < 0.74) {
    /* Black void disc with a faint slow swirl near the rim */
    float sband = smoothstep(0.38, 0.74, edge) * vnoise(vec2(swirl * 2.2, r * 3.0));
    col = sband > 0.62 + (b4 - 0.5) * 0.22 ? uColA * 0.65 : vec3(0.01, 0.0, 0.015);
    alpha = 0.96;
  } else if (edge < 0.95) {
    /* Torn rim of steps 3 to 5 */
    float band = (edge - 0.74) / 0.21;
    if (band < 0.36 + (b4 - 0.5) * 0.25) col = uColA;
    else if (band < 0.72 + (b4 - 0.5) * 0.22) col = uColB;
    else col = uColC;
    alpha = 0.94;
  } else if (edge < 1.1) {
    float wisp = 1.0 - (edge - 0.95) / 0.15;
    if (wisp > b4) { col = uColA; alpha = 0.65; }
    else discard;
  } else {
    discard;
  }
  frag = vec4(col * alpha, alpha);
}`;

const CRACK_FRAG = `
uniform float uK, uTime;
uniform vec3 uCore, uMid, uDark;
void main(){
  vec2 p = floor(vUV * vec2(64.0, 160.0)) + 0.5;
  vec2 uv = p / vec2(64.0, 160.0);
  float open = smoothstep(0.0, 0.18, uK) * (1.0 - smoothstep(0.62, 1.0, uK));
  if (open <= 0.01) discard;
  float y = uv.y * 2.0 - 1.0;
  float taper = max(0.0, 1.0 - y * y * 1.15);
  float jag = sin(uv.y * 22.0 + floor(uTime * 18.0)) * 0.06 + sin(uv.y * 47.0 - uTime * 8.0) * 0.035;
  float dx = abs((uv.x - 0.5) + jag);
  float w = (0.04 + 0.28 * open) * taper;
  float b4 = bayer(p);
  if (dx > w * 1.65) discard;
  vec3 col;
  float a = 0.96;
  if (dx < w * 0.35) col = uCore;
  else if (dx < w * 0.85) col = uMid;
  else if (dx < w * 1.25 + (b4 - 0.5) * 0.06) col = uDark;
  else if (1.0 - (dx - w * 1.25) / max(0.01, w * 0.4) > b4) { col = uDark * 0.6; a = 0.7; }
  else discard;
  frag = vec4(col * a, a);
}`;
export const SRC = [quadSrc('scalPortal', PORTAL_FRAG), quadSrc('scalCrack', CRACK_FRAG)];

function v3(hex: number): number[] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function setV3(a: Float32Array, hex: number): void {
  a[0] = ((hex >> 16) & 255) / 255;
  a[1] = ((hex >> 8) & 255) / 255;
  a[2] = (hex & 255) / 255;
}

class Pool {
  private list: Sprite[] = [];
  private used = 0;
  readonly root: Container;
  private tex: Texture;
  private isAdd: boolean;
  constructor(parent: Container, tex: Texture, isAdd = false) {
    this.tex = tex;
    this.isAdd = isAdd;
    this.root = new Container();
    if (isAdd) this.root.blendMode = 'add';
    parent.addChild(this.root);
  }
  reset(): void { this.used = 0; }
  get(t: Texture, x: number, y: number, tint = 0xffffff, alpha = 1, sx = 1, sy = 1, ax = 0.5, ay = 0.5, rot = 0): Sprite {
    let s = this.list[this.used];
    if (!s) {
      s = new Sprite(t || this.tex);
      if (this.isAdd) s.blendMode = 'add';
      this.list.push(s);
      this.root.addChild(s);
    }
    if (s.texture !== t) s.texture = t;
    s.anchor.set(ax, ay);
    s.position.set(Math.round(x), Math.round(y));
    s.scale.set(sx, sy);
    s.rotation = rot;
    s.tint = tint;
    s.alpha = alpha;
    s.visible = true;
    this.used++;
    return s;
  }
  hideRest(): void {
    for (let i = this.used; i < this.list.length; i++) this.list[i].visible = false;
  }
  release(): void { this.root.destroy({ children: true }); }
}

interface Pt { x: number; y: number; vx: number; vy: number; life: number; max: number; sz: number; col: number; glow: boolean; bone?: boolean; grav: number; }
interface TrailPt { x: number; y: number; frame: number; face: number; }
interface PortalSlot { x: number; y: number; t: number; max: number; kind: 'portal' | 'crack'; colIdx: number; bornT: number; }
interface BroDeath { x: number; y: number; kind: 'fist' | 'blade'; frame: number; face: number; t: number; max: number; bornT: number; }
interface WormDeath { t: number; max: number; next: number; beads: Bead[]; bornT: number; }

/* SepulcherArm.cs: the arm reels back fast, reaches out slowly. Ticks into the stroke -> its angle */
const REEL = 1.32 / 0.066, STROKE = REEL + 1.32 / 0.029;
const stroke = (t: number): number => { const k = ((t % STROKE) + STROKE) % STROKE; return k < REEL ? 0.77 - k * 0.066 : -0.55 + (k - REEL) * 0.029; };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
interface LostSoul { x: number; y: number; vx: number; vy: number; t: number; max: number; phase: number; bornT: number; }

const MAX_PTS = 240;
const MAX_PORTALS = 6;
const MAX_BRO_DEATH = 4;
const MAX_SOULS = 16;

export function makeCast(): Cast {
  const tex: CastTex = createCastTex();
  let attached = false;
  let f: Frame | null = null;
  let pFloor: Pool, pBody: Pool, pLight: Pool, pFront: Pool;
  let portalQuads: Quad[] = [];
  let crackQuads: Quad[] = [];
  let portalLayer: Container | null = null;

  const broTrails = new Map<number, TrailPt[]>();
  const broLast = new Map<number, { kind: 'fist' | 'blade'; x: number; y: number; frame: number; face: number }>();
  /* the worm as it is drawn, head first: the fight's beads with the corners rounded off, a slither and turns that take time */
  const wormTrail: Bead[][] = [];
  let lastWorm: Bead[] | null = null;
  const seekerBuf: { x: number; y: number; rot: number }[] = [];
  let lastSeeker: { x: number; y: number }[] = [];

  const portals: PortalSlot[] = [];
  const broDeaths: BroDeath[] = [];
  const wormDeaths: WormDeath[] = [];
  const souls: LostSoul[] = [];
  const pts: Pt[] = [];
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  function spawnPt(x: number, y: number, vx: number, vy: number, life: number, sz: number, col: number, glow: boolean, grav = 0, bone = false): void {
    if (pts.length >= MAX_PTS) pts.shift();
    pts.push({ x, y, vx, vy, life, max: life, sz, col, glow, grav, bone });
  }

  function ensure(L: Layers): void {
    if (attached) return;
    attached = true;
    pFloor = new Pool(L.floor, tex.px);
    pBody = new Pool(L.body, tex.px);
    pLight = new Pool(L.light, tex.px, true);
    pFront = new Pool(L.front, tex.px);
    portalLayer = new Container();
    L.floor.addChild(portalLayer);
    for (let i = 0; i < 4; i++) {
      const q = quad('scalPortal', PORTAL_FRAG, {
        uK: { value: 0, type: 'f32' },
        uTime: { value: 0, type: 'f32' },
        uColA: { value: new Float32Array(v3(RAMP.blood[1])), type: 'vec3<f32>' },
        uColB: { value: new Float32Array(v3(RAMP.blood[4])), type: 'vec3<f32>' },
        uColC: { value: new Float32Array(v3(RAMP.blood[6])), type: 'vec3<f32>' }
      });
      q.view.visible = false;
      portalLayer.addChild(q.view);
      portalQuads.push(q);
    }
    for (let i = 0; i < 2; i++) {
      const q = quad('scalCrack', CRACK_FRAG, {
        uK: { value: 0, type: 'f32' },
        uTime: { value: 0, type: 'f32' },
        uCore: { value: new Float32Array(v3(RAMP.blood[7])), type: 'vec3<f32>' },
        uMid: { value: new Float32Array(v3(RAMP.blood[5])), type: 'vec3<f32>' },
        uDark: { value: new Float32Array(v3(RAMP.blood[2])), type: 'vec3<f32>' }
      });
      q.view.visible = false;
      portalLayer.addChild(q.view);
      crackQuads.push(q);
    }
  }

  function stepFX(fr: Frame): void {
    const dt = fr.still ? 0 : fr.ticks;
    for (let i = portals.length - 1; i >= 0; i--) {
      const p = portals[i];
      if (p.bornT < 0) p.bornT = fr.t;
      p.t = fr.still ? p.t : (fr.t - p.bornT) * 60;
      if (!fr.still && p.kind === 'portal' && p.t % 2 < 1 && p.t < p.max - 8) {
        const a = rnd() * TAU, rad = 42 + rnd() * 20;
        spawnPt(p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad, -Math.cos(a) * 1.4, -Math.sin(a) * 1.4, 18, 2, p.colIdx ? RAMP.shade[5] : RAMP.ember[5], true);
      }
      if (p.t >= p.max || p.t < -2) portals.splice(i, 1);
    }
    for (let i = broDeaths.length - 1; i >= 0; i--) {
      const d = broDeaths[i];
      if (d.bornT < 0) d.bornT = fr.t;
      d.t = fr.still ? d.t : (fr.t - d.bornT) * 60;
      const ramp = d.kind === 'fist' ? RAMP.ember : RAMP.shade;
      if (!fr.still && d.t > 6 && rnd() < 0.75) {
        const spread = (d.t - 6) * 0.6;
        spawnPt(d.x + (rnd() - 0.5) * (40 + spread * 2), d.y + (rnd() - 0.5) * 60, (rnd() - 0.5) * 0.8, -1.2 - rnd() * 1.6, 26 + rnd() * 18, rnd() < 0.4 ? 2 : 1, rnd() < 0.5 ? ramp[5] : ramp[2], rnd() < 0.45, -0.02);
      }
      if (d.t >= d.max || d.t < -2) broDeaths.splice(i, 1);
    }
    for (let i = wormDeaths.length - 1; i >= 0; i--) {
      const w = wormDeaths[i];
      if (w.bornT < 0) w.bornT = fr.t;
      w.t = fr.still ? w.t : (fr.t - w.bornT) * 60;
      while (w.next >= 0 && w.t >= (w.beads.length - 1 - w.next) * 4.5) {
        const b = w.beads[w.next];
        for (let k = 0; k < 5; k++) {
          const a = rnd() * TAU, sp = 1.4 + rnd() * 2.4;
          spawnPt(b.x, b.y, Math.cos(a) * sp, Math.sin(a) * sp - 0.6, 26 + rnd() * 16, 1, RAMP.blood[7], false, 0.14, true);
        }
        for (let k = 0; k < 3; k++) {
          const a = rnd() * TAU, sp = 0.8 + rnd() * 1.8;
          spawnPt(b.x, b.y, Math.cos(a) * sp, Math.sin(a) * sp - 0.5, 18 + rnd() * 12, 2, RAMP.ember[5], true, -0.02);
        }
        w.next--;
      }
      if ((w.next < 0 && w.t > w.max) || w.t < -2) wormDeaths.splice(i, 1);
    }
    for (let i = souls.length - 1; i >= 0; i--) {
      const s = souls[i];
      if (s.bornT < 0) s.bornT = fr.t;
      s.t = fr.still ? s.t : (fr.t - s.bornT) * 60;
      s.x += (s.vx + Math.sin(fr.t * 5 + s.phase) * 0.45) * dt;
      s.y += s.vy * dt;
      if (!fr.still && rnd() < 0.35) spawnPt(s.x, s.y + 4, (rnd() - 0.5) * 0.3, 0.2, 16, 1, RAMP.shade[6], true);
      if (s.t >= s.max || s.t < -2) souls.splice(i, 1);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      p.life -= dt;
      if (p.life <= 0) { pts.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
  }

  function frameOf(sheet: SheetFrames, idx: number): Texture {
    const n = sheet.frames.length;
    return sheet.frames[((idx % n) + n) % n];
  }

  /** Single rotated sprite bar from (x0,y0) to (x1,y1) — zero per-segment dot spam. */
  function drawBar(pool: Pool, x0: number, y0: number, x1: number, y1: number, thick: number, col: number, alpha: number): void {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 1) return;
    pool.get(tex.px, x0, y0, col, alpha, len * 0.5, thick * 0.5, 0, 0.5, Math.atan2(dy, dx));
  }

  /** it comes out of the wall: gone 40 px past the box */
  function seen(x: number, y: number): number {
    const b = f!.box, d = Math.max(b.x - x, x - b.x - b.w, b.y - y, y - b.y - b.h, 0);
    return Math.max(0, 1 - d / 40);
  }
  function wormPiece(ch: Bead[], j: number, tint = 0xffffff, alpha = 1): void {
    const rf = j === 0 ? tex.sepHead : j === ch.length - 1 ? tex.sepTail : j % 4 === 0 ? tex.sepBodyAlt : tex.sepBody;
    alpha *= seen(ch[j].x, ch[j].y);
    if (rf && alpha > 0) pBody.get(rf.dirs[0][dirIdx(ch[j].rot)], ch[j].x, ch[j].y, tint, alpha);
  }

  function chainOf(head: Bead, beads: readonly Bead[]): Bead[] {
    const ch: Bead[] = [head, ...beads].map((b) => ({ x: b.x, y: b.y, rot: b.rot })), n = ch.length, still = f!.still;
    for (let pass = 0; pass < 2; pass++) {
      let px = ch[0].x, py = ch[0].y;
      for (let i = 1; i < n - 1; i++) {
        const b = ch[i], x = b.x, y = b.y;
        b.x = (px + 2 * x + ch[i + 1].x) / 4; b.y = (py + 2 * y + ch[i + 1].y) / 4; px = x; py = y;
      }
    }
    if (!still) {
      const src = ch.map((b) => [b.x, b.y]);
      for (let i = 1; i < n; i++) {
        const a = src[i - 1], c = src[Math.min(n - 1, i + 1)], dx = a[0] - c[0], dy = a[1] - c[1], d = Math.hypot(dx, dy) || 1, k = Math.sin(i * 0.85 - f!.t * 6) * 4 * Math.min(1, i / 3);
        ch[i].x -= dy / d * k; ch[i].y += dx / d * k;
      }
    }
    const old = lastWorm && lastWorm.length === n ? lastWorm : null, ease = 1 - Math.pow(0.78, f!.ticks);
    for (let i = 0; i < n; i++) {
      const a = ch[Math.max(0, i - 1)], c = ch[Math.min(n - 1, i + 1)], to = Math.atan2(a.y - c.y, a.x - c.x) + HALF_PI;
      ch[i].rot = old ? old[i].rot + wrap(to - old[i].rot) * ease : to;
    }
    return ch;
  }

  /** two bones and a hand, reaching ahead. side 1 = her right */
  function wormArm(b: Bead, side: 1 | -1, r: number): void {
    const a = seen(b.x, b.y);
    if (!a || !tex.sepArm || !tex.sepFore || !tex.sepHand) return;
    const ax = Math.cos(b.rot - HALF_PI), ay = Math.sin(b.rot - HALF_PI), ox = Math.cos(b.rot) * side, oy = Math.sin(b.rot) * side;
    const a0 = -0.059 + 1.7 * r, c0 = Math.cos(a0), s0 = Math.sin(a0), ux = ox * c0 - ax * s0, uy = oy * c0 - ay * s0;
    const k = Math.max(0, Math.min(1, (r + 0.51) / 0.45)), out = (200 - 182 * k) * 1.35, far = (284 + 396 * k) * 1.35, cr = Math.cos(r), sr = Math.sin(r);
    let vx = (ax * cr + ox * sr) * far + (ox * cr - ax * sr) * out - ux * 92, vy = (ay * cr + oy * sr) * far + (oy * cr - ay * sr) * out - uy * 92;
    const d = Math.hypot(vx, vy) || 1; vx /= d; vy /= d;
    const sx = b.x + ox * 11, sy = b.y + oy * 11, ex = sx + ux * 26, ey = sy + uy * 26, hx = ex + vx * 27, hy = ey + vy * 27, low = Math.atan2(vy, vx) - HALF_PI;
    /* the upper bone's sheet has its far end up; the lower bone, bracelet at the wrist, and the hand have it down */
    pBody.get(tex.sepFore.dirs[0][dirIdx(Math.atan2(uy, ux) + HALF_PI)], (sx + ex) / 2, (sy + ey) / 2, 0xffffff, a);
    pBody.get(tex.sepHand.dirs[0][dirIdx(low * side)], hx + vx * 9, hy + vy * 9, 0xffffff, a, side);
    pBody.get(tex.sepArm.dirs[0][dirIdx(low)], (ex + hx) / 2, (ey + hy) / 2, 0xffffff, a);
  }

  function drawOneShots(): void {
    const fr = f!;
    let pq = 0, cq = 0;
    for (let i = 0; i < portals.length; i++) {
      const p = portals[i], k = Math.min(1, p.t / p.max);
      if (p.kind === 'portal' && pq < portalQuads.length) {
        const q = portalQuads[pq++];
        const ramp = p.colIdx ? RAMP.shade : RAMP.ember;
        setV3(q.u.uColA, ramp[3]); setV3(q.u.uColB, ramp[4]); setV3(q.u.uColC, ramp[5]);
        q.u.uK = k; q.u.uTime = fr.t;
        const sz = 128;
        q.rect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
        q.view.visible = true;
        if (!fr.calm) pLight.get(tex.ring, p.x, p.y, ramp[5], Math.sin(k * Math.PI) * 0.25, 1.8, 1.8);
      } else if (p.kind === 'crack' && cq < crackQuads.length) {
        const q = crackQuads[cq++];
        q.u.uK = k; q.u.uTime = fr.t;
        q.rect(Math.round(p.x - 32), Math.round(p.y - 80), 64, 160);
        q.view.visible = true;
        if (!fr.calm) pLight.get(tex.px, p.x, p.y, RAMP.blood[6], Math.sin(k * Math.PI) * 0.45, 5, 42);
      }
    }
    for (; pq < portalQuads.length; pq++) portalQuads[pq].view.visible = false;
    for (; cq < crackQuads.length; cq++) crackQuads[cq].view.visible = false;

    for (let i = 0; i < broDeaths.length; i++) {
      const d = broDeaths[i], k = Math.min(1, d.t / d.max);
      const ws = d.kind === 'fist' ? tex.cataWhite : tex.katWhite;
      const ramp = d.kind === 'fist' ? RAMP.ember : RAMP.shade;
      if (!ws) continue;
      const wt = frameOf(ws, d.frame);
      const split = k < 0.14 ? 0 : (k - 0.14) * 34;
      const rise = k < 0.14 ? 0 : (k - 0.14) * 24;
      const alpha = Math.max(0, 1 - k * 1.15);
      const col = k < 0.18 ? RAMP.blood[7] : ramp[5];
      pBody.get(wt, d.x - split, d.y - rise, col, alpha, d.face, 1);
      pBody.get(wt, d.x + split, d.y - rise, col, alpha * 0.85, d.face, 1);
      if (k < 0.25 && !fr.calm) {
        pLight.get(wt, d.x, d.y, RAMP.blood[7], (1 - k * 4) * 0.6, d.face, 1);
        drawBar(pLight, d.x, d.y - 52, d.x, d.y + 52, 2, RAMP.blood[7], (1 - k * 4) * 0.95);
      }
    }

    for (let i = 0; i < wormDeaths.length; i++) {
      const w = wormDeaths[i];
      for (let j = 0; j <= w.next; j++) {
        wormPiece(w.beads, j, RAMP.blood[5], 0.9);
      }
    }

    for (let i = 0; i < souls.length; i++) {
      const s = souls[i], k = s.t / s.max;
      const a = Math.max(0, 1 - k * k);
      pFront.get(tex.soul, s.x, s.y, RAMP.blood[7], a, 1, 1);
      pLight.get(tex.px, s.x, s.y - 2, RAMP.shade[6], a * 0.55, 2.5, 2.5);
    }

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], k = p.life / p.max;
      const alpha = k > 0.3 ? 1 : k / 0.3;
      if (p.bone) {
        pFront.get(tex.bone, p.x, p.y, p.col, alpha, 1, 1);
      } else {
        const pool = p.glow ? pLight : pFront;
        pool.get(tex.px, p.x, p.y, p.col, alpha, p.sz * 0.5, p.sz * 0.5);
      }
    }
  }

  return {
    begin(fr: Frame, L: Layers) {
      f = fr;
      ensure(L);
      pFloor.reset(); pBody.reset(); pLight.reset(); pFront.reset();
      seekerBuf.length = 0;
      stepFX(fr);
    },

    end() {
      if (!f) return;
      /* Thin orbit of runes joining active seekers */
      if (seekerBuf.length >= 2) {
        let cx = 0, cy = 0, avgR = 0;
        for (let i = 0; i < seekerBuf.length; i++) { cx += seekerBuf[i].x; cy += seekerBuf[i].y; }
        cx /= seekerBuf.length; cy /= seekerBuf.length;
        for (let i = 0; i < seekerBuf.length; i++) avgR += Math.hypot(seekerBuf[i].x - cx, seekerBuf[i].y - cy);
        avgR /= seekerBuf.length;
        if (avgR > 24 && avgR < 320) {
          const steps = 40;
          const spin = f.still ? 0 : f.t * 0.45;
          for (let i = 0; i < steps; i++) {
            const a = (i / steps) * TAU + spin;
            const rx = cx + Math.cos(a) * avgR, ry = cy + Math.sin(a) * avgR;
            const rune = i % 4 === 0;
            pFloor.get(tex.px, rx, ry, rune ? RAMP.blood[6] : RAMP.blood[4], rune ? 0.95 : 0.65, rune ? 1.5 : 0.5, rune ? 0.5 : 0.5, 0.5, 0.5, rune ? a + HALF_PI : 0);
            if (rune && !f.calm) pLight.get(tex.px, rx, ry, RAMP.blood[5], 0.55, 1, 1);
          }
        }
        lastSeeker = seekerBuf.map((s) => ({ x: s.x, y: s.y }));
      }
      drawOneShots();
      pFloor.hideRest(); pBody.hideRest(); pLight.hideRest(); pFront.hideRest();
    },

    bro(b) {
      if (!f || !tex.ready) return;
      const isFist = b.kind === 'fist';
      const bodyS = isFist ? tex.cata : tex.kat;
      const glowS = isFist ? tex.cataGlow : tex.katGlow;
      const rimS = isFist ? tex.cataRim : tex.katRim;
      const whiteS = isFist ? tex.cataWhite : tex.katWhite;
      const ramp = isFist ? RAMP.ember : RAMP.shade;
      if (!bodyS) return;

      broLast.set(b.id, { kind: b.kind, x: b.x, y: b.y, frame: b.frame, face: b.face });
      const speed = Math.hypot(b.vx, b.vy);
      let tr = broTrails.get(b.id);
      if (!tr) { tr = []; broTrails.set(b.id, tr); }
      const last = tr[tr.length - 1];
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= 4) {
        tr.push({ x: b.x, y: b.y, frame: b.frame, face: b.face });
        if (tr.length > 5) tr.shift();
      }

      /* 4 afterimages while moving fast or dashing */
      if (speed > 60 || b.dash) {
        const count = Math.min(4, tr.length - 1);
        for (let i = 0; i < count; i++) {
          const g = tr[tr.length - 2 - i];
          const alpha = [0.42, 0.3, 0.2, 0.12][i];
          const bt = frameOf(bodyS, g.frame);
          pBody.get(bt, g.x, g.y, ramp[5], alpha, g.face, 1);
          if (glowS && !f.calm) pLight.get(frameOf(glowS, g.frame), g.x, g.y, ramp[6], alpha * 0.5, g.face, 1);
        }
      }

      /* Burning wake on dash */
      if (b.dash && !f.still) {
        for (let k = 0; k < 2; k++) {
          spawnPt(
            b.x - b.vx * 0.015 + (rnd() - 0.5) * 28,
            b.y - b.vy * 0.015 + (rnd() - 0.5) * 38,
            -b.vx * 0.02 + (rnd() - 0.5) * 0.6,
            -0.8 - rnd() * 1.1,
            18 + rnd() * 14,
            rnd() < 0.5 ? 2 : 1,
            rnd() < 0.5 ? ramp[6] : ramp[4],
            true,
            -0.02
          );
        }
      }

      /* Flame mantle when enraged */
      if (b.mad) {
        const pulse = f.still ? 0.35 : 0.25 + 0.15 * Math.sin(f.t * 14 + b.id);
        if (rimS && !f.calm) {
          const rt = frameOf(rimS, b.frame);
          pBody.get(rt, b.x - 1, b.y, ramp[5], pulse + 0.3, b.face, 1);
          pLight.get(rt, b.x + 1, b.y - 1, ramp[6], pulse, b.face, 1);
        }
        if (!f.still && rnd() < 0.65) {
          spawnPt(b.x + (rnd() - 0.5) * 44, b.y + 18 + rnd() * 16, (rnd() - 0.5) * 0.5, -1.6 - rnd() * 1.5, 22 + rnd() * 14, rnd() < 0.4 ? 2 : 1, rnd() < 0.4 ? ramp[7] : ramp[5], true, -0.02);
        }
      }

      /* 1px rim of his own fire (Cataclysm ember, Catastrophe shade) */
      if (rimS) pBody.get(frameOf(rimS, b.frame), b.x, b.y, 0xffffff, 0.95, b.face, 1);
      /* Main body at exact 1/2 scale */
      pBody.get(frameOf(bodyS, b.frame), b.x, b.y, 0xffffff, 1, b.face, 1);
      /* Glow mask on additive light layer */
      if (glowS && !f.calm) pLight.get(frameOf(glowS, b.frame), b.x, b.y, 0xffffff, 0.85, b.face, 1);

      /* Windup gathers fire at the fist or along the blade's edge */
      if (b.wind > 0) {
        const w = Math.min(1, b.wind);
        if (isFist) {
          const fx = b.x + b.face * 26, fy = b.y + 4;
          pLight.get(tex.ring, fx, fy, ramp[6], 0.35 + 0.55 * w, 0.5 + w * 0.5, 0.5 + w * 0.5);
          pLight.get(tex.star, fx, fy, ramp[7], 0.55 + 0.45 * w, 1 + w * 0.5, 1 + w * 0.5);
          if (!f.still && rnd() < 0.8) {
            const a = rnd() * TAU, rad = 18 + rnd() * 18;
            spawnPt(fx + Math.cos(a) * rad, fy + Math.sin(a) * rad, -Math.cos(a) * 1.8, -Math.sin(a) * 1.8, 12, 2, ramp[6], true);
          }
        } else {
          const x0 = b.x + b.face * 18, y0 = b.y + 6;
          const x1 = b.x + b.face * 54, y1 = b.y - 14;
          drawBar(pLight, x0, y0, x1, y1, 2 + w * 2, ramp[6], 0.4 + 0.5 * w);
          drawBar(pLight, x0, y0, x1, y1, 1, ramp[7], 0.55 + 0.4 * w);
          if (!f.still && rnd() < 0.8) {
            const tEdge = rnd();
            spawnPt(x0 + (x1 - x0) * tEdge, y0 + (y1 - y0) * tEdge, b.face * (0.6 + rnd()), -0.8 - rnd(), 14, 1, ramp[7], true);
          }
        }
      }

      /* Hurt flash */
      if (b.hurt > 0 && whiteS) {
        pBody.get(frameOf(whiteS, b.frame), b.x, b.y, RAMP.blood[7], Math.min(1, b.hurt * 0.9), b.face, 1);
      }
    },

    worm(head, beads, o) {
      if (!f || !tex.ready) return;
      const ch = lastWorm = chainOf(head, beads), n = ch.length;

      if (o.dash) {
        const lastW = wormTrail[wormTrail.length - 1];
        if (!lastW || Math.hypot(head.x - lastW[0].x, head.y - lastW[0].y) >= 4) {
          wormTrail.push(ch);
          if (wormTrail.length > 4) wormTrail.shift();
        }
        for (let k = 0; k < wormTrail.length - 1; k++) for (let j = 0; j < n; j += 2) wormPiece(wormTrail[k], j, RAMP.blood[j ? 4 : 5], (0.14 + k * 0.08) * (j ? 0.8 : 1));
        if (!f.still) {
          spawnPt(head.x + (rnd() - 0.5) * 18, head.y + (rnd() - 0.5) * 18, (rnd() - 0.5) * 0.8, -0.6 - rnd() * 0.8, 18, 2, RAMP.ember[5], true, -0.02);
        }
      } else {
        wormTrail.length = 0;
      }

      /* Dim spine of fire between consecutive pieces so it never reads as loose beads */
      for (let j = 1; j < n; j++) {
        const a = seen(ch[j].x, ch[j].y);
        if (!a) continue;
        drawBar(pBody, ch[j - 1].x, ch[j - 1].y, ch[j].x, ch[j].y, 4, RAMP.blood[3], 0.9 * a);
        drawBar(pLight, ch[j - 1].x, ch[j - 1].y, ch[j].x, ch[j].y, 2, RAMP.blood[5], 0.45 * a);
      }

      /* Windup pulse traveling from tail to head */
      const pulsePos = o.wind > 0 ? (1 - ((f.t * 2.2) % 1)) * n : -99;

      /* tail to head; the arms lie under the ribs they hang from, a burning ball sits in every other joint */
      for (let j = n - 1; j >= 0; j--) {
        const b = ch[j];
        if (j % 4 === 0 && j && j < n - 1) for (const side of [1, -1] as const) wormArm(b, side, stroke((f.still ? 0 : f.t * 60) + j * 4 + (side > 0 ? 0 : STROKE / 2)));
        wormPiece(ch, j);
        if (j % 2 === 1 && j < n - 1 && tex.sepOrb) {
          const x = (b.x + ch[j + 1].x) / 2, y = (b.y + ch[j + 1].y) / 2, a = seen(x, y);
          if (a) pBody.get(tex.sepOrb.frames[f.still ? 2 : Math.floor(f.t * 12 + j) % 5], x, y, 0xffffff, a);
          if (a && !f.calm) pLight.get(tex.px, x, y, RAMP.blood[6], 0.55 * a, 2.5, 2.5);
        }
        const nearPulse = o.wind > 0 ? Math.max(0, 1 - Math.abs(j - pulsePos) / 1.6) : 0;
        if (nearPulse > 0.05 && !f.calm) {
          pLight.get(tex.ring, b.x, b.y, RAMP.ember[6], nearPulse * 0.8, 0.9, 0.9);
          pLight.get(tex.star, b.x, b.y, RAMP.blood[7], nearPulse * 0.65, 1, 1);
        }
      }

      /* its three eyes: two a little behind the middle of the skull, one lower */
      const rot = ch[0].rot, c = Math.cos(rot), s = Math.sin(rot), at = (x: number, y: number): [number, number] => [ch[0].x + c * x - s * y, ch[0].y + s * x + c * y];
      if (!f.calm) for (const e of [at(-5, 2), at(5, 2), at(0, 5)]) pLight.get(tex.px, e[0], e[1], RAMP.blood[6], 0.6, 1, 1);
      if (o.wind > 0) {
        const w = Math.min(1, o.wind), [x, y] = at(0, 5);
        pLight.get(tex.star, x, y, RAMP.ember[7], w * 0.9, 1 + w * 0.4, 1 + w * 0.4);
        pLight.get(tex.px, x, y, RAMP.blood[7], w * 0.85, 2, 2);
      }
    },

    heart(x, y, hurt, i) {
      if (!f || !tex.ready || !tex.heart) return;
      /* Two beats, then a rest (~1.0s cycle) */
      const cyc = f.still ? 0 : (f.t + i * 0.13) % 1.0;
      let fr = 0, beat = 0;
      if (cyc < 0.14) { fr = 1; beat = 1; }
      else if (cyc < 0.24) { fr = 2; beat = 0.4; }
      else if (cyc < 0.36) { fr = 3; beat = 0.85; }
      else if (cyc < 0.48) { fr = 4; beat = 0.25; }
      else if (cyc < 0.68) { fr = 5; beat = 0; }
      else { fr = 0; beat = 0; }

      /* Veins of light down to the floor's seal under it */
      const floorY = f.box.y + f.box.h - 4;
      if (floorY > y + 10) {
        const sway = f.still ? 0 : Math.sin(f.t * 4 + i * 1.7) * 2;
        const midY = (y + floorY) * 0.5;
        drawBar(pFloor, x, y + 12, x + sway, midY, 1, RAMP.blood[4], 0.5 + beat * 0.25);
        drawBar(pFloor, x + sway, midY, x, floorY, 1, RAMP.blood[5], 0.5 + beat * 0.25);
        if (!f.calm) pLight.get(tex.px, x, floorY, RAMP.blood[6], 0.35 + beat * 0.35, 3, 1);
        pFloor.get(tex.ring, x, floorY, RAMP.blood[5], 0.6 + beat * 0.25, 0.7, 0.25);
      }

      const ht = frameOf(tex.heart, fr);
      const bob = beat > 0.5 ? -1 : 0;
      pBody.get(ht, x, y + bob, 0xffffff, 1);
      if (!f.calm && beat > 0.2) pLight.get(tex.px, x, y + bob, RAMP.blood[6], beat * 0.35, 2, 2);

      if (hurt > 0) {
        if (tex.heartCrack) pBody.get(frameOf(tex.heartCrack, fr), x, y + bob, 0xffffff, Math.min(1, hurt * 0.9 + 0.3));
        if (tex.heartWhite) pBody.get(frameOf(tex.heartWhite, fr), x, y + bob, RAMP.blood[7], Math.min(0.45, hurt * 0.35));
      }
    },

    seeker(x, y, rot, wind, hurt, i) {
      if (!f || !tex.ready || !tex.seeker) return;
      seekerBuf.push({ x, y, rot });
      /* it never turns, only mirrors, as in SoulSeekerSupreme.cs; there it faces the player, here the ring's middle */
      const face = x > f.box.x + f.box.w * 0.5 ? -1 : 1;
      const fr = f.still ? i % 6 : Math.floor(f.t * 10 + i) % 6;

      /* 1 px rim at step 4 so seekers stay readable against black */
      if (tex.seekerRim) pBody.get(tex.seekerRim.frames[fr], x, y, 0xffffff, 0.95, face);
      pBody.get(tex.seeker.frames[fr], x, y, 0xffffff, 1, face);
      if (tex.seekerGlow && !f.calm) pLight.get(tex.seekerGlow.frames[fr], x, y, 0xffffff, 0.6, face);

      /* its eye is always lit */
      const ex = x + face * 19, ey = y + 4;
      pLight.get(tex.px, ex, ey, RAMP.blood[6], 0.85, 1.5, 1.5);
      if (wind > 0) {
        const w = Math.min(1, wind);
        pLight.get(tex.star, ex, ey, RAMP.blood[7], 0.55 + 0.45 * w, 0.8 + w * 0.4, 0.8 + w * 0.4);
        if (!f.still && rnd() < 0.55) {
          const a = rnd() * TAU, rad = 14 + rnd() * 14;
          spawnPt(ex + Math.cos(a) * rad, ey + Math.sin(a) * rad, -Math.cos(a) * 1.4, -Math.sin(a) * 1.4, 10, 1, RAMP.blood[7], true);
        }
      }

      if (hurt > 0 && tex.seekerWhite) {
        pBody.get(tex.seekerWhite.frames[fr], x, y, RAMP.blood[7], Math.min(1, hurt * 0.85), face);
      }
    },

    event(name: Ev, x: number, y: number, n: number) {
      const nowT = f ? f.t : -1;
      if (name === 'brosSpawn') {
        if (portals.length >= MAX_PORTALS) portals.shift();
        const isBlade = x < (f ? f.box.x + f.box.w * 0.5 : 480);
        portals.push({ x, y, t: 0, max: 40, kind: 'portal', colIdx: isBlade ? 1 : 0, bornT: nowT });
      } else if (name === 'broDie') {
        /* find matching brother snapshot */
        let best: { kind: 'fist' | 'blade'; x: number; y: number; frame: number; face: number } | null = null;
        let bestD = 1e9;
        for (const v of broLast.values()) {
          const d = Math.hypot(v.x - x, v.y - y);
          if (d < bestD) { bestD = d; best = v; }
        }
        if (broDeaths.length >= MAX_BRO_DEATH) broDeaths.shift();
        broDeaths.push({
          x, y,
          kind: best ? best.kind : (n > 1 ? 'blade' : 'fist'),
          frame: best ? best.frame : 0,
          face: best ? best.face : 1,
          t: 0, max: 52, bornT: nowT
        });
      } else if (name === 'wormSpawn') {
        if (portals.length >= MAX_PORTALS) portals.shift();
        portals.push({ x, y, t: 0, max: 46, kind: 'crack', colIdx: 0, bornT: nowT });
      } else if (name === 'wormDie') {
        const beads = lastWorm || [{ x, y, rot: 0 }];
        wormDeaths.push({ t: 0, max: beads.length * 4.5 + 16, next: beads.length - 1, beads, bornT: nowT });
        lastWorm = null;
      } else if (name === 'seekDie') {
        if (souls.length >= MAX_SOULS) souls.shift();
        souls.push({ x, y, vx: (rnd() - 0.5) * 0.4, vy: -1.1 - rnd() * 0.5, t: 0, max: 60, phase: rnd() * TAU, bornT: nowT });
        for (let k = 0; k < 8; k++) {
          const a = rnd() * TAU, sp = 1 + rnd() * 2;
          spawnPt(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 18 + rnd() * 10, 1, RAMP.blood[6], true);
        }
      } else if (name === 'heartDie') {
        for (let k = 0; k < 10; k++) {
          const a = rnd() * TAU, sp = 1 + rnd() * 2.2;
          spawnPt(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 22 + rnd() * 12, 2, RAMP.blood[6], true);
        }
      }
    },

    reset() {
      portals.length = 0;
      broDeaths.length = 0;
      wormDeaths.length = 0;
      souls.length = 0;
      pts.length = 0;
      broTrails.clear();
      broLast.clear();
      wormTrail.length = 0;
      lastWorm = null;
      seekerBuf.length = 0;
      lastSeeker = [];
      if (attached) {
        pFloor.reset(); pFloor.hideRest();
        pBody.reset(); pBody.hideRest();
        pLight.reset(); pLight.hideRest();
        pFront.reset(); pFront.hideRest();
        for (const q of portalQuads) q.view.visible = false;
        for (const q of crackQuads) q.view.visible = false;
      }
    },

    release() {
      if (attached) {
        pFloor.release(); pBody.release(); pLight.release(); pFront.release();
        for (const q of portalQuads) q.destroy();
        for (const q of crackQuads) q.destroy();
        portalLayer?.destroy({ children: true });
        portalQuads = []; crackQuads = []; portalLayer = null;
        attached = false;
      }
      tex.release();
    }
  };
}
