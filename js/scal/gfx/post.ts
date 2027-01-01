/* Calamitas last pass: restrained two-radius dithered blood bloom from light layer only, 8 warps + radial split, 16 heat spots, flash, impact. */
import { Container, Matrix, RenderTexture, type Application } from 'pixi.js';
import { quad, quadSrc, type Quad } from '../../exo/gfx/post.ts';
import type { Frame } from './types.ts';

export interface ScalPost {
  out: RenderTexture;
  size(w: number, h: number): void;
  /** once a frame, before the parts begin */
  step(f: Frame): void;
  /** world px in, converted here: a ring of bent picture, `life` in ticks, `push` in px */
  warp(x: number, y: number, r: number, life: number, push: number): void;
  heat(x: number, y: number, r: number, p: number): void;
  flash(n: number, rgb: number): void;
  /** two ticks of black and bone, for the few biggest hits */
  impact(x: number, y: number): void;
  reset?(): void;
  render(app: Application, world: Container, light: Container, m: Matrix): void;
  release(): void;
}

const WARPS = 8, HEATS = 16;

/* Quarter-res 4x4 downsample with modest highlight pick so only genuine step 6-7 cores bloom. */
const DOWN = `uniform sampler2D uSrc; uniform vec2 uTexel;
void main(){
  vec3 sum = vec3(0.0);
  vec3 hi = vec3(0.0);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec3 s = texture(uSrc, vUV + (vec2(x, y) * 2.0 - 1.0) * uTexel).rgb;
    sum += s;
    hi = max(hi, s);
  }
  vec3 c = mix(sum * 0.25, hi, 0.18);
  frag = vec4(max(c - 0.05, 0.0) * 1.25, 1.0);
}`;

/* 5x5 tent blur run at two radii (near and wide). */
const BLUR = `uniform sampler2D uSrc; uniform vec2 uTexel;
void main(){
  vec3 c = vec3(0.0); float t = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    float w = (3.0 - abs(float(x))) * (3.0 - abs(float(y)));
    c += texture(uSrc, vUV + vec2(x, y) * uTexel).rgb * w;
    t += w;
  }
  frag = vec4(c / t, 1.0);
}`;

