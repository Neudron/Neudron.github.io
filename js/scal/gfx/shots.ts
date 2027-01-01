/* Her shots: the real sheets at art-pixel size, their trails and light, the bursts, the plasma orbs, and the player's soulfire.
   Everything but the orbs is quads in three meshes over one atlas, so 200 shots cost a few typed-array writes. */
import { Buffer, BufferUsage, Container, Geometry, GlProgram, Mesh, Shader, type TextureSource } from 'pixi.js';
import { quad, quadSrc, type Quad } from '../../exo/gfx/post.ts';
import { DEFS, DIRS, RAMPS, SIZE, makeAtlas, type Atlas, type Cell, type Def, type SheetId } from './shots-atlas.ts';
import { RAMP, type Frame, type Layers, type RampId, type Shot, type Shots } from './types.ts';

const VERT = `#version 300 es
in vec2 aPosition; in vec2 aUV; in vec2 aMix;
out vec2 vUV; out vec2 vMix;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
void main(){ vUV = aUV; vMix = aMix; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 vUV; in vec2 vMix; out vec4 frag;
uniform sampler2D uTex;
void main(){ vec4 c = texture(uTex, vUV); frag = vec4(mix(c.rgb, vec3(1.0, 0.95, 0.9) * c.a, vMix.y), c.a) * vMix.x; }`;

