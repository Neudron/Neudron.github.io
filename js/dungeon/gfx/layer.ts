/* The picture of a place: stone baked in chunks (bake.ts), lit px by px on the GPU, put under the actors as one image at the whole-number zoom.
   Order of a frame: SHOW (skins.ts) says what moves and what burns -> the world pass paints chunks and skins into a texture of 1 px per art px -> the present
   pass lays the water over it and draws it. js/core/plat.ts calls draw() in place of its own chunks; actors come over it, tinted by tint().
   Nothing here allocates per frame. Tiles are the scene's own copy: what open() and dirty() change is painted again before the next picture, only the tiles round it. */
import { Buffer, BufferImageSource, BufferUsage, Container, Geometry, GlProgram, Mesh, RenderTexture, Shader, UniformGroup } from 'pixi.js';
import { HallLayer } from '../../polt/gfx/hall-layer.ts';
import { R } from '../../polt/types.ts';
import * as MAP from '../map.ts';
import type { Lamp, Live, Scene } from '../types.ts';
import { Bake, patch, SIZE, TILES, TONES, spireTorn, type Site } from './bake.ts';
import { AMBIENT, LIGHT_GLSL, Lights, MAX } from './light.ts';
import { CODE, onto, within } from './paint.ts';
import { FLAMES, HALO, SHOW, type Skin, type Stage } from './skins.ts';
import { LAMPS, THINGS, ceiling, wicks } from './things.ts';

const PAD = 8 /* art px round the view: a shaking screen shows them */, SHEET = 1024, QUADS = 512, SLOTS = 20, SLICE = 3 /* ms a frame for stone that is not on the screen yet */;