/* Final composite: exact passthrough when idle, 0x000000 black, restrained crimson bloom (no pink wash), snapped warps/heat, capped box flash, impact. */
const COMP = `uniform sampler2D uScene, uNear, uWide;
uniform vec2 uSize, uOrigin;
uniform vec3 uFlashCol;
uniform vec4 uBox, uFlags, uBigWarp;
uniform float uTime, uFlash, uImpact;
uniform vec4 uWarp[8], uHeat[16];

void main(){
  vec2 px = floor(vUV * uSize) + 0.5;
  vec2 off = vec2(0.0);
  if (uFlags.y > 0.5) {
    for (int i = 0; i < 8; i++) {
      vec4 w = uWarp[i];
      if (w.w <= 0.0) continue;
      vec2 d = px - w.xy;
      float l = length(d);
      float band = max(14.0, w.z * 0.14);
      float k = 1.0 - abs(l - w.z) / band;
      if (k > 0.0 && l > 0.5) off -= (d / l) * (k * k) * w.w;
    }
  }
  if (uFlags.z > 0.5) {
    for (int i = 0; i < 16; i++) {
      vec4 h = uHeat[i];
      if (h.w <= 0.0 || h.z <= 0.5) continue;
      float k = 1.0 - length((px - h.xy) * vec2(1.0, 0.85)) / h.z;
      if (k > 0.0) {
        off += vec2(
          sin(px.y * 0.48 - uTime * 12.0 + h.x * 0.1),
          0.35 * sin(px.x * 0.36 + uTime * 7.5 + h.y * 0.1)
        ) * min(1.0, k * 2.0) * h.w * 2.0;
      }
    }
  }
  off = floor(off + 0.5);
  vec2 pOff = clamp(px + off, vec2(0.5), uSize - 0.5);
  vec2 uv = pOff / uSize;

  vec3 base = texture(uScene, uv).rgb;
  vec3 c = base;
  if (uBigWarp.w > 0.01) {
    vec2 bd = px - uBigWarp.xy;
    float blen = length(bd);
    if (blen > 8.0) {
      float ringW = clamp(1.0 - abs(blen - uBigWarp.z) / 72.0, 0.0, 1.0);
      float sp = uBigWarp.w * (0.35 + 0.65 * ringW) * smoothstep(8.0, 36.0, blen);
      vec2 chOff = floor((bd / blen) * clamp(sp, 0.0, 2.0) + 0.5);
      vec2 uvR = clamp(pOff + chOff, vec2(0.5), uSize - 0.5) / uSize;
      vec2 uvB = clamp(pOff - chOff, vec2(0.5), uSize - 0.5) / uSize;
      /* Soften R/B split so crimson pixels never separate into a neon cyan-green edge. */
      c = vec3(mix(base.r, texture(uScene, uvR).r, 0.52), base.g, mix(base.b, texture(uScene, uvB).b, 0.52));
    }
  }

  float b4 = bayer(px);

  if (uFlags.x > 0.5) {
    vec3 blNear = texture(uNear, uv).rgb;
    vec3 blWide = texture(uWide, uv).rgb;
    /* Keep bloom restrained and blood-tinted without lifting red into pink or leaning violet. */
    vec3 nTint = mix(blNear, blNear * vec3(1.0, 0.68, 0.52), 0.50);
    vec3 wTint = mix(blWide, blWide * vec3(1.08, 0.38, 0.24), 0.62);
    vec3 bl = nTint * 0.78 + wTint * 0.85;
    float m = max(bl.r, max(bl.g, bl.b));
    if (m > 0.018) {
      float s = clamp((m - 0.018) * 1.05, 0.0, 1.0) * 6.0;
      float f = clamp((fract(s) - 0.45) / 0.55, 0.0, 1.0);
      float stepped = (floor(s) + step(b4, f)) / 6.0;
      c = min(c + (bl / m) * stepped * 0.56, vec3(1.0));
    }
  }

  if (uFlash > 0.001) {
    bool inBox = px.x >= uBox.x && px.x <= uBox.z && px.y >= uBox.y && px.y <= uBox.w;
    float cap = inBox ? 0.35 : 0.42;
    float wash = floor(uFlash * 7.0 + 0.5) / 7.0 * cap;
    float lum = max(c.r, max(c.g, c.b));
    vec3 crimsonTint = vec3(uFlashCol.r * 0.72, uFlashCol.g * 0.14, uFlashCol.b * 0.14);
    vec3 washCol = mix(crimsonTint, uFlashCol, smoothstep(0.08, 0.55, lum));
    c = mix(c, washCol, wash * mix(1.0, 0.52, smoothstep(0.65, 1.0, lum)));
  }

  if (uImpact > 0.5) {
    vec2 d = px - uOrigin;
    float r = length(d);
    float a = atan(d.y, d.x);
    float k = a * 38.0;
    float h = fract(sin(floor(k) * 91.7 + uImpact * 13.0) * 43758.5);
    float r0 = 32.0 + 64.0 * fract(h * 7.3);
    float ray = step(0.74, h) * step(r0, r) * step(abs(fract(k) - 0.5), min(0.24, (r - r0) / 560.0));
    bool lit = dot(c, vec3(0.3, 0.59, 0.11)) > 0.20 || ray > 0.5;
    c = lit ? vec3(1.0, 0.9137, 0.8392) : vec3(0.0);
  }

  frag = vec4(c, 1.0);
}`;
export const SRC = [quadSrc('scalDown', DOWN), quadSrc('scalBlurA', BLUR), quadSrc('scalComp', COMP)];