/** quads over the atlas, written straight into one buffer */
function batch(cap: number, src: TextureSource) {
  const data = new Float32Array(cap * 24), index = new Uint16Array(cap * 6);
  for (let i = 0; i < cap; i++) index.set([0, 1, 2, 0, 2, 3].map((v) => v + i * 4), i * 6);
  const buffer = new Buffer({ data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  const at = (offset: number) => ({ buffer, format: 'float32x2' as const, stride: 24, offset });
  const geometry = new Geometry({ attributes: { aPosition: at(0), aUV: at(8), aMix: at(16) }, indexBuffer: index });
  const shader = new Shader({ glProgram: GlProgram.from(SRC[0]), resources: { uTex: src } });
  const mesh = new Mesh({ geometry, shader });
  let n = 0, prev = 0, o = 0;
  function v(x: number, y: number, u: number, w: number, a: number, white: number): void { data[o++] = x; data[o++] = y; data[o++] = u / SIZE; data[o++] = w / SIZE; data[o++] = a; data[o++] = white; }
  return {
    mesh,
    clear(): void { n = 0; },
    /** four corners, clockwise from top left, over the part u0..u1 of a cell */
    free(c: Cell, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, u0: number, u1: number, a: number): void {
      if (n >= cap) return; o = n++ * 24;
      v(x0, y0, c.x + u0, c.y, a, 0); v(x1, y1, c.x + u1, c.y, a, 0); v(x2, y2, c.x + u1, c.y + c.h, a, 0); v(x3, y3, c.x + u0, c.y + c.h, a, 0);
    },
    /** the cell, centred on whole px */
    put(c: Cell, x: number, y: number, a = 1, white = 0): void {
      if (n >= cap) return; o = n++ * 24;
      const l = Math.round(x) - (c.w >> 1), t = Math.round(y) - (c.h >> 1), r = l + c.w, b = t + c.h;
      v(l, t, c.x, c.y, a, white); v(r, t, c.x + c.w, c.y, a, white); v(r, b, c.x + c.w, c.y + c.h, a, white); v(l, b, c.x, c.y + c.h, a, white);
    },
    end(): void { if (n < prev) data.fill(0, n * 24, prev * 24); const m = Math.max(n, prev); if (m) buffer.update(m * 96); prev = n; },
    destroy(): void { mesh.destroy(); shader.destroy(); geometry.destroy(true); }
  };
}

/* Infernum's FireballShader in pixels: a ball of plasma with a torn burning rim whose crisp inner edge is at r */
const ORB = `uniform vec2 uC; uniform float uR, uT, uA; uniform vec3 uPal[8];
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
void main(){
  vec2 p = floor(vP) + 0.5 - uC; float d = length(p), b = bayer(vP);
  vec2 dir = p / max(d, 0.001);
  int s = -1;
  if (d <= uR) {
    vec2 q = p / uR; float z = sqrt(max(0.0, 1.0 - dot(q, q))); vec2 sp = q / (0.45 + z * 0.75);
    float c = n(sp * 3.1 + vec2(uT * 1.1, uT * 0.5)) * 0.62 + n(sp * 7.0 - vec2(uT * 1.7, -uT)) * 0.38;
    float v = abs(c - 0.5) + (b - 0.5) * 0.03;
    s = v < 0.045 ? 6 : 7;
    if (d > uR * 0.66 && c + (d / uR - 0.66) * 1.2 > 0.66) s = 6;
    if (d > uR - max(2.0, uR * 0.09)) s = c > 0.62 ? 6 : 5;
  } else {
    float reach = min(uR * 0.5, 30.0);
    float k = n(dir * 4.2 + vec2(uT * 1.9, -uT * 1.3) - dir * (d - uR) * 0.05) * 0.65 + n(dir * 10.0 - dir * (d * 0.09 - uT * 6.0)) * 0.35;
    float l = 2.0 + reach * smoothstep(0.32, 0.82, k);
    if (d < uR + l) s = d < uR + l * 0.45 + (b - 0.5) * 1.5 ? 3 : 2;
  }
  if (s < 0 || b > uA) discard;
  frag = vec4(uPal[s], 1.0);
}`;
export const SRC = [{ vertex: VERT, fragment: FRAG, name: 'scalShots' }, quadSrc('scalOrb', ORB)];

const KEEP = 8, TAU = Math.PI * 2, GHOST = [0.42, 0.26, 0.13];
/** how strongly a wall or floor this far off is lit, in quarter steps */
const lit = (gap: number): number => Math.ceil(Math.max(0, 1 - gap / 110) * 4) / 4;
/** a shot's last places, newest first, and the way it faces */
interface Trail { id: SheetId; h: Float32Array; n: number; x: number; y: number; a: number; }
const dirOf = (a: number): number => ((Math.round(a / TAU * DIRS) % DIRS) + DIRS) % DIRS;

/** which sheet, by look or tag first and by size after */
function sheetOf(key: string | undefined, k: number, r: number): SheetId {
  if (key === 'arrow' || key === 'flame' || key === 'fist' || key === 'slash' || key === 'shadow') return key;
  if (key === 'demon') return r < 8 ? 'dart' : 'demon';
  if (key === 'soul') return r < 8 ? 'soul' : 'hellblast';
  return k === 2 || key === 'bomb' || key === 'gig' ? 'giga' : k === 1 ? 'fireblast' : k === 3 || k === 5 || key === 'hell' ? 'hellblast' : r < 8 ? 'dart' : 'hellblast';
}
/** 1 (the art itself) while the body is within a quarter of the hurt circle, else repainted to fit it */
const fit = (body: number, r: number): number => (Math.abs(body - 2 * r) <= 0.5 * r ? 1 : Math.max(0.35, Math.min(2.5, Math.round(2 * r / body * 20) / 20)));

/* every sheet at the size the fight's hurt circles ask for. Turning one 32 ways costs up to 35 ms, so they are made
   one a frame while she makes her entrance, not when the first of its kind is fired */
const WANT: readonly (readonly [SheetId, number])[] = [['dart', 5.12], ['hellblast', 11.4], ['giga', 14.2], ['fireblast', 10.2], ['demon', 11.4], ['fist', 5.12], ['slash', 5.12], ['arrow', 5.12], ['soul', 5.12], ['flame', 10.2], ['flame', 11.4], ['shadow', 11.4], ['dart', 4]];

export function makeShots(): Shots {
  let made = 0;
  let atlas: Atlas | null = null, under!: ReturnType<typeof batch>, over!: ReturnType<typeof batch>, floor!: ReturnType<typeof batch>, light!: ReturnType<typeof batch>, f!: Frame;
  const orbs: Quad[] = [], orbBox = new Container(); let no = 0;
  /* by the shot itself: its place in the list moves when another dies */
  let trails = new WeakMap<Shot, Trail>();
  const path = new Float32Array((KEEP + 2) * 2);

  function build(): void {
    atlas = makeAtlas();
    under = batch(4000, atlas.texture.source); over = batch(1200, atlas.texture.source); floor = batch(400, atlas.texture.source); light = batch(800, atlas.texture.source);
    light.mesh.blendMode = 'add';
  }
  build();

  /* path[0..n) runs from the shot back along where it has been; a ribbon of flame over its first `len` px */
  function ribbon(n: number, len: number, w0: number, ramp: RampId, flick: number): void {
    const c = atlas!.strip(flick, ramp); let done = 0;
    for (let i = 0; i + 1 < n && done < len; i++) {
      const ax = path[i * 2], ay = path[i * 2 + 1]; let bx = path[i * 2 + 2], by = path[i * 2 + 3], d = Math.hypot(bx - ax, by - ay);
      if (d < 0.5) continue;
      const nx = -(by - ay) / d, ny = (bx - ax) / d;
      if (done + d > len) { const s = (len - done) / d; bx = ax + (bx - ax) * s; by = ay + (by - ay) * s; d = len - done; }
      const u0 = done / len, u1 = (done + d) / len, wa = w0 * (1 - u0 * 0.75), wb = w0 * (1 - u1 * 0.75);
      under.free(c, Math.round(ax + nx * wa), Math.round(ay + ny * wa), Math.round(bx + nx * wb), Math.round(by + ny * wb),
        Math.round(bx - nx * wb), Math.round(by - ny * wb), Math.round(ax - nx * wa), Math.round(ay - ny * wa), u0 * c.w, u1 * c.w, 1);
      done += d;
    }
  }

  function shot(b: Shot): void {
    const A = atlas!, key = b.look || b.tag, k = b.k || 0, age = b.age === undefined ? 1 : b.age, id = sheetOf(key, k, b.r), def: Def = DEFS[id], ramp: RampId = def.ramp;
    const x = b.x, y = b.y, v2 = b.vx * b.vx + b.vy * b.vy, speed = Math.sqrt(v2);
    let tr = trails.get(b);
    const dx = tr ? x - tr.x : 0, dy = tr ? y - tr.y : 0;
    if (!tr || tr.id !== id || dx * dx + dy * dy > (40 + speed * 0.1) ** 2) trails.set(b, tr = { id, h: new Float32Array(KEEP * 2), n: 0, x, y, a: (b.rot || 0) - (k === 1 || k === 2 || k === 4 ? Math.PI / 2 : 0) });
    else if (v2 <= 16 && dx * dx + dy * dy > 0.09) tr.a = Math.atan2(dy, dx);
    if (v2 > 16) tr.a = Math.atan2(b.vy, b.vx);
    tr.x = x; tr.y = y;
    const H = tr.h, ang = tr.a, fast = v2 > 220 * 220;
    if (fast && (!tr.n || Math.hypot(x - H[0], y - H[1]) >= 5)) { H.copyWithin(2, 0, KEEP * 2 - 2); H[0] = x; H[1] = y; tr.n = Math.min(KEEP, tr.n + 1); }

    /* the rim shows at once; the body takes five ticks to get there */
    if (age < 5 / 60) { under.put(A.ring(Math.max(2, Math.round(b.r)), ramp), x, y); over.put(A.spark(Math.min(4, (age * 60) | 0), ramp), x, y); return; }

    const s = fit(def.body, b.r), va = A.sheet(id, s);
    const fr = id === 'shadow' ? Math.min(def.n - 1, Math.ceil(age * 60 / 8)) : f.still ? 0 : ((f.t * def.fps) | 0) % def.n;
    const cell = va ? va.cells[fr * va.dirs + (va.dirs === 1 ? 0 : dirOf(ang))] : A.core(Math.max(2, Math.round(b.r)), ramp);

    if (fast) {
      /* the way it came: its kept places, or straight back where there are none yet */
      const len = Math.min(age * speed, Math.max(16, Math.min(40, speed * 0.08)));
      let n = 1, got = 0, px = x, py = y; path[0] = x; path[1] = y;
      for (let m = 0; m < tr.n; m++) { const qx = H[m * 2], qy = H[m * 2 + 1], d = Math.hypot(qx - px, qy - py); if (d < 0.5) continue; path[n * 2] = px = qx; path[n * 2 + 1] = py = qy; n++; got += d; }
      if (got < len) { path[n * 2] = px - b.vx / speed * (len - got); path[n * 2 + 1] = py - b.vy / speed * (len - got); n++; }
      ribbon(n, len, Math.max(2.5, Math.min(8, b.r * 0.7)), ramp, f.still ? 0 : ((f.t * 14) | 0) % 3);
      for (let g = 3; g >= 1; g--) {
        let want = g * Math.max(5, Math.min(9, len / 4));
        if (want > len) continue;
        for (let m = 0; m + 1 < n; m++) {
          const ax = path[m * 2], ay = path[m * 2 + 1], d = Math.hypot(path[m * 2 + 2] - ax, path[m * 2 + 3] - ay);
          if (want <= d && d > 0) { under.put(cell, ax + (path[m * 2 + 2] - ax) * want / d, ay + (path[m * 2 + 3] - ay) * want / d, GHOST[g - 1]); break; }
          want -= d;
        }
      }
    }

    const fuse = b.fuse;
    let white = 0;
    if (fuse !== undefined && fuse > 0 && fuse < 20 / 60) white = f.calm || f.still ? 0.35 : ((fuse * 15) | 0) & 1 ? 0 : 0.85;
    over.put(cell, x, y, 1, white);
    /* a small hot heart at the nose, the only thing that blooms; the slow ones pulse */
    const pulse = fast || f.still ? 0 : ((f.t * 4) | 0) & 1, lead = def.nose ? b.r * 0.55 : 0;
    /* not on the skulls and creatures: a white dot eats the face */
    if (def.nose || id === 'flame') light.put(A.core(Math.max(1, Math.round(b.r * 0.16)) + pulse, ramp), x + Math.cos(ang) * lead, y + Math.sin(ang) * lead);

    if (b.r >= 9) {
      /* big ones light what is near them */
      const bx = f.box, rx = Math.min(40, Math.round((12 + b.r * 1.5) / 4) * 4);
      let a = lit(bx.y + bx.h - y); if (a > 0 && y <= bx.y + bx.h) floor.put(A.pool(rx, false, ramp), x, bx.y + bx.h - 3, a);
      a = lit(x - bx.x); if (a > 0 && x >= bx.x) floor.put(A.pool(rx, true, ramp), bx.x + 3, y, a);
      a = lit(bx.x + bx.w - x); if (a > 0 && x <= bx.x + bx.w) floor.put(A.pool(rx, true, ramp), bx.x + bx.w - 3, y, a);
    }
    if (key === 'bomb' && fuse !== undefined && fuse > 0 && fuse < 1.6) {
      /* the reach of its burst, closing as the fuse burns */
      const shut = Math.ceil((1 - fuse / 1.6) * 28), hot = fuse < 0.6 && !f.calm && !f.still && (((fuse * 12) | 0) & 1) === 1;
      const on = A.dot(hot ? 6 : 5, hot ? 'blood' : 'shade'), off = A.dot(2, 'shade');
      for (let m = 0; m < 28; m++) {
        const q = -Math.PI / 2 + m / 28 * TAU, c = m < shut ? on : off;
        under.put(c, x + Math.cos(q) * 56, y + Math.sin(q) * 56); under.put(c, x + Math.cos(q + 0.05) * 56, y + Math.sin(q + 0.05) * 56);
      }
    }
  }

  function burst(x: number, y: number, r: number, k: number): void {
    if (k < 0 || k >= 1) return;
    const A = atlas!, t = k * 48, rb = Math.max(16, Math.min(96, Math.round(r / 8) * 8));
    const i = t < 2 ? 0 : t < 5 ? (f.calm ? 2 : 1) : 3 + Math.min(7, ((t - 5) / 43 * 8) | 0);
    over.put(A.burst(rb, i, 'blood'), x, y);
    if (t >= 2 && t < 5 && !f.calm) light.put(A.core(Math.round(rb * 0.3), 'blood'), x, y);
  }

  function orb(x: number, y: number, r: number, k: number, ramp: RampId = 'blood'): void {
    if (k < 0 || k >= 1) return;
    let q = orbs[no];
    if (!q) {
      q = quad('scalOrb', ORB, { uC: { value: new Float32Array(2), type: 'vec2<f32>' }, uR: { value: 1, type: 'f32' }, uT: { value: 0, type: 'f32' }, uA: { value: 1, type: 'f32' }, uPal: { value: new Float32Array(24), type: 'vec3<f32>', size: 8 } });
      orbs.push(q); orbBox.addChild(q.view);
    }
    no++;
    const grow = Math.min(1, k / 0.14), out = Math.max(0, (k - 0.9) / 0.1), R = Math.max(1, r * (1 - (1 - grow) ** 3) * (1 + out * 0.4));
    const cx = Math.round(x), cy = Math.round(y), half = Math.ceil(R + Math.min(R * 0.5, 30) + 4);
    q.view.visible = true; q.rect(cx - half, cy - half, half * 2, half * 2);
    q.u.uC[0] = cx; q.u.uC[1] = cy; q.u.uR = R; q.u.uT = f.still ? 0 : f.t + no * 3.7; q.u.uA = 1 - out;
    for (let s = 0; s < 8; s++) { const c = RAMP[ramp][s]; q.u.uPal[s * 3] = (c >> 16) / 255; q.u.uPal[s * 3 + 1] = (c >> 8 & 255) / 255; q.u.uPal[s * 3 + 2] = (c & 255) / 255; }
    if (out < 0.6) light.put(atlas!.core(Math.max(2, Math.round(R * 0.4 / 2) * 2), RAMPS.includes(ramp) ? ramp : 'blood'), cx, cy, 0.6);
  }

  function mine(x: number, y: number, vx: number, vy: number, big: boolean, age: number): void {
    const A = atlas!, speed = Math.hypot(vx, vy);
    if (age < 3 / 60) { over.put(A.spark(Math.min(4, 1 + ((age * 60) | 0)), 'soul'), x, y); return; }
    const ang = speed > 1 ? Math.atan2(vy, vx) : -Math.PI / 2, fl = f.still ? 0 : ((f.t * 16) | 0) % 3;
    if (speed > 1) {
      const len = Math.min(age * speed, big ? 26 : 16), back = big ? 6 : 3, sx = x - vx / speed * back, sy = y - vy / speed * back;
      path[0] = sx; path[1] = sy; path[2] = sx - vx / speed * len; path[3] = sy - vy / speed * len;
      ribbon(2, len, big ? 4.5 : 2.5, 'soul', fl);
    }
    over.put(A.mine(big, dirOf(ang), fl), x, y);
    light.put(A.core(big ? 3 : 1, 'soul'), x, y);
  }

  return {
    shot, burst, orb, mine,
    begin(fr: Frame, L: Layers) {
      if (!atlas) build();
      f = fr; no = 0;
      if (made < WANT.length && atlas!.sheet(WANT[made][0], fit(DEFS[WANT[made][0]].body, WANT[made][1]))) made++;
      under.clear(); over.clear(); floor.clear(); light.clear();
      if (orbBox.parent !== L.shots) L.shots.addChild(orbBox);
      if (under.mesh.parent !== L.shots) L.shots.addChild(under.mesh);
      if (over.mesh.parent !== L.shots) L.shots.addChild(over.mesh);
      if (floor.mesh.parent !== L.floor) L.floor.addChild(floor.mesh);
      if (light.mesh.parent !== L.light) L.light.addChild(light.mesh);
    },
    end() {
      for (let i = no; i < orbs.length; i++) orbs[i].view.visible = false;
      under.end(); over.end(); floor.end(); light.end(); atlas!.flush();
    },
    reset() { trails = new WeakMap(); },
    release() {
      if (!atlas) return;
      for (const q of orbs) q.destroy(); orbs.length = 0; orbBox.removeFromParent();
      under.destroy(); over.destroy(); floor.destroy(); light.destroy(); atlas.destroy(); atlas = null;
    }
  };
}