const VERT = `#version 300 es
in vec2 aPosition; in vec2 aUV; out vec2 vAt; out vec2 vTex;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
void main(){ vec3 p = uTransformMatrix * vec3(aPosition, 1.0); vAt = p.xy; vTex = aUV; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * p).xy, 0.0, 1.0); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int;
in vec2 vAt; in vec2 vTex; out vec4 finalColor;
uniform sampler2D uAlb; uniform sampler2D uDat; uniform sampler2D uMask;
uniform vec4 uL[${MAX}]; uniform vec4 uC[${MAX}];
uniform vec4 uCam;    /* world px of texel 0,0; -; how many lamps */
uniform vec4 uAmb;    /* rgb; how much brighter footing stands while the page's dark lies over it */
uniform vec4 uCrypt;  /* the crypt's air, world px: x0, y0, x1, y1 */
uniform vec4 uShaft;  /* the shaft over it: x0, y0, x1; 0 = the crypt is as painted, 1 = see through to what js/polt draws (0.75: while he fights, its light is his), 2 = black, nobody has been in there */
bool solidAt(ivec2 w){ ivec2 t = w >> 4, s = textureSize(uMask, 0); return t.x < 0 || t.y < 0 || t.x >= s.x || t.y >= s.y || texelFetch(uMask, t, 0).r > 0.5; }
${LIGHT_GLSL}`;
/* flat black, a few stars, one moon, two lines of trees. The sky stands still, the trees pass slowly */
const SKY = `
float hash(int x, int y, int s){ int n = x * 374761393 + y * 668265263 + s * 2147001325; n = (n ^ int(uint(n) >> 13)) * 1274126177; return float(uint(n) ^ (uint(n) >> 16)) / 4294967296.0; }
float tooth(int x, int n){ int m = ((x % n) + n) % n; return float(m < n / 2 ? m : n - m); }
vec3 sky(ivec2 w){
  int cam = int(uCam.x) + ${PAD} - 832; ivec2 p = w - ivec2(cam, 0); int a = w.x - cam * 17 / 20, b = w.x - cam * 7 / 10;
  if (float(w.y) > 208.0 - sin(float(b) / 90.0) * 8.0 - tooth(b, 22) * 2.2) return vec3(9.0, 7.0, 15.0);
  if (float(w.y) > 179.2 - sin(float(a) / 190.0) * 14.0 - hash(a / 7, 2, 0) * 16.0 - tooth(a, 14) * 1.6) return vec3(16.0, 13.0, 27.0);
  if (distance(vec2(p), vec2(1312.0, 52.0)) < 15.0 && distance(vec2(p), vec2(1305.0, 56.0)) > 13.0) return vec3(196.0, 186.0, 204.0);
  float s = hash(p.x >> 1, p.y >> 1, 5); return s > 0.9985 ? vec3(150.0, 140.0, 176.0) : s > 0.997 ? vec3(70.0, 62.0, 96.0) : vec3(5.0, 4.0, 9.0);
}`;
const frag = (chunk: boolean): string => `${HEAD}${chunk ? SKY : ''}
void main(){
  ivec2 w = ivec2(floor(vAt)) + ivec2(uCam.xy), t = ivec2(floor(vTex));
  vec4 a = texelFetch(uAlb, t, 0);
  if (a.a < 0.002) { ${chunk ? 'finalColor = vec4(sky(w) / 255.0, 1.0); return;' : 'discard;'} }
  vec4 d = texelFetch(uDat, t, 0) * 255.0; float plane = floor(d.b / 64.0), ao = (d.b - plane * 64.0) / 60.0;
  ${chunk ? `if (uShaft.w > 0.5) { vec2 p = vec2(w); bool in0 = p.x >= uCrypt.x && p.y >= uCrypt.y && p.x < uCrypt.z && p.y < uCrypt.w;
    if (uShaft.w > 1.5) { if (in0) { finalColor = vec4(${[7, 5, 12].map((v) => (v / 255).toFixed(5)).join(', ')}, 1.0); return; } }
    else if (plane < 0.5 && (in0 || (p.x >= uShaft.x && p.x < uShaft.z && p.y >= uShaft.y && p.y < uCrypt.y))) {   /* no cover at all, only what the lamps out here and the hero's own light add to the nave's wall */
      finalColor = vec4(uShaft.w > 0.9 ? vec3(46.0, 39.0, 70.0) / 255.0 * lamps(w, vec3(0.0, 0.0, 1.0), 0.0) : vec3(0.0), 0.0); return; } }` : ''}
  if (plane > 2.5) { finalColor = vec4(a.rgb * a.a, a.a); return; }
  vec2 xy = clamp((d.rg - 128.0) / 120.0, -0.95, 0.95); vec3 n = vec3(xy, sqrt(max(0.06, 1.0 - dot(xy, xy))));
  /* a floor is 24 tiles: lighter under its vault than at its feet. By the world, never by the screen, or the stone would crawl as he climbs */
  float up = float(w.y - (w.y / 384) * 384); up = up < 344.0 ? 1.10 - 0.24 * up / 360.0 : mix(0.871, 1.10, (up - 344.0) / 40.0);
  vec3 L = uAmb.rgb * up * (plane < 0.5 ? 1.35 : 1.0) + lamps(w, n, plane);
  vec3 c = a.rgb * 255.0 * (L * ao + d.a / 255.0);
  c = mix(c, vec3(20.0, 15.0, 36.0), plane < 0.5 ? 0.30 : 0.0);   /* air between him and the wall: it lifts the wall's darks off the ink of the stone he stands on */
  float y = dot(c, vec3(0.21, 0.72, 0.07)), cap = plane < 0.5 ? 74.0 : plane < 1.5 ? 128.0 : 168.0;
  if (y > cap) c *= cap / y;
  if (plane > 1.5) c *= uAmb.w;
  finalColor = vec4(clamp(c / 255.0, 0.0, 1.0), 1.0);
}`;
/* the water: black, the room upside down in it, a held ripple every 5 rows, one bright line */
const PRESENT = `#version 300 es
precision highp float; precision highp int;
in vec2 vAt; in vec2 vTex; out vec4 finalColor;
uniform sampler2D uWorld; uniform sampler2D uMask;
uniform vec4 uCam; uniform vec4 uPool; /* x0, line, x1, floor, world px */ uniform vec4 uBeat;
bool solidAt(ivec2 w){ ivec2 t = w >> 4, s = textureSize(uMask, 0); return t.x < 0 || t.y < 0 || t.x >= s.x || t.y >= s.y || texelFetch(uMask, t, 0).r > 0.5; }
void main(){
  ivec2 sz = textureSize(uWorld, 0), cam = ivec2(uCam.xy);
  ivec2 w0 = ivec2(floor(vTex)) + cam, w = w0 & ~1;
  ivec2 p = clamp(w - cam, ivec2(0), sz - 1);
  vec4 s = texelFetch(uWorld, p, 0); vec3 c = s.rgb * 255.0; float under = float(w.y) - uPool.y;
  if (under >= 0.0 && float(w.x) >= uPool.x && float(w.x) < uPool.z && float(w.y) < uPool.w && !solidAt(w)) {
    if (under < 2.0) c = vec3(116.0, 152.0, 166.0);
    else {
      int rip = int(floor(sin(floor(float(w.y) / 6.0) * 2.1 + uBeat.x) * 1.5 + 0.5)) * 2;
      ivec2 wq = ivec2(w.x + rip, int(uPool.y) - 2 - int(floor(under * 1.4 + 0.5))) & ~1;
      ivec2 q = clamp(wq - cam, ivec2(0), sz - 1);
      c = c * 0.5 * vec3(0.7, 0.95, 1.1) + vec3(5.0, 11.0, 19.0) + texelFetch(uWorld, q, 0).rgb * 255.0 * max(0.12, 0.62 - under / 120.0) * vec3(0.48, 0.68, 0.8);
    }
  }
  finalColor = vec4(floor(c / 4.0 + 0.5) * 4.0 / 255.0, s.a);
}`;
export const SRC = [{ vertex: VERT, fragment: frag(true), name: 'neu-church-stone' }, { vertex: VERT, fragment: frag(false), name: 'neu-church-skins' }, { vertex: VERT, fragment: PRESENT, name: 'neu-church-water' }];