interface WarpSlot { x: number; y: number; r: number; life: number; startT: number; s: number; }
interface HeatSlot { x: number; y: number; r: number; p: number; }

/** Zero-alloc check for whether any drawable leaf is visible inside a layer. */
function hasDrawable(c: Container): boolean {
  if (!c.visible || c.alpha <= 0) return false;
  if (c.constructor !== Container) return true;
  const ch = c.children;
  for (let i = 0; i < ch.length; i++) if (hasDrawable(ch[i])) return true;
  return false;
}

class ScalPostPass implements ScalPost {
  out = RenderTexture.create({ width: 8, height: 8, scaleMode: 'nearest' });
  private scene = RenderTexture.create({ width: 8, height: 8, scaleMode: 'nearest' });
  private add = RenderTexture.create({ width: 8, height: 8, scaleMode: 'linear' });
  private q1 = RenderTexture.create({ width: 2, height: 2, scaleMode: 'linear' });
  private q2 = RenderTexture.create({ width: 2, height: 2, scaleMode: 'linear' });
  private q3 = RenderTexture.create({ width: 2, height: 2, scaleMode: 'linear' });
  private down: Quad;
  private blurA: Quad;
  private blurB: Quad;
  private comp: Quad;
  private warps: WarpSlot[] = Array.from({ length: WARPS }, () => ({ x: 0, y: 0, r: 0, life: 0, startT: 0, s: 0 }));
  private heats: HeatSlot[] = Array.from({ length: HEATS }, () => ({ x: 0, y: 0, r: 0, p: 0 }));
  private wi = 0;
  private hi = 0;
  private flashPeak = 0;
  private flashStartT = -999;
  private flashR = 1;
  private flashG = 0.416;
  private flashB = 0.282;
  private impactStartT = -999;
  private impactX = 0;
  private impactY = 0;
  private clearBlack = [0, 0, 0, 1];
  private f: Frame | null = null;
  private curT = 0;
  private hasT = false;

  constructor() {
    /* A stage sprite displays out and must hear about resizes. */
    this.out.dynamic = true;
    const texel = () => ({ uTexel: { value: new Float32Array(2), type: 'vec2<f32>' } });
    this.down = quad('scalDown', DOWN, texel(), { uSrc: this.add.source });
    this.blurA = quad('scalBlurA', BLUR, texel(), { uSrc: this.q1.source });
    this.blurB = quad('scalBlurB', BLUR, texel(), { uSrc: this.q2.source });
    this.comp = quad('scalComp', COMP, {
      uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
      uOrigin: { value: new Float32Array(2), type: 'vec2<f32>' },
      uFlashCol: { value: new Float32Array([1, 0.416, 0.282]), type: 'vec3<f32>' },
      uBox: { value: new Float32Array(4), type: 'vec4<f32>' },
      uFlags: { value: new Float32Array(4), type: 'vec4<f32>' },
      uBigWarp: { value: new Float32Array(4), type: 'vec4<f32>' },
      uTime: { value: 0, type: 'f32' },
      uFlash: { value: 0, type: 'f32' },
      uImpact: { value: 0, type: 'f32' },
      uWarp: { value: new Float32Array(WARPS * 4), type: 'vec4<f32>', size: WARPS },
      uHeat: { value: new Float32Array(HEATS * 4), type: 'vec4<f32>', size: HEATS }
    }, { uScene: this.scene.source, uNear: this.q2.source, uWide: this.q3.source });
  }

