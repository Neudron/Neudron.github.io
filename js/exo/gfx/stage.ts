/* The picture. Lane F1 owns this file (and sky/box/post/parts beside it).
   The world (1280x720 logical) is drawn at half size into an art-pixel target, then scaled up by a whole number: one art px = one square block.
   What other lanes call: layer(m), L.*, light(), lightsNear(), heat(), parts.add(), css(), INK, ev. Keep those. */
import { Container, Matrix, Sprite, Texture, type Application } from 'pixi.js';
import { BOX, type Ev, type Mech, type MechId, type Tone } from '../types.ts';
import type { Sim } from '../sim.ts';
import { armed, blastR } from '../hz.ts';
import { makeRigs, type Rig } from '../rig/index.ts';
import { hazardPainter, type HazardPainter } from './hazards.ts';
import { Parts } from './parts.ts';
import { Post, pix } from './post.ts';
import { Sky } from './sky.ts';
import { Field } from './box.ts';

export const INK: Record<Tone, number> = { red: 0xE0402E, orange: 0xF28A2E, green: 0x5FD06A, cyan: 0x3BD0E2, violet: 0x9A7CFF, gold: 0xE6C15A, white: 0xEDE7DE };
/** back to front, all in the art-pixel target. `add` is the light layer: only it blooms. `body` = a machine that hurts to touch: over the box's floor, never dimmed by it. */
export const LAYERS = ['sky', 'far', 'haze', 'mech', 'box', 'body', 'tele', 'haz', 'add', 'kit', 'soul', 'front'] as const;
export type Layers = Record<typeof LAYERS[number], Container>;
export interface Light { x: number; y: number; r: number; tone: Tone; p: number; }

const HEART = ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'];
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001011001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
/* damage numbers in art px: 0..9, small (5x7 with its outline) then big (the same, twice the strokes, corners cut) */
function digits(): { tex: Texture; small: Texture[]; big: Texture[] } {
  const tex = pix(160, 24, (g) => {
    const paint = (ox: number, oy: number, on: boolean[][]) => {
      const at = (x: number, y: number) => !!on[y] && !!on[y][x];
      for (let y = -1; y <= on.length; y++) for (let x = -1; x <= on[0].length; x++) {
        let c = at(x, y) ? '#fff' : '';
        if (!c) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(x + i, y + j)) c = '#000';
        if (c) { g.fillStyle = c; g.fillRect(ox + x + 1, oy + y + 1, 1, 1); }
      }
    };
    for (let d = 0; d < 10; d++) {
      const cell = (x: number, y: number) => x >= 0 && y >= 0 && x < 3 && y < 5 && DIGITS[d][y * 3 + x] === '1';
      paint(d * 8, 0, Array.from({ length: 5 }, (_, y) => Array.from({ length: 3 }, (_, x) => cell(x, y))));
      /* Scale2x, so the big ones have their own corners and no doubled pixels */
      const out: boolean[][] = Array.from({ length: 10 }, () => new Array(6).fill(false));
      for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) {
        const P = cell(x, y), A = cell(x, y - 1), B = cell(x + 1, y), C = cell(x - 1, y), D = cell(x, y + 1);
        out[y * 2][x * 2] = C === A && C !== D && A !== B ? A : P; out[y * 2][x * 2 + 1] = A === B && A !== C && B !== D ? B : P;
        out[y * 2 + 1][x * 2] = D === C && D !== B && C !== A ? C : P; out[y * 2 + 1][x * 2 + 1] = B === D && B !== A && D !== C ? D : P;
      }
      paint(d * 16, 9, out);
    }
  });
  const cut = (x: number, y: number, w: number, h: number) => { const t = new Texture({ source: tex.source }); t.frame.x = x; t.frame.y = y; t.frame.width = w; t.frame.height = h; t.updateUvs(); return t; };
  return { tex, small: Array.from({ length: 10 }, (_, d) => cut(d * 8, 0, 5, 7)), big: Array.from({ length: 10 }, (_, d) => cut(d * 16, 9, 8, 12)) };
}

const MAXLIGHT = 24, POOL = 96;