const vec4 = (n = 1): any => ({ value: new Float32Array(4 * n), type: 'vec4<f32>', ...(n > 1 ? { size: n } : {}) });
const bytes = (resource: Uint8Array, width: number, height: number, format: 'rgba8unorm' | 'r8unorm' = 'rgba8unorm'): BufferImageSource => new BufferImageSource({ resource, width, height, format, scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha' });
/** one chunk of stone on the GPU */
interface Slot { key: number; alb: Uint8Array; dat: Uint8Array; a: BufferImageSource; d: BufferImageSource; mesh: any; /** the frame it was last wanted in */ used: number; }
/** candles that belong to a lamp of the place (or to none: they always burn), as a run of `wicks` */
interface Fire { lamp: Lamp | null; from: number; to: number; }

export class Layer implements Scene, Stage {
  /** 1 = the game's page grade lies over this picture as over any other, 0 = it carries its own dark. gfx.ts present() asks */ mood = 0;
  /** ms, for the bench: the longest slice of stone painted off screen, and the last time stone had to be painted at once */ slice = 0; stall = 0;
  t = 0;
  private lights = new Lights(); private list: Lamp[] = []; private fires: Fire[] = []; private at = new Map<number, Fire>();
  private world: UniformGroup; private pool: UniformGroup; private mask: Uint8Array; private maskW: number; private uMask: BufferImageSource;
  private stage = new Container(); private rt: RenderTexture | null = null; private view: any = null; private viewPos = new Float32Array(8); private viewUV = new Float32Array(8); private viewBuf!: Buffer; private viewUVBuf!: Buffer; private viewW = 0; private viewH = 0;
  private slots: Slot[] = []; private prog = GlProgram.from({ vertex: VERT, fragment: frag(true), name: 'neu-church-stone' }); private quad = new Geometry({ attributes: { aPosition: [0, 0, SIZE, 0, SIZE, SIZE, 0, SIZE], aUV: [0, 0, SIZE, 0, SIZE, SIZE, 0, SIZE] }, indexBuffer: [0, 1, 2, 0, 2, 3] });
  private bake = new Bake(); private job: Slot | null = null; private jobKey = -1; private redo = false; private ripe = 0; private frame = 0;
  private sheetA = new Uint8Array(SHEET * SHEET * 4); private sheetD = new Uint8Array(SHEET * SHEET * 4); private sa = bytes(this.sheetA, SHEET, SHEET); private sd = bytes(this.sheetD, SHEET, SHEET); private penX = 0; private penY = 0; private shelf = 0; private wet0 = 1e9; private wet1 = -1; private inked = new Map<Skin, [number, number]>();
  private pos = new Float32Array(QUADS * 8); private uv = new Float32Array(QUADS * 8); private posBuf: Buffer; private uvBuf: Buffer; private n = 0; private was = 0;
  private ox = 0; private oy = 0; private w = 0; private h = 0; private level: any = null; private line = 1e9; private first: Uint8Array; /** the tiles as the chunks show them */ private shown: Uint8Array; private touched = false;
  private crypt: any; private hall: HallLayer | null = null; private plug: any = null; private things: any = null; private ledges = 3; private none = { x: 288, y: 200, alpha: 0 }; private m = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };

  private NEU: any; private site: Site; /** the dungeon itself, not the tutorial */ private main: boolean; private wick: number[];

  constructor(NEU: any, site: Site, main: boolean) {
    this.NEU = NEU; this.site = site; this.main = main;
    this.first = site.cell.slice(); this.shown = site.cell.slice(); this.maskW = (site.w + 3) & ~3; this.mask = new Uint8Array(this.maskW * site.h).fill(255); this.uMask = bytes(this.mask, this.maskW, site.h, 'r8unorm');
    this.world = new UniformGroup({ uL: vec4(MAX), uC: vec4(MAX), uCam: vec4(), uAmb: vec4(), uCrypt: vec4(), uShaft: vec4() }); this.pool = new UniformGroup({ uCam: vec4(), uPool: vec4(), uBeat: vec4() });
    const U = this.world.uniforms as any; U.uL = this.lights.L; U.uC = this.lights.C; U.uAmb.set(AMBIENT);
    this.crypt = main ? NEU.dungeon?.chamber : null;
    if (this.crypt) { const X = this.crypt.x * 16, Y = this.crypt.y * 16; U.uCrypt.set([X + R.x0, Y + R.y0, X + R.x1, Y + R.y1]); U.uShaft.set([X + 176, Y - 512, X + 464, 0]); }
    const idx = new Uint16Array(QUADS * 6); for (let i = 0; i < QUADS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    this.posBuf = new Buffer({ data: this.pos, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST }); this.uvBuf = new Buffer({ data: this.uv, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
    const skins: any = new Mesh({ geometry: new Geometry({ attributes: { aPosition: this.posBuf, aUV: this.uvBuf }, indexBuffer: idx }), shader: new Shader({ glProgram: GlProgram.from(SRC[1]), resources: { world: this.world, uAlb: this.sa, uDat: this.sd, uMask: this.uMask } }) as any });
    skins.zIndex = 1; this.stage.sortableChildren = true; this.stage.addChild(skins);
    /* where every candle burns: the painters run once onto nothing and leave their wicks */
    within(site); onto(null); wicks.length = 0;
    const lit = (lamp: Lamp | null, from: number): void => { if (wicks.length > from) { const f = { lamp, from, to: wicks.length }; this.fires.push(f); if (lamp) this.at.set(lamp.y * 4096 + lamp.x, f); } };
    for (const p of site.props) if (THINGS[p.t]) { const n = wicks.length; THINGS[p.t](p, p.x * 16 + 8, p.y * 16 + 16, TONES[0]); lit(null, n); }
    for (const l of site.lamps) if (LAMPS[l.kind]) { const n = wicks.length; LAMPS[l.kind]!(l, l.x * 16 + 8, l.y * 16 + 8); lit(l, n); }
    this.wick = wicks.splice(0); this.fill(0, 0, site.w - 1, site.h - 1);
    /* pre-ink the always-used flame & halo skins once per layer so they share a single sheet upload instead of 4 separate 8 MB uploads across frames 1..24 */
    for (const f of FLAMES) this.ink(f);
    this.ink(HALO);
  }

  /* ── the contract ── */
  tint(x: number, y: number): number { return this.lights.probe(x, y); }
  open(x0: number, y0: number, x1: number, y1: number): void { this.fresh(); this.set(x0, y0, x1, y1, 1); }
  dirty(tx: number, ty: number): void { this.fresh(); this.shown[ty * this.site.w + tx] = 255; this.touched = true; }
  water(y: number | null): void { this.fresh(); this.line = y ?? 1e9; }
  draw(root: any, cam: { x: number; y: number }, view: { w: number; h: number; scale: number }, now: number): void {
    this.fresh(); this.frame++; this.t = now * 0.06;
    const gfx = this.NEU.gfx, w = view.w + PAD * 2, h = view.h + PAD * 2, x = Math.round(cam.x) - PAD, y = Math.round(cam.y) - PAD; this.ox = x; this.oy = y; this.w = w; this.h = h;
    if (!this.rt || this.rt.destroyed) this.rt = RenderTexture.create({ width: w, height: h, scaleMode: 'nearest', dynamic: true }); else if (this.rt.width !== w || this.rt.height !== h) this.rt.resize(w, h);
    if (!this.view || this.view.destroyed) this.makeView();
    const show = this.crypt ? this.room() : 0;
    this.stone(x, y, w, h);
    this.lights.begin(x, y, w, h, this.t); this.n = 0; this.things1();
    const U = this.world.uniforms as any, Q = this.pool.uniforms as any;
    U.uCam[0] = Q.uCam[0] = x; U.uCam[1] = Q.uCam[1] = y; U.uCam[3] = this.lights.n; U.uShaft[3] = show; U.uAmb[3] = 1 + this.mood * 1.5; this.world.update();
    this.pos.fill(0, this.n * 8, this.was * 8); this.was = this.n; this.posBuf.update(); this.uvBuf.update();
    if (this.wet1 >= 0) { this.sa.update(this.wet0 * SHEET, this.wet1 * SHEET); this.sd.update(this.wet0 * SHEET, this.wet1 * SHEET); this.wet0 = 1e9; this.wet1 = -1; }
    gfx.renderer.render({ container: this.stage, target: this.rt, clear: true, clearColor: [0, 0, 0, 0] });
    const e = this.site.pool; Q.uPool[0] = e ? e.x0 * 16 : 0; Q.uPool[1] = e ? Math.round(this.line) : 1e9; Q.uPool[2] = e ? e.x1 * 16 + 16 : 0; Q.uPool[3] = e ? e.y1 * 16 : 0; Q.uBeat[0] = Math.floor(this.t / 10) * 0.9; this.pool.update();
    const V = this.view; if (V.shader.resources.uWorld !== this.rt.source) V.shader.resources.uWorld = this.rt.source;
    if (this.viewW !== w || this.viewH !== h) {
      this.viewW = w; this.viewH = h;
      const P = this.viewPos, T = this.viewUV; P[0] = P[6] = -PAD; P[1] = P[3] = -PAD; P[2] = P[4] = w - PAD; P[5] = P[7] = h - PAD; T[2] = T[4] = w; T[5] = T[7] = h; this.viewBuf.update(); this.viewUVBuf.update();
    }
    root.addChild(V);
    if (show === 1) this.nave(root, V, cam); else if (this.hall) { this.hall.destroy(); this.hall = null; }
  }

  /** paints the chunks round a place before he gets there, a few ms a call; true once they are all there */
  warm(x: number, y: number, until: number): boolean {
    if (!this.job) {
      let key = -1; for (let j = Math.max(0, (y - 300) >> 9); j <= (y + 300) >> 9; j++) for (let i = Math.max(0, (x - 480) >> 9); i <= (x + 480) >> 9; i++) if (key < 0 && !this.find(j << 6 | i)) key = j << 6 | i;
      if (key < 0) return true;
      this.begin(key);
    }
    this.work(until); return false;
  }

  /* ── tiles ── */
  /* a new run of the level: every floor is whole again until the things say otherwise (their init comes after this) */
  private fresh(): void {
    const L = this.NEU.plat.level0(); if (L === this.level) return;
    this.level = L; this.line = 1e9; this.ledges = 3; this.plug = this.things = null; this.site.cell.set(this.first); this.touched = true; this.fill(0, 0, this.site.w - 1, this.site.h - 1, false);
    for (const e of L?.entities || []) if (e.t === 'dashwall') this.shade(e.x, e.y, e.x + (e.w || 1) - 1, e.y + (e.h || 1) - 1, 255, false);
    this.uMask.update();
  }
  private shade(x0: number, y0: number, x1: number, y1: number, v: number, push = true): void { for (let y = y0; y <= y1; y++) this.mask.fill(v, y * this.maskW + x0, y * this.maskW + x1 + 1); if (push) this.uMask.update(); }
  /* what stops light: stone, turf and books */
  private fill(x0: number, y0: number, x1: number, y1: number, push = true): void {
    const { cell, w } = this.site; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = cell[y * w + x]; this.mask[y * this.maskW + x] = c === 2 || c === 3 || c === 5 ? 255 : 0; } if (push) this.uMask.update();
  }
  private set(x0: number, y0: number, x1: number, y1: number, to: number): void {
    const { cell, w, h } = this.site; x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(w - 1, Math.floor(x1)); y1 = Math.min(h - 1, Math.floor(y1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x, c = cell[i]; if (c !== to && !(to === 1 && c !== 2 && c !== 3 && c !== 5 && c !== 7)) cell[i] = to; }
    this.fill(x0, y0, x1, y1); this.touched = true;
  }
  /* every chunk with a changed tile in it or near it, all in this frame: a floor breaks whole. Stone looks three tiles round itself */
  private mend(): void {
    const { cell, w, h } = this.site, old = this.shown; this.touched = false;
    for (const s of this.slots) {
      const k = s === this.job ? this.jobKey : s.key; if (k < 0) continue; const X = (k & 63) * TILES, Y = (k >> 6) * TILES; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let y = Math.max(0, Y - 3); y < Math.min(h, Y + TILES + 3); y++) for (let x = Math.max(0, X - 3); x < Math.min(w, X + TILES + 3); x++) if (cell[y * w + x] !== old[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) continue; if (s === this.job) { this.redo = true; continue; }
      const p = patch(this.site, Math.max(X, x0 - 3), Math.max(Y, y0 - 3), Math.min(X + TILES - 1, x1 + 3), Math.min(Y + TILES - 1, y1 + 3));
      for (let j = 0; j < p.h; j++) { const from = j * p.w * 4, to = ((p.y - Y * 16 + j) * SIZE + p.x - X * 16) * 4; s.alb.set(p.alb.subarray(from, from + p.w * 4), to); s.dat.set(p.dat.subarray(from, from + p.w * 4), to); }
      s.a.update(); s.d.update();
    }
    old.set(cell);
  }

  /* ── chunks ── */
  private find(key: number): Slot | null { for (const s of this.slots) if (s.key === key) return s; return null; }
  /* the one not wanted for longest, or a new one */
  private spare(): Slot {
    let o: Slot | null = null; if (this.slots.length >= SLOTS) for (const s of this.slots) if (s !== this.job && s.used < this.frame && (!o || s.used < o.used)) o = s;
    if (!o) {
      const alb = new Uint8Array(SIZE * SIZE * 4), dat = new Uint8Array(SIZE * SIZE * 4), a = bytes(alb, SIZE, SIZE), d = bytes(dat, SIZE, SIZE);
      const mesh: any = new Mesh({ geometry: this.quad, shader: new Shader({ glProgram: this.prog, resources: { world: this.world, uAlb: a, uDat: d, uMask: this.uMask } }) as any }); mesh.visible = false;
      this.slots.push(o = { key: -1, alb, dat, a, d, mesh, used: 0 }); this.stage.addChild(mesh);
    }
    o.key = -1; return o;
  }
  private begin(key: number): void { this.job = this.spare(); this.jobKey = key; this.redo = false; this.ripe = 0; this.bake.start(this.site, key & 63, key >> 6, this.job.alb, this.job.dat); }
  /* true when nothing is left to paint for now */
  private work(until: number): boolean {
    const s = this.job; if (!s) return true;
    if (this.redo) { this.redo = false; this.ripe = 0; this.bake.start(this.site, this.jobKey & 63, this.jobKey >> 6, s.alb, s.dat); }
    if (!this.bake.step(until)) return false;
    /* each upload takes a frame of its own (a few ms on a small GPU), unless he is waiting for it */
    if (until < Infinity && this.ripe < 2) { if (this.ripe++) s.a.update(); return false; }
    if (this.ripe < 2) s.a.update(); this.ripe = 0;
    s.key = this.jobKey; s.used = this.frame; s.d.update(); this.job = null; return true;
  }
  private stone(x: number, y: number, w: number, h: number): void {
    const cw = Math.ceil(this.site.w / TILES), ch = Math.ceil(this.site.h / TILES), t0 = performance.now(); let hurry = false;
    const clampX = (v: number): number => v < 0 ? 0 : v >= cw ? cw - 1 : v, clampY = (v: number): number => v < 0 ? 0 : v >= ch ? ch - 1 : v;
    const x0 = clampX(x >> 9), x1 = clampX((x + w - 1) >> 9), y0 = clampY(y >> 9), y1 = clampY((y + h - 1) >> 9);
    if (this.touched) this.mend();
    for (const s of this.slots) s.mesh.visible = false;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const key = j << 6 | i; let s = this.find(key);
      if (!s) { hurry = true; if (this.job && this.jobKey !== key) this.job = null; if (!this.job) this.begin(key); this.work(Infinity); s = this.find(key)!; }
      s.used = this.frame; s.mesh.visible = true; s.mesh.position.set(i * SIZE - x, j * SIZE - y);
    }
    if (hurry) { this.stall = performance.now() - t0; return; }
    /* ahead of him: the nearest first, a little every frame */
    /* the camera swings from room to room, up to a whole view in 24 ticks: what lies a view away from him in any direction has to be ready */
    const q = this.NEU.plat.hero(), hx = q ? q.x : x + w / 2, hy = q ? q.y : y + h / 2;
    const a0 = clampX(Math.min(x - 128, hx - w - 64) >> 9), a1 = clampX(Math.max(x + w + 128, hx + w + 64) >> 9), b0 = clampY(Math.min(y - 128, hy - h) >> 9), b1 = clampY(Math.max(y + h + 128, hy + h) >> 9);
    let want = -1, best = 1e9;
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
      const key = j << 6 | i, s = this.find(key); if (s) { s.used = this.frame; continue; }
      const d = Math.max(i * SIZE - x - w, x - i * SIZE - SIZE, 0) + Math.max(j * SIZE - y - h, y - j * SIZE - SIZE, 0); if (d < best) { best = d; want = key; }
    }
    if (!this.job && want >= 0) this.begin(want);
    if (this.job) { this.work(t0 + SLICE); this.slice = Math.max(this.slice, performance.now() - t0); }
  }

  /* ── what moves and what burns ── */
  private things1(): void {
    const L = this.level, D = this.NEU.dungeon, P = this.NEU.plat, x0 = this.ox - 128, x1 = this.ox + this.w + 128, y0 = this.oy - 192, y1 = this.oy + this.h + 192;
    if (this.main) for (const e of L.entities as Live[]) {
      const f = e.dead ? undefined : SHOW[e.t]; if (!f) continue; const x = Math.round(e.x * 16), y = Math.round(e.y * 16);
      if (x + (e.w || 1) * 16 > x0 && x < x1 && y + (e.h || 1) * 16 > y0 && y < y1) f(e, x, y, this);
    }
    const list = this.main && D?.lamps ? D.lamps(this.list) as Lamp[] : this.site.lamps;
    for (const l of list) { this.lights.add(l.kind, l.x * 16 + 8, l.y * 16 + 2, l.r * 16); const f = this.at.get(l.y * 4096 + l.x); if (f) this.burn(f, l.r / f.lamp!.r); }
    for (const f of this.fires) if (!f.lamp) this.burn(f, 1);
    const h = P.hero(); if (h && h.dead <= 0) this.lights.add('hero', Math.round(h.x), Math.round(h.y) - 26, 70);
  }
  private burn(f: Fire, k: number): void { for (let i = f.from; i < f.to; i += 2) this.flame(this.wick[i], this.wick[i + 1], k); }
  light(kind: string, x: number, y: number, r: number): void { this.lights.add(kind, x, y, r); }
  flame(x: number, y: number, size = 1): void { this.put(FLAMES[(Math.floor(this.t / 8) + x * 7 + y) % 3], x, y, size >= 1 ? -7 : -Math.max(2, Math.round(size * 7)), 1); if (size > 0.4) this.put(HALO, x, y); }
  body(e: Live): any { for (const b of this.NEU.cel?.ents || []) if (b.tid === e.id) return b; return null; }
  ceiling(tx: number, ty: number): number { within(this.site); return ceiling(tx, ty); }
  lean(s: Skin, x: number, y: number, dx: number): void {
    if (!dx) { this.put(s, x, y); return; }
    for (let a = 0, b = 1; a < s.h; a = b++) { const k = Math.round(dx * a / s.h); while (b < s.h && Math.round(dx * b / s.h) === k) b++; this.put(s, x + k, y, a - s.oy, b - s.oy); }
  }
  put(s: Skin, x: number, y: number, y0 = -s.oy, y1 = s.h - s.oy): void {
    if (y0 < -s.oy) y0 = -s.oy; if (y1 > s.h - s.oy) y1 = s.h - s.oy;
    const X = x - s.ox - this.ox, Y = y + y0 - this.oy, X1 = X + s.w, Y1 = Y + y1 - y0; if (Y1 <= Y || X1 <= 0 || Y1 <= 0 || X >= this.w || Y >= this.h || this.n >= QUADS) return;
    let uv = this.inked.get(s);
    if (!uv) uv = this.ink(s);
    const o = this.n++ * 8, p = this.pos, q = this.uv, u = uv[0], v = uv[1] + y0 + s.oy, u1 = u + s.w, v1 = v + y1 - y0;
    p[o] = p[o + 6] = X; p[o + 1] = p[o + 3] = Y; p[o + 2] = p[o + 4] = X1; p[o + 5] = p[o + 7] = Y1; q[o] = q[o + 6] = u; q[o + 1] = q[o + 3] = v; q[o + 2] = q[o + 4] = u1; q[o + 5] = q[o + 7] = v1;
  }
  /* a skin's first time: painted and laid on the sheet */
  private ink(s: Skin): [number, number] {
    const hit = this.inked.get(s);
    if (hit) return hit;
    if (this.penX + s.w > SHEET) { this.penX = 0; this.penY += this.shelf; this.shelf = 0; }
    if (this.penY + s.h > SHEET) { console.error('church skins: the sheet is full'); const z: [number, number] = [0, 0]; this.inked.set(s, z); return z; }
    const alb = new Uint8Array(s.w * s.h * 4), dat = new Uint8Array(s.w * s.h * 4), n = wicks.length; within(this.site); onto({ x: -s.ox, y: -s.oy, w: s.w, h: s.h, alb, dat }); s.paint(); wicks.length = n;
    const u = this.penX, v = this.penY; this.penX += s.w; this.shelf = Math.max(this.shelf, s.h);
    const uv: [number, number] = [u, v];
    this.inked.set(s, uv);
    for (let j = 0; j < s.h; j++) { const to = ((v + j) * SHEET + u) * 4, from = j * s.w * 4; this.sheetA.set(alb.subarray(from, from + s.w * 4), to); this.sheetD.set(dat.subarray(from, from + s.w * 4), to); }
    this.wet0 = Math.min(this.wet0, v); this.wet1 = Math.max(this.wet1, v + s.h);
    return uv;
  }

  /* ── the crypt: js/polt paints it, this keeps its stone, its ledges and its lid ── */
  /* 0 = not on the screen, 1 = the nave shows through, 0.75 = the same with the fight on, 2 = black: its door is shut and nobody has been in there */
  private room(): number {
    const L = this.level, C = this.crypt, F = this.NEU.dgnPolt, on = !!F?.on?.();
    /* the fight was made for the page's own dark: it lies over the church too while it lasts, not at full strength, or the ledges drown */
    const to = on ? 0.6 : 0; this.mood = this.NEU.plat.reduced() ? to : this.mood + Math.sign(to - this.mood) * Math.min(1 / 45, Math.abs(to - this.mood));
    if (this.things !== L.entities) { this.things = L.entities; this.plug = L.entities.find((e: any) => e.t === 'poltplug') || null; }
    const lid = !!this.plug && !this.plug.dead, x = C.x + 11; if (lid !== (this.site.cell[C.y * this.site.w + x] === 2)) this.set(x, C.y, x + 17, C.y + 1, lid ? 2 : 1);
    const s = F?.sim, up = s ? (s.ledges[0] ? 1 : 0) | (s.ledges[1] ? 2 : 0) : 3;
    if (up !== this.ledges) { for (let i = 0; i < 2; i++) if ((up ^ this.ledges) & (1 << i)) this.ledge(C.x + C.shelves[i][0], C.y + C.shelves[i][1], C.shelves[i][2], !!(up & (1 << i)), !i); this.ledges = up; }
    if (this.ox + this.w < (C.x + 2) * 16 || this.oy + this.h < (C.y - 32) * 16) return 0;
    return L.chamberHidden?.() ? 2 : on ? 0.75 : 1;
  }
  /* broken off, a tile of it stays in the wall */
  private ledge(x: number, y: number, n: number, whole: boolean, left: boolean): void { const { cell, w } = this.site; for (let i = 0; i < n; i++) if (i !== (left ? 0 : n - 1)) cell[y * w + x + i] = whole ? 4 : 1; this.touched = true; }
  /* no fight: the empty nave, its candles and its glass, the same layer the fight uses */
  private nave(root: any, view: any, cam: { x: number; y: number }): void {
    if (!this.hall || this.hall.dead) this.hall = new HallLayer(this.NEU.gfx);
    this.m.tx = this.crypt.x * 16 - Math.round(cam.x); this.m.ty = this.crypt.y * 16 - Math.round(cam.y); this.hall.show(root, view, this.m, this.t, this.none, 0, 0, 0);
  }

  private makeView(): void {
    this.viewW = 0; this.viewH = 0;
    this.viewBuf = new Buffer({ data: this.viewPos, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST }); this.viewUVBuf = new Buffer({ data: this.viewUV, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
    this.view = new Mesh({ geometry: new Geometry({ attributes: { aPosition: this.viewBuf, aUV: this.viewUVBuf }, indexBuffer: [0, 1, 2, 0, 2, 3] }), shader: new Shader({ glProgram: GlProgram.from(SRC[2]), resources: { pool: this.pool, uWorld: this.rt!.source, uMask: this.uMask } }) as any });
    this.view.__neuPlatPoolKind = 'church';   /* plat empties its root every frame and destroys what it cannot name */
  }
}
/* ── the places ── */
const codes = (rows: ArrayLike<ArrayLike<string>>, w: number, h: number): Uint8Array => { const c = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[y * w + x] = CODE[rows[y][x]] ?? 1; return c; };
/** gives the dungeon and the tutorial their scene. Before mountDungeon: its things tell the scene which floors are open */
export function mountScene(NEU: any): void {
  const P = NEU.plat; if (!P?.levels?.dgn || P.levels.dgn.scene) return;
  const give = (id: string, site: Site): void => { const L = P.levels[id], S = new Layer(NEU, site, id === 'dgn'), now = P.level0(); L.scene = S; if (now && now.id === id) now.scene = S; };
  const zone = new Int8Array(MAP.W * MAP.H), HUT = MAP.HUT, pool = MAP.ents.find((e) => e.t === 'water'); for (let y = 0; y < MAP.H; y++) zone.set(MAP.zone[y], y * MAP.W);
  give('dgn', { w: MAP.W, h: MAP.H, cell: codes(MAP.g, MAP.W, MAP.H), zone, props: [...MAP.props, { t: 'jamb', x: 121, y: 140, z: 11, h: 4 }, { t: 'hut', x: (HUT.x0 + HUT.x1) >> 1, y: HUT.wall1, z: 0, n: HUT.x1 - HUT.x0 + 1, h: HUT.wall1 - HUT.roof + 1 }], lamps: MAP.lamps, torn: spireTorn, pool: pool && { x0: pool.x0!, x1: pool.x1!, y1: 93 } });
  if (P._kinds.poltplug) P._kinds.poltplug.draw = () => {};   /* the crypt's lid is stone like the rest: room() lays it */
  /* the tutorial is one floor of the narthex, its own candles along the wall. A pit is only dark */
  const T = P.levels.t0; if (!T) return;
  const cell = codes(T.grid, T.w, T.h); for (let i = 0; i < cell.length; i++) if (!cell[i]) cell[i] = 1;
  give('t0', { w: T.w, h: T.h, cell, zone: new Int8Array(T.w * T.h).fill(12), props: [], lamps: [4, 10, 31, 37, 45, 52].map((x) => ({ x, y: 10, kind: 'candle' as const, r: 9, z: 12 })) });
}