  size(w: number, h: number): void {
    const aw = Math.max(8, Math.ceil(w)), ah = Math.max(8, Math.ceil(h));
    const qw = Math.max(2, Math.ceil(aw / 4)), qh = Math.max(2, Math.ceil(ah / 4));
    for (const t of [this.out, this.scene, this.add]) t.resize(aw, ah);
    for (const t of [this.q1, this.q2, this.q3]) t.resize(qw, qh);
    this.down.rect(0, 0, qw, qh); this.down.u.uTexel[0] = 1 / aw; this.down.u.uTexel[1] = 1 / ah;
    this.blurA.rect(0, 0, qw, qh); this.blurA.u.uTexel[0] = 1 / qw; this.blurA.u.uTexel[1] = 1 / qh;
    this.blurB.rect(0, 0, qw, qh); this.blurB.u.uTexel[0] = 2.1 / qw; this.blurB.u.uTexel[1] = 2.1 / qh;
    this.comp.rect(0, 0, aw, ah); this.comp.u.uSize[0] = aw; this.comp.u.uSize[1] = ah;
  }

  reset(): void {
    for (let i = 0; i < WARPS; i++) this.warps[i].life = 0;
    this.wi = 0; this.hi = 0;
    this.flashPeak = 0; this.flashStartT = -999;
    this.impactStartT = -999;
    this.curT = 0; this.hasT = false;
  }

  step(fr: Frame): void {
    if (this.hasT && fr.t < this.curT - 1e-4) this.reset();
    this.f = fr;
    this.curT = fr.t;
    this.hasT = true;
    this.hi = 0;
    if (fr.still) {
      for (let i = 0; i < WARPS; i++) this.warps[i].life = 0;
      this.impactStartT = -999;
    }
    if (fr.calm) {
      this.flashPeak = 0; this.flashStartT = -999;
      this.impactStartT = -999;
    }
  }

  warp(x: number, y: number, r: number, life: number, push: number): void {
    if (this.f?.still || !Number.isFinite(x + y + r + life + push) || life <= 0 || push <= 0) return;
    const w = this.warps[this.wi++ % WARPS];
    w.x = x; w.y = y; w.r = r; w.life = life; w.startT = this.curT; w.s = push;
  }

  heat(x: number, y: number, r: number, p: number): void {
    if (this.f?.still || this.hi >= HEATS || !Number.isFinite(x + y + r + p) || r <= 0.5 || p <= 0) return;
    const h = this.heats[this.hi++];
    h.x = x; h.y = y; h.r = r; h.p = p;
  }

  flash(n: number, rgb: number): void {
    if (this.f?.calm || !Number.isFinite(n) || n <= 0) return;
    const now = this.curT;
    const curV = this.flashPeak > 0 ? Math.max(0, this.flashPeak - Math.max(0, (now - this.flashStartT) * 60) / 14) : 0;
    this.flashPeak = Math.max(curV, Math.min(1, n));
    this.flashStartT = now;
    this.flashR = ((rgb >> 16) & 255) / 255;
    this.flashG = ((rgb >> 8) & 255) / 255;
    this.flashB = (rgb & 255) / 255;
  }

  impact(x: number, y: number): void {
    if (this.f?.calm || this.f?.still || !Number.isFinite(x + y)) return;
    this.impactStartT = this.curT;
    this.impactX = x;
    this.impactY = y;
  }