export class Stage {
  /** add this to NEU.gfx.root(name) */
  root = new Container();
  /** css px, drawn sharp over the world (HUD) */
  ui = new Container();
  world = new Container();
  L = {} as Layers;
  /** device px per art px; the art target's size; where logical 0,0 lands in it; device ratio; canvas size in device px */
  u = 2; aw = 640; ah = 360; ox = 0; oy = 0; dpr = 1; w = 1280; h = 720;
  /** the camera, art px, whole: the world's shake and the slow offset the far layers move by */
  cam = { sx: 0, sy: 0, x: 0, y: 0 };
  parts: Parts; lights: Light[] = [];
  /** this frame's events (draw() empties s.ev; the HUD reads them here) */
  ev: Ev[] = [];
  private zoom = 100; private folX = NaN; private folY = NaN;
  private app: Application; private post: Post; private out = new Sprite(); private sky: Sky; private field: Field;
  private rigs: Record<MechId, Rig>; private hzp: HazardPainter; private m = new Matrix();
  private pool: Light[] = Array.from({ length: POOL }, () => ({ x: 0, y: 0, r: 0, tone: 'white' as Tone, p: 0 })); private pi = 0;
  private lastLights: Light[] = []; private near: Light[] = []; private fx = 640; private fy = 360;
  private trauma = 0; private dirx = 0; private diry = 0; private px = 0; private py = 0; private clock = 0;
  private soul = new Container(); private soulFx = new Container(); private halo: Sprite; private aura: Sprite; private numbers: Sprite[] = [];
  private haloTex = pix(11, 11, (g) => {
    const on = (x: number, y: number) => !!HEART[y] && HEART[y][x] === '#';
    for (let y = -2; y < 9; y++) for (let x = -2; x < 9; x++) {
      let d = 9; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (on(x + i, y + j)) d = Math.min(d, Math.abs(i) + Math.abs(j));
      if (d <= 2) { g.fillStyle = '#05060B'; g.fillRect(x + 2, y + 2, 1, 1); }
    }
  });
  /* rage, adrenaline, a mode change: four short arcs hugging the heart. Not a closed ring and never red: those are hazards here */
  private auraTex = pix(30, 30, (g) => {
    for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) {
      const dx = Math.abs(x - 14.5), dy = Math.abs(y - 14.5), d = Math.hypot(dx, dy), off = Math.abs(Math.atan2(dy, dx) - Math.PI / 4);
      if (d > 10.4 && d <= 11.6 && off < 0.36) { g.fillStyle = '#fff'; g.fillRect(x, y, 1, 1); }
    }
  });
  private font = digits();

  constructor(app: Application) {
    this.app = app;
    for (const n of LAYERS) { this.L[n] = new Container(); this.world.addChild(this.L[n]); }
    this.L.add.blendMode = 'add';
    this.world.scale.set(0.5);
    this.post = new Post(); this.out.texture = this.post.out;
    this.root.addChild(this.out, this.ui);
    this.sky = new Sky(this.L.sky, this.L.haze); this.field = new Field(this.L.box);
    this.halo = new Sprite(this.haloTex); this.halo.scale.set(2);
    this.aura = new Sprite(this.auraTex); this.aura.scale.set(2); this.aura.visible = false;
    this.soul.addChild(this.aura, this.halo, this.soulFx); this.L.soul.addChild(this.soul);
    this.parts = new Parts(this.L.front, this.L.add); this.hzp = hazardPainter(); this.rigs = makeRigs(this); this.hzp.warm(this);
  }
  /** device px and the ratio. Whole-number upscale of the whole-number fit, times the player's fight zoom, itself whole. */
  size(w: number, h: number, dpr: number): void {
    const fit = Math.max(1, Math.floor(Math.min(w / 640, h / 302))); this.u = Math.max(1, Math.round(fit * this.zoom / 100)); this.dpr = dpr; this.w = w; this.h = h;
    const aw = Math.ceil(w / this.u), ah = Math.ceil(h / this.u);
    if (aw !== this.aw || ah !== this.ah || this.post.out.width !== aw) this.post.size(aw, ah);
    this.aw = aw; this.ah = ah; this.out.scale.set(this.u); this.ui.scale.set(dpr);
    this.folX = this.folY = NaN; this.place(null, 0);
  }
  /* where logical 0,0 lands: centred while the resting box fits between the plates and the HUD, else after the soul */
  private place(s: Sim | null, ticks: number): void {
    const aw = this.aw, ah = this.ah, css = this.dpr / this.u, top = Math.ceil(54 * css), bot = Math.ceil(66 * css);
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    /* follow one axis: soul towards the middle, never out of the middle half, never much past the box */
    const follow = (now: number, view: number, soul: number, rest: number, boxLo: number, boxHi: number, lo: number, hi: number) => {
      if (!s) return view / 2 - rest;
      let v = view / 2 - soul;
      if (now === now) v = now + (v - now) * (1 - Math.pow(0.88, ticks));
      v = clamp(v, view * 0.25 - soul, view * 0.75 - soul);
      const min = view - hi - boxHi, max = lo - boxLo;
      return min <= max ? clamp(v, min, max) : v;
    };
    const R = s?.rect;
    if (aw >= BOX.w / 2 + 16) { this.ox = Math.round(aw / 2 - 320); this.folX = NaN; }
    else { this.folX = follow(this.folX, aw, (s?.F.x ?? 640) / 2, BOX.x / 2, (R?.AX ?? 0) / 2, ((R?.AX ?? 0) + (R?.AW ?? 0)) / 2, 12, 12); this.ox = Math.round(this.folX); }
    if (ah >= BOX.h / 2 + top + bot) {
      const y = ah >= 360 ? ah / 2 - 180 : ah - 360 + Math.min(24, 360 - ah);
      this.oy = Math.round(clamp(y, top - (BOX.y - BOX.h / 2) / 2, ah - bot - (BOX.y + BOX.h / 2) / 2)); this.folY = NaN;
    } else { this.folY = follow(this.folY, ah, (s?.F.y ?? 372) / 2, BOX.y / 2, (R?.AY ?? 0) / 2, ((R?.AY ?? 0) + (R?.AH ?? 0)) / 2, top, bot); this.oy = Math.round(this.folY); }
  }
  /** logical px -> css px */
  css(x: number, y: number): { x: number; y: number } { return { x: (x / 2 + this.ox) * this.u / this.dpr, y: (y / 2 + this.oy) * this.u / this.dpr }; }
  /** the layer a mech belongs in by its depth */
  layer(m: Mech): Container { return m.z > 0.6 ? this.L.far : m.z < -0.4 ? this.L.front : m.touch ? this.L.body : this.L.mech; }

  /** a light for this frame: rigs and the box floor pick it up. p 0..1 */
  light(x: number, y: number, r: number, tone: Tone, p = 1): void {
    if (p <= 0) return;
    for (const l of this.lights) if (l.tone === tone && Math.abs(l.x - x) < 14 && Math.abs(l.y - y) < 14) { l.r = Math.max(l.r, r); l.p = Math.max(l.p, p); return; }
    if (this.lights.length >= POOL / 2) return;
    const l = this.pool[this.pi++ % POOL]; l.x = x; l.y = y; l.r = r; l.tone = tone; l.p = p; this.lights.push(l);
  }
  /** up to 24 lights, nearest x,y first. Last frame's whole set, so it does not matter who drew first. The array is reused. */
  lightsNear(x: number, y: number): Light[] {
    this.fx = x; this.fy = y; const out = this.near; out.length = 0;
    for (const l of this.lastLights) out.push(l);
    out.sort(this.byDist); if (out.length > MAXLIGHT) out.length = MAXLIGHT;
    return out;
  }
  private byDist = (a: Light, b: Light): number => (a.x - this.fx) ** 2 + (a.y - this.fy) ** 2 - (b.x - this.fx) ** 2 - (b.y - this.fy) ** 2;
  /** hot air behind a vent or thruster, this frame. r in logical px, p 0..1 */
  heat(x: number, y: number, r: number, p = 1): void { this.post.heat(x / 2 + this.ox + this.cam.sx, y / 2 + this.oy + this.cam.sy, r / 2, p); }

  private events(s: Sim): void {
    const J = (globalThis as any).NEU?.juice, calm = !!(J && (J.flashCalm || J.noFlash));
    const art = (x: number, o: number) => x / 2 + o;
    for (const e of this.ev) {
      this.parts.event(e); this.field.event(e, s);
      if (e.k === 'shake') this.kick(e.n, e.a);
      else if (e.k === 'sky') this.sky.event(e.s);
      else if (e.k === 'warp') this.post.warp(art(e.x, this.ox), art(e.y, this.oy), e.n / 2, e.t || 24, 5);
      else if (e.k === 'ring') this.post.warp(art(e.x, this.ox), art(e.y, this.oy), e.n / 2, 20, 3);
      else if (e.k === 'flash') this.post.flash(e.n * (calm ? 0.25 : 1), INK[e.tone]);
      else if (e.k === 'impact') {
        if (e.s === 'hurt') { this.kick(0.5, e.a); this.post.flash(calm ? 0.1 : 0.3, INK[e.tone]); }
        else if (e.s === 'hit') this.kick(0.09, e.a);
        if (e.n >= 1.6) {
          this.kick(0.65, e.a); this.sky.event('flash');
          this.post.warp(art(e.x, this.ox), art(e.y, this.oy), 150, 26, 6);
          this.px = Math.max(-1, Math.min(1, (e.x - 640) / 500)) * 7; this.py = Math.max(-1, Math.min(1, (e.y - 360) / 300)) * 5;
          if (!calm) this.post.impact(art(e.x, this.ox), art(e.y, this.oy));
        }
      }
    }
  }
  private kick(n: number, a: number): void {
    this.trauma = Math.min(1, this.trauma + n);
    if (a) { this.dirx = Math.cos(a); this.diry = Math.sin(a); } else { this.dirx = 0; this.diry = 0; }
  }
  private camera(s: Sim, ticks: number): { still: boolean } {
    const J = (globalThis as any).NEU?.juice, still = !!J?.reduced, noShake = still || !!J?.noShake, c = this.cam;
    this.clock += ticks;
    const amp = noShake ? 0 : this.trauma * this.trauma * 7, t = this.clock;
    this.trauma = Math.max(0, this.trauma - 0.036 * ticks);
    /* a directed kick rocks along its line; the rest is a buzz */
    const wob = Math.cos(t * 1.9), jx = Math.sin(t * 2.7) + Math.sin(t * 5.3) * 0.5, jy = Math.sin(t * 3.1 + 2) + Math.sin(t * 4.7) * 0.5;
    const dir = this.dirx || this.diry;
    c.sx = Math.round(amp * (dir ? this.dirx * wob + jx * 0.3 : jx * 0.75)); c.sy = Math.round(amp * (dir ? this.diry * wob + jy * 0.3 : jy * 0.75));
    const d = Math.pow(0.95, ticks); this.px *= d; this.py *= d;
    c.x = still ? 0 : Math.max(-16, Math.min(16, Math.round(Math.sin(t / 260) * 4 + (s.F.x - 640) * 0.016 + this.px)));
    c.y = still ? 0 : Math.max(-12, Math.min(12, Math.round(Math.cos(t / 340) * 2.5 + (s.F.y - 390) * 0.012 + this.py)));
    return { still };
  }
  /* each live hazard is a light; a telegraph barely glows */
  private hazardLights(s: Sim): void {
    for (const h of s.hz) {
      if (h.dead || h.k === 'body') continue;
      const live = armed(h), p = live ? 1 : h.t < h.warn ? 0.25 : 0.4;
      if (h.k === 'beam') { const L = Math.min(h.len, 700); this.light(h.x, h.y, 90 + h.w, h.tone, p); if (live) for (let d = 160; d < L; d += 220) this.light(h.x + Math.cos(h.a) * d, h.y + Math.sin(h.a) * d, 70 + h.w * 2, h.tone, 0.8); }
      else if (h.k === 'orb') this.light(h.x, h.y, 36 + h.r * 4, h.tone, p * 0.8);
      else if (h.k === 'arc') this.light((h.x + h.x2) / 2, (h.y + h.y2) / 2, 80, h.tone, p);
      else if (h.k === 'blast') this.light(h.x, h.y, 60 + (live ? blastR(h) : h.r) * 1.6, h.tone, p);
      else this.light(h.x, h.y, 90, h.tone, p * 0.8);
    }
  }

  draw(s: Sim, dt: number): void {
    const ticks = dt * 60, zoom = (globalThis as any).NEU?.danmaku?.zoom ?? 100;
    /* the player's zoom, live (settings, wheel, + and -): the targets are resized, never remade */
    if (zoom !== this.zoom) { this.zoom = zoom; this.size(this.w, this.h, this.dpr); }
    this.place(s, ticks);
    this.ev.length = 0; for (const e of s.ev) this.ev.push(e); s.ev.length = 0;
    this.post.step(ticks, this.clock / 60);
    this.events(s);
    const { still } = this.camera(s, ticks), c = this.cam;
    this.world.position.set(this.ox + c.sx, this.oy + c.sy);
    this.L.far.position.set(-c.x, -c.y);
    /* this frame's lights, then last frame's set for whoever asks */
    this.lastLights.length = 0; for (const l of this.lights) this.lastLights.push(l); this.lights.length = 0;
    this.hazardLights(s);
    for (const id in s.mechs) { const m = s.mechs[id as MechId]; if (m.on && m.alpha > 0.01) this.rigs[m.id].draw(m, s, this); else this.rigs[m.id].hide(); }
    this.hzp.draw(s, this, dt);
    this.fx = s.F.x; this.fy = s.F.y; this.lights.sort(this.byDist);
    this.sky.draw(s, this.aw, this.ah, this.ox, this.oy, c.x, c.y, ticks, still, !!(globalThis as any).NEU?.juice?.flashCalm);
    this.field.draw(s, this.lights, ticks);
    if (this.lights.length > MAXLIGHT) this.lights.length = MAXLIGHT;
    for (const k of this.L.kit.removeChildren()) k.destroy({ children: true, context: true });
    s.kit.drawShotsPixi(this.L.kit); s.kit.drawSwingsPixi(this.L.kit); s.kit.drawChargePixi(this.L.kit); s.kit.drawBeamPixi(this.L.kit); s.kit.drawBurstsPixi(this.L.kit);
    this.drawSoul(s);
    this.parts.draw(ticks);
  }

  /* the site's own heart, on top of a dark halo; its damage numbers in art px */
  private drawSoul(s: Sim): void {
    const F = s.F, sx = Math.round(F.x), sy = Math.round(F.y), D = (globalThis as any).NEU.danmaku;
    for (const k of this.soulFx.removeChildren()) k.destroy({ children: true, context: true });
    /* the heart is 14x14 logical from sx-7: move it onto the art grid */
    const jx = (sx - 7) & 1, jy = (sy - 7) & 1;
    this.soul.position.set(jx, jy);
    this.halo.position.set(sx - 11, sy - 11);
    const glow = F.adrenT > 0 ? 0x5CF08C : F.rageT > 0 ? 0xEDE7DE : F.modeT > 0 ? 0xFFFFFF : 0;
    this.aura.visible = !!glow; this.aura.alpha = (this.clock / 6 & 1) ? 0.85 : 0.55;
    if (glow) { this.aura.tint = glow; this.aura.position.set(sx - 29, sy - 31); }
    /* their gradient glows and soft text stay off: ours above, numbers below */
    const pops = F.pops, a = F.adrenT, r = F.rageT, mo = F.modeT;
    F.pops = []; F.adrenT = F.rageT = F.modeT = 0;
    D.drawFXPixi(this.soulFx, F, s.inv / 60);
    F.pops = pops; F.adrenT = a; F.rageT = r; F.modeT = mo;
    this.drawNumbers(pops);
  }
  private drawNumbers(pops: any[]): void {
    let n = 0;
    for (let i = pops.length - 1; i >= 0 && n < 60; i--) {
      const p = pops[i]; if (p.age > 0.75) continue;
      const set = p.big ? this.font.big : this.font.small, adv = p.big ? 7 : 4, str = String(p.n);
      /* leaps, then hangs */
      const x = Math.round(p.x / 2 - str.length * adv / 2) * 2, y = Math.round((p.y - (p.age < 0.08 ? 8 : 0)) / 2) * 2;
      for (let k = 0; k < str.length; k++) {
        const d = str.charCodeAt(k) - 48; if (d < 0 || d > 9) continue;
        let sp = this.numbers[n];
        if (!sp) { sp = new Sprite(); sp.scale.set(2); this.numbers.push(sp); this.L.front.addChild(sp); }
        sp.texture = set[d]; sp.visible = p.age < 0.6 || (p.age * 30 | 0) % 2 === 0; sp.tint = p.c; sp.position.set(x + k * adv * 2, y); n++;
      }
    }
    for (; n < this.numbers.length; n++) this.numbers[n].visible = false;
  }

  /** after draw(): the art target; NEU.gfx.present puts it on the page */
  present(): void {
    this.m.set(0.5, 0, 0, 0.5, this.world.x, this.world.y);
    this.post.render(this.app, this.world, this.L.add, this.m);
  }
  release(): void {
    for (const k in this.rigs) this.rigs[k as MechId].release();
    this.hzp.release(); this.parts.release(); this.sky.release(); this.field.release();
    this.root.destroy({ children: true }); this.world.destroy({ children: true });
    this.post.release();
    for (const t of [...this.font.small, ...this.font.big]) t.destroy(false);
    this.font.tex.destroy(true); this.haloTex.destroy(true); this.auraTex.destroy(true);
  }
}