  render(app: Application, world: Container, light: Container, m: Matrix): void {
    const r = app.renderer, f = this.f;
    const now = f ? f.t : this.curT;
    const ox = f ? f.seen.x : 0, oy = f ? f.seen.y : 0;
    const u = this.comp.u;

    /* Evaluate warps strictly from fight clock f.t so skipped frames never freeze effects. */
    let hasWarp = false, bigS = 0, bigX = 0, bigY = 0, bigR = 0;
    const wa = u.uWarp;
    for (let i = 0; i < WARPS; i++) {
      const w = this.warps[i], o = i * 4;
      const age = (now - w.startT) * 60;
      if (w.life > 0 && age >= -0.01 && age < w.life) {
        const k = Math.max(0, age) / w.life, inv = 1 - k;
        const curR = w.r * (1 - inv * inv);
        const curS = w.s * inv * (1 - k * 0.3);
        const wx = w.x - ox, wy = w.y - oy;
        wa[o] = wx; wa[o + 1] = wy; wa[o + 2] = curR; wa[o + 3] = curS;
        if (curS > 0.05) {
          hasWarp = true;
          if (w.r >= 140 && w.s >= 5.5 && curS > bigS) {
            bigS = curS; bigX = wx; bigY = wy; bigR = curR;
          }
        }
      } else {
        if (age >= w.life) w.life = 0;
        wa[o + 3] = 0;
      }
    }

    const hasHeat = this.hi > 0;
    if (hasHeat) {
      const ha = u.uHeat;
      for (let i = 0; i < this.hi; i++) {
        const h = this.heats[i], o = i * 4;
        ha[o] = h.x - ox; ha[o + 1] = h.y - oy; ha[o + 2] = h.r; ha[o + 3] = h.p;
      }
      for (let i = this.hi; i < HEATS; i++) ha[i * 4 + 3] = 0;
    }

    /* Flash ends strictly within 14 ticks of fight clock f.t. */
    const fAge = (now - this.flashStartT) * 60;
    let flashV = 0;
    if (this.flashPeak > 0 && fAge >= -0.01 && fAge < 13.99) {
      flashV = Math.max(0, this.flashPeak - Math.max(0, fAge) / 14);
    } else if (fAge >= 13.99) {
      this.flashPeak = 0;
    }
    const hasFlash = flashV > 0.001;

    /* Impact lasts strictly 2 ticks of fight clock f.t. */
    const iAge = (now - this.impactStartT) * 60;
    const hasImpact = this.impactStartT > -900 && iAge >= -0.01 && iAge < 1.99;
    if (iAge >= 1.99) this.impactStartT = -999;

    const hasLight = hasDrawable(light);

    /* Skip all post passes when nothing glows, bends, flashes, or impacts. */
    if (!hasLight && !hasWarp && !hasHeat && !hasFlash && !hasImpact) {
      r.render({ container: world, target: this.out, clear: true, clearColor: this.clearBlack });
      return;
    }

    r.render({ container: world, target: this.scene, clear: true, clearColor: this.clearBlack });

    if (hasLight) {
      r.render({ container: light, target: this.add, transform: m, clear: true, clearColor: this.clearBlack });
      r.render({ container: this.down.view, target: this.q1 });
      r.render({ container: this.blurA.view, target: this.q2 });
      r.render({ container: this.blurB.view, target: this.q3 });
    }

    u.uFlags[0] = hasLight ? 1 : 0;
    u.uFlags[1] = hasWarp ? 1 : 0;
    u.uFlags[2] = hasHeat ? 1 : 0;
    u.uFlags[3] = 0;

    if (bigS > 0.8) {
      u.uBigWarp[0] = bigX; u.uBigWarp[1] = bigY; u.uBigWarp[2] = bigR;
      u.uBigWarp[3] = bigS >= 6.5 ? 2.0 : 1.0;
    } else {
      u.uBigWarp[3] = 0;
    }

    if (f) {
      u.uTime = f.t;
      u.uBox[0] = f.box.x - ox; u.uBox[1] = f.box.y - oy;
      u.uBox[2] = f.box.x + f.box.w - ox; u.uBox[3] = f.box.y + f.box.h - oy;
    }
    u.uFlash = flashV;
    u.uFlashCol[0] = this.flashR; u.uFlashCol[1] = this.flashG; u.uFlashCol[2] = this.flashB;
    u.uImpact = hasImpact ? (iAge < 0.99 ? 2 : 1) : 0;
    u.uOrigin[0] = this.impactX - ox; u.uOrigin[1] = this.impactY - oy;

    r.render({ container: this.comp.view, target: this.out });
  }

  release(): void {
    for (const q of [this.down, this.blurA, this.blurB, this.comp]) q.destroy();
    for (const t of [this.out, this.scene, this.add, this.q1, this.q2, this.q3]) t.destroy(true);
  }
}

export function makePost(): ScalPost { return new ScalPostPass(); }
