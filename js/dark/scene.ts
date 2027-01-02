/* The dark in three.js. Draws the sim small (270 lines), then one pass dithers it into black. */
import * as THREE from 'three';
import { BREAKERS, C, CHAIR, D, DOOR, H, PILLAR, SEATS, START, W, at, cellOf, isDuct, mid, open, roof, zone } from './map.ts';
import { makeFoe } from './foe.ts';
import { aboveTex, cabinet, ceiling, doorBlaze, doorWall, ductSkin, eastWall, floor, grateTex, haloTex, paperTex, puddleTex, relayWall, rnd, rough, scuffTex, shadowTex, stencil, switchPlate, tallWall, wall, woodTex } from './paint.ts';
import type { Foe, Sim } from './sim.ts';

const LINES = 270, LILAC = '#B892FF', CYAN = '#5FF2FF', MAG = '#FF3FD0', AMBER = '#FFB85A';
type Bag = { p: number[]; n: number[]; u: number[] };
export type HitKind = 'air' | 'wall' | 'metal' | 'chair' | 'door' | 'wax';
export interface Look { yaw: number; pitch: number; /** 0..1 */ calm: boolean; bright: boolean; }

/* The fog is in here, not in the materials: every pixel walks into the room in steps and collects what the lamp lights up on the way.
   So the thing stands black against lit air, the fog lies on the floor and drifts, and where the lamp does not reach there is nothing. */
const POST = `
precision highp float; uniform sampler2D map, depth; uniform vec2 res, lens; uniform float t, near, fade, calm, lamp; uniform mat4 cam; uniform vec3 from, along, beam, door, glow; varying vec2 v;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bayer(vec2 p){ vec2 a = mod(p, 2.), b = mod(floor(p / 2.), 2.); float x = a.x * 2. + a.y * 3. - a.x * a.y * 4., y = b.x * 2. + b.y * 3. - b.x * b.y * 4.; return (x * 4. + y) / 16.; }
float soft(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main(){
  vec2 px = floor(v * res); float tick = floor(t * mix(20., 2., calm));
  float row = h(vec2(floor(px.y / 3.), tick)), tear = step(1. - near * near * .22, row) * (row - .5) * 26. * near * (1. - calm);
  vec2 uv = (px + .5 + vec2(tear, 0.)) / res; float ca = near * 1.6 / res.x * (1. - calm);
  vec3 c = vec3(texture2D(map, uv + vec2(ca, 0.)).r, texture2D(map, uv).g, texture2D(map, uv - vec2(ca, 0.)).b);
  float deep = 2.4 / (60. - texture2D(depth, uv).r * 59.96);                        /* metres ahead: near .04, far 60 */
  vec3 ray = mat3(cam) * vec3((uv * 2. - 1.) * lens, -1.), eye = cam[3].xyz, lit = vec3(0.); float T = 1., stretch = length(ray), end = min(deep, 32.), j = bayer(px);
  for (int i = 0; i < 14; i++) {
    float s = (float(i) + j) / 14., z = s * s * end, d = 2. * s * end / 14. * stretch; vec3 p = eye + ray * z, l = p - from; float r = length(l);
    vec2 w = p.xz * .55 + vec2(t * .09, -t * .06) + p.y * .35; float lump = soft(w) * .65 + soft(w * 2.3 + 7.) * .35;
    float mist = exp(-max(p.y, 0.) * 1.9) * smoothstep(.3, .75, lump), den = .05 + .2 * lump * lump + .36 * mist;
    float cone = smoothstep(.76, .97, dot(l / r, along));
    lit += T * den * d * (beam * lamp * (cone * smoothstep(2., 10., r) * exp(-r * .07) * .13 + .006 / (1. + r * r)));
    vec3 q = p - door; lit += mix(T, 1., .15) * den * d * glow * step(31.2, p.z) * .02 / (1. + dot(q, q) * .3);
    T *= exp(-den * d * .92);
  }
  c = c * T + lit;
  vec2 q = v - .5; c *= 1. - dot(q, q) * 1.5;
  c = c / (c + .58) * 1.48; c = pow(max(c, 0.), vec3(1. / 2.2)); c = max(c - .035, 0.);
  c *= mix(vec3(.8, .88, 1.16), vec3(1.07, 1., .88), smoothstep(.04, .6, dot(c, vec3(.3, .55, .15))));   /* cold where it is dark, warm where the lamp is */
  c *= 1. - fade;
  c = floor(c * 24. + j) / 24.;
  gl_FragColor = vec4(c, 1.);
}`;

export async function makeScene(canvas: HTMLCanvasElement, sim: Sim) {
  const pic = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const [floorPic, doorPic] = await Promise.all([pic('/img/act123/dark-floor.png'), pic('/img/act123/dark-door.png')]);
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.BasicShadowMap; gl.setPixelRatio(1); gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  const world = new THREE.Scene(); world.background = new THREE.Color(0);
  const cam = new THREE.PerspectiveCamera(74, 16 / 9, 0.04, 60); cam.rotation.order = 'YXZ'; world.add(cam);

  /* ── the building: every still surface goes into one bag per material ── */
  const bags: Record<string, Bag> = {};
  const quad = (k: string, a: number[], b: number[], c: number[], d: number[], n: number[], u0: number, v0: number, u1: number, v1: number) => {
    const g = bags[k] || (bags[k] = { p: [], n: [], u: [] });
    g.p.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) g.n.push(...n); g.u.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };
  const box = (k: string, x: number, y: number, z: number, w: number, h: number, d: number, m = 1.2) => {
    const X = w / 2, Z = d / 2, a = x - X, b = x + X, e = z - Z, f = z + Z, y1 = y + h;
    quad(k, [a, y, f], [b, y, f], [b, y1, f], [a, y1, f], [0, 0, 1], 0, 0, w / m, h / m); quad(k, [b, y, e], [a, y, e], [a, y1, e], [b, y1, e], [0, 0, -1], 0, 0, w / m, h / m);
    quad(k, [b, y, f], [b, y, e], [b, y1, e], [b, y1, f], [1, 0, 0], 0, 0, d / m, h / m); quad(k, [a, y, e], [a, y, f], [a, y1, f], [a, y1, e], [-1, 0, 0], 0, 0, d / m, h / m);
    quad(k, [a, y1, f], [b, y1, f], [b, y1, e], [a, y1, e], [0, 1, 0], 0, 0, w / m, d / m); quad(k, [a, y, e], [b, y, e], [b, y, f], [a, y, f], [0, -1, 0], 0, 0, w / m, d / m);
  };
  const tubes: [any, string][] = [], seats = SEATS.map((s) => ({ x: s.x, z: s.z, yaw: 0, skew: 0 }));
  const sagCables: THREE.Mesh[] = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    if (!open(i, j)) continue;
    const x = i * C, z = j * C, top = roof(i, j), duct = isDuct(i, j), c = at(i, j), X = x + C, Z = z + C, zn = zone(i, j);
    quad(duct ? 'duct' : 'floor', [x, 0, Z], [X, 0, Z], [X, 0, z], [x, 0, z], [0, 1, 0], i, -j, i + 1, 1 - j);
    if (c !== 'S' || Math.abs(x + C / 2 - START.x) > 0.1 || Math.abs(z + C / 2 - START.z) > 0.1) quad(duct ? 'duct' : 'roof', [x, top, z], [X, top, z], [X, top, Z], [x, top, Z], [0, -1, 0], 0, 0, 1, 1);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = at(i + a, j + b), y0 = open(i + a, j + b) ? roof(i + a, j + b) : n === 'D' ? 2.9 : 0;
      if (y0 >= top) continue;
      const mx = x + C / 2 + a * C / 2, mz = z + C / 2 + b * C / 2, tx = -b * -C / 2, tz = a * -C / 2;
      const k = duct ? 'duct' : zn === 'relay' ? 'relay' : zn === 'east' ? 'east' : zn === 'door' ? 'door' : top === H.high ? 'tall' : 'wall';
      const hh = duct ? 1.15 : zn === 'relay' ? 3.5 : top === H.high ? 5.2 : 3;
      const p0 = [mx - tx, y0, mz - tz], p1 = [mx + tx, y0, mz + tz];
      quad(k, p1, p0, [p0[0], top, p0[2]], [p1[0], top, p1[2]], [-a, 0, -b], 0, y0 / hh, 1, top / hh);
    }
    /* duct mouth slat frame so entering/exiting 1.15m ducts reads crisp and cramped */
    if (duct) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (open(i + a, j + b) && !isDuct(i + a, j + b)) {
        const mx = x + C / 2 + a * (C / 2 - 0.08), mz = z + C / 2 + b * (C / 2 - 0.08);
        box('iron', mx, H.low - 0.1, mz, a ? 0.14 : C - 0.08, 0.12, a ? C - 0.08 : 0.14);
        for (const s of [-1, 1]) box('iron', mx + b * (C / 2 - 0.12) * s, 0, mz + a * (C / 2 - 0.12) * s, 0.12, H.low, 0.12);
      }
    }
    if (c === 'I') {
      const m = mid(i, j), r = PILLAR * 2;
      box('tall', m.x, 0, m.z, r, H.high, r, 2.4);
      box('trim', m.x, 0, m.z, r + 0.26, 0.36, r + 0.26);
      box('iron', m.x, 1.18, m.z, r + 0.14, 0.12, r + 0.14);
      box('iron', m.x, 2.65, m.z, r + 0.08, 0.08, r + 0.08);
      box('trim', m.x, 4.6, m.z, r + 0.32, 0.6, r + 0.32);
    }
    /* relay room (breaker 4): cold switchgear cabinets, overhead conduits, riser pipes and steel floor grates */
    if (c === 'r' && j === 6) {
      box('iron', x + C / 2, 3.05, z + 0.5, C, 0.16, 0.16);
      box('wire', x + C / 2, 2.86, z + 0.85, C, 0.08, 0.08);
    }
    if (c === 'r' && (i === 2 || i === 3) && j === 7) {
      quad('grate', [x + 0.2, 0.005, z + 1.55], [X - 0.2, 0.005, z + 1.55], [X - 0.2, 0.005, z + 0.75], [x + 0.2, 0.005, z + 0.75], [0, 1, 0], 0, 0, 2, 1);
    }
    if (c === 'r' && i === 1 && j === 7) {
      const cx = x + 0.34, cz = z + C / 2;
      box('iron', cx, 0, cz, 0.56, 2.45, 0.9, 1.2);
      quad('cab', [cx + 0.285, 0, cz + 0.45], [cx + 0.285, 0, cz - 0.45], [cx + 0.285, 2.45, cz - 0.45], [cx + 0.285, 2.45, cz + 0.45], [1, 0, 0], 0, 0, 1, 1);
      box('iron', cx, 2.45, cz - 0.22, 0.08, 1.05, 0.08); box('iron', cx, 2.45, cz + 0.22, 0.08, 1.05, 0.08);
    }
    if (c === 'r' && i === 1 && j === 6) {
      const cx = x + 0.32, cz = z + 0.55;
      box('iron', cx, 0, cz, 0.5, 1.7, 0.72, 1.2);
      quad('cab', [cx + 0.255, 0, cz + 0.36], [cx + 0.255, 0, cz - 0.36], [cx + 0.255, 1.7, cz - 0.36], [cx + 0.255, 1.7, cz + 0.36], [1, 0, 0], 0, 0, 1, 1);
      box('iron', cx, 1.7, cz, 0.07, 1.8, 0.07);
    }
    /* east hall & west hall overhead cable trays */
    if (zn === 'east' && j === 2 && (i === 15 || i === 18)) box('iron', x + C / 2, 4.5, z + C / 2, C, 0.12, 0.62);
    if (zn === 'west' && j === 2 && (i === 3 || i === 5)) box('iron', x + C / 2, 4.65, z + C / 2, C, 0.14, 0.5);
    /* low baseboard conduit pipes along main central east-west corridor */
    if (c === '.' && j === 8 && i >= 5 && i <= 12) {
      if (!open(i, j - 1)) box('iron', x + C / 2, 0.22, z + 0.09, C, 0.09, 0.09);
      if (!open(i, j + 1)) box('wire', x + C / 2, 0.16, Z - 0.08, C, 0.07, 0.07);
    }
    /* ribs across the corridors: they cut the lamp into slices and tell you how fast you move */
    if (c === '.') for (const [a, b] of [[1, 0], [0, 1]]) {
      if (at(i + a, j + b) !== '.' || open(i + b, j + a) || open(i - b, j - a)) continue;
      const m = mid(i, j), rx = m.x + a * C / 2, rz = m.z + b * C / 2, o = C / 2 - 0.09;
      for (const s of [-1, 1]) box('trim', rx + b * o * s, 0, rz + a * o * s, a ? 0.22 : 0.18, 3, a ? 0.18 : 0.22);
      box('trim', rx, 2.78, rz, a ? 0.22 : C, 0.22, a ? C : 0.22);
      for (const s of [0.5, 0.72, -0.64]) {
        const A = new THREE.Vector3(m.x - a * C / 2 + b * s, 2.76, m.z - b * C / 2 + a * s), B = new THREE.Vector3(rx + b * s, 2.76, rz + a * s), M = A.clone().lerp(B, 0.5); M.y -= 0.1 + rnd() * 0.34;
        tubes.push([new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, M, B), 8, 0.02 + rnd() * 0.015, 4).toNonIndexed(), 'wire']);
      }
    }
  }
  const fl = floor(floorPic), mats: Record<string, any> = {
    wall: new THREE.MeshLambertMaterial({ map: wall() }),
    tall: new THREE.MeshLambertMaterial({ map: tallWall() }),
    relay: new THREE.MeshLambertMaterial({ map: relayWall() }),
    east: new THREE.MeshLambertMaterial({ map: eastWall() }),
    door: new THREE.MeshLambertMaterial({ map: doorWall() }),
    cab: new THREE.MeshLambertMaterial({ map: cabinet() }),
    grate: new THREE.MeshPhongMaterial({ map: grateTex(), specular: '#88a2bc', shininess: 28 }),
    roof: new THREE.MeshLambertMaterial({ map: ceiling() }),
    duct: new THREE.MeshLambertMaterial({ map: ductSkin() }),
    floor: new THREE.MeshLambertMaterial({ map: fl }),
    trim: new THREE.MeshLambertMaterial({ map: rough('#4d455e') }),
    wire: new THREE.MeshLambertMaterial({ color: '#262030' }),
    iron: new THREE.MeshPhongMaterial({ map: rough('#2b2c35'), specular: '#23262e', shininess: 20 })
  };
  for (const [g, k] of tubes) { const b = bags[k] || (bags[k] = { p: [], n: [], u: [] }); b.p.push(...g.attributes.position.array); b.n.push(...g.attributes.normal.array); b.u.push(...g.attributes.uv.array); }

  /* ── subtle environmental storytelling: junction signs, damp puddles, scattered wiring scraps, dangling cables ── */
  const plaque = (label: string, accent: string, x: number, y: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.3), new THREE.MeshLambertMaterial({ map: stencil(label, accent) }));
    m.position.set(x, y, z); m.rotation.y = ry; world.add(m);
  };
  plaque('01 >', '#dcd2f8', 6.5 * C, 1.85, 8 * C + 0.03, 0);
  plaque('< 04', '#f2c46d', 4.5 * C, 1.85, 8 * C + 0.03, 0);
  plaque('02 ^', '#dcd2f8', 11 * C + 0.03, 1.85, 7.5 * C, Math.PI / 2);
  /* electrical junction box with tiny amber status pixel in central corridor & relay room */
  const jbox = (x: number, y: number, z: number, col: string) => {
    const g = new THREE.Group(); g.position.set(x, y, z);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.12), mats.iron));
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.02), new THREE.MeshBasicMaterial({ color: col }));
    led.position.set(0.07, 0.1, 0.065); g.add(led); world.add(g);
  };
  jbox(6.15 * C, 1.5, 8 * C + 0.06, AMBER);
  jbox(2.5 * C, 1.55, 6 * C + 0.06, AMBER);
  /* glossy damp puddles catching the work lamp beam on corridors, relay & waiting entry */
  const pudMat = new THREE.MeshPhongMaterial({ map: puddleTex(), specular: '#90a8c4', shininess: 60, transparent: true, opacity: 0.72, depthWrite: false });
  const pudGeo = new THREE.PlaneGeometry(1.15, 0.9); pudGeo.rotateX(-Math.PI / 2);
  for (const [pi, pj, sx, sz, ry] of [[5.6, 8.5, 1.2, 0.9, 0.3], [2.5, 10.1, 1.0, 0.85, -0.5], [2.8, 7.5, 1.35, 1.1, 0.8], [13.5, 8.4, 0.95, 0.8, 1.1]] as const) {
    const m = new THREE.Mesh(pudGeo, pudMat); m.position.set(pi * C, 0.006, pj * C); m.scale.set(sx, 1, sz); m.rotation.y = ry; m.receiveShadow = true; world.add(m);
  }
  /* crumpled wiring-diagram paper scraps near relay, waiting room & pillars */
  const papMat = new THREE.MeshLambertMaterial({ map: paperTex() });
  const papGeo = new THREE.PlaneGeometry(0.24, 0.3); papGeo.rotateX(-Math.PI / 2);
  for (const [pi, pj, ry] of [[2.2, 7.2, 0.4], [2.6, 7.8, -0.9], [14.7, 8.9, 0.7], [15.4, 9.8, 2.1], [2.8, 3.2, -0.3], [16.2, 14.9, 1.4]] as const) {
    const m = new THREE.Mesh(papGeo, papMat); m.position.set(pi * C, 0.007, pj * C); m.rotation.y = ry; m.receiveShadow = true; world.add(m);
  }
  /* dangling ceiling cables that sag lower & skew after a catch */
  for (const [cx, cz, drop] of [[5.8 * C, 8.5 * C, 0.78], [10.4 * C, 8.5 * C, 0.72], [2.5 * C, 10.6 * C, 0.68], [14.4 * C, 8.5 * C, 0.95]] as const) {
    const cg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.14, -drop * 0.48, 0.06), new THREE.Vector3(-0.06, -drop, -0.05)]), 8, 0.017, 4);
    const cm = new THREE.Mesh(cg, mats.wire); cm.position.set(cx, 2.98, cz); world.add(cm); sagCables.push(cm);
  }
  /* post-catch haunting burnt-wire & wax drag marks revealed only after being caught */
  const scuffs = new THREE.Group(); scuffs.visible = false; world.add(scuffs);
  const scufMat = new THREE.MeshLambertMaterial({ map: scuffTex(), transparent: true, opacity: 0.85, depthWrite: false });
  const scufGeo = new THREE.PlaneGeometry(1.3, 0.9); scufGeo.rotateX(-Math.PI / 2);
  for (const [sx, sz, ry] of [[14.3 * C, 8.5 * C, 0.2], [15.5 * C, 9.4 * C, -0.6], [3.6 * C, 8.5 * C, 0.1], [2.5 * C, 11.4 * C, 1.4], [18.5 * C, 14.5 * C, 0.05]] as const) {
    const m = new THREE.Mesh(scufGeo, scufMat); m.position.set(sx, 0.008, sz); m.rotation.y = ry; scuffs.add(m);
  }
  /* cold industrial ambient bounce inside the relay room (no shadows, tiny range) */
  const relayGlow = new THREE.PointLight('#56b4d6', 1.15, 7.5, 2); relayGlow.position.set(2.3 * C, 2.6, 7.4 * C); world.add(relayGlow);

  /* ── breakers: dark matte cast-iron contact boxes (never blowing out under close beam) & glossy beeswax seals ── */
  const waxMat = new THREE.MeshPhongMaterial({ color: '#655b48', specular: '#4d4638', shininess: 30 });
  const tallow = new THREE.MeshPhongMaterial({ color: '#5c5343', specular: '#3a352a', shininess: 24, side: THREE.DoubleSide, flatShading: true });
  const gripMat = new THREE.MeshPhongMaterial({ color: '#7d2030', specular: '#b86874', shininess: 18 });
  const boxCaseMat = new THREE.MeshLambertMaterial({ map: rough('#23212c') });
  const boxBackMat = new THREE.MeshLambertMaterial({ color: '#110e17' });
  const pilots = BREAKERS.map((b, idx) => {
    const g = new THREE.Group(); g.position.set(b.wx, 1.35, b.wz); g.rotation.y = Math.atan2(b.nx, b.nz); world.add(g);
    const part = (w: number, h: number, d: number, x: number, y: number, z: number, m: any, to: any = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); to.add(o); return o; };
    part(0.64, 0.88, 0.15, 0, 0, 0.075, boxCaseMat);
    part(0.52, 0.52, 0.03, 0, -0.1, 0.155, boxBackMat);
    part(0.08, 0.36, 0.06, -0.16, -0.1, 0.18, mats.wire); part(0.08, 0.36, 0.06, 0.16, -0.1, 0.18, mats.wire);
    /* lever arm: oxidized steel struts + heavy worn oxblood-crimson insulated throw grip */
    const arm = new THREE.Group(); arm.position.set(0, -0.28, 0.2); g.add(arm);
    part(0.045, 0.42, 0.045, -0.16, 0.2, 0, mats.iron, arm); part(0.045, 0.42, 0.045, 0.16, 0.2, 0, mats.iron, arm);
    part(0.46, 0.075, 0.075, 0, 0.42, 0, gripMat, arm);
    part(0.06, 0.09, 0.09, -0.21, 0.42, 0, mats.iron, arm); part(0.06, 0.09, 0.09, 0.21, 0.42, 0, mats.iron, arm);
    /* recessed metal bezel + pilot jewel */
    part(0.13, 0.13, 0.04, 0, 0.3, 0.145, mats.wire);
    const dot = new THREE.MeshBasicMaterial({ color: CYAN }); part(0.085, 0.085, 0.055, 0, 0.3, 0.158, dot);
    /* painted number stencil above each breaker box so rooms read as distinct landmarks */
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.29), new THREE.MeshLambertMaterial({ map: stencil('0' + (idx + 1)) }));
    sign.position.set(0, 0.68, 0.09); g.add(sign);
    /* glossy melted beeswax sealing the contact lever shut until Toby's hammer shatters it */
    const wax = new THREE.Group(), crust = new THREE.Group(); crust.visible = false;
    const blob = (geo: any, x: number, y: number, z: number, sx: number, sy: number, sz: number, to: any = wax) => {
      const m = new THREE.Mesh(geo, waxMat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); to.add(m);
    };
    const sph = new THREE.SphereGeometry(0.064, 7, 5);
    /* one skin of tallow: off the box, out over the lever, and down in runs of uneven length */
    const runs = [0.03, 0.2, 0.09, 0.3, 0.05, 0.14, 0.42, 0.12, 0.05, 0.24, 0.1, 0.34, 0.16, 0.04, 0.18, 0.02], drape = new THREE.PlaneGeometry(1, 1, runs.length - 1, 6), q = drape.attributes.position;
    for (let k = 0; k < q.count; k++) {
      const c = k % runs.length, v = Math.floor(k / runs.length) / 6, x = (c / (runs.length - 1) - 0.5) * 0.4, sag = 0.018 * Math.sin(c * 2.1 + v * 5);
      if (v < 0.5) q.setXYZ(k, x * (1.06 - v * 0.2), 0.19 - v * 0.34 + sag, 0.165 + v * 0.86);
      else { const w = (v - 0.5) * 2; q.setXYZ(k, x, 0.03 - w * (0.07 + runs[c]) + sag * (1 - w), 0.6 - 0.02 * w); }
    }
    const skinned = drape.toNonIndexed(); skinned.computeVertexNormals(); wax.add(new THREE.Mesh(skinned, tallow));
    /* broken residual wax crumbs left around the box edges after smashing */
    for (const [dx, dy, s] of [[-0.22, -0.26, 0.5], [0.22, -0.24, 0.45], [-0.17, 0.18, 0.42], [0.19, 0.12, 0.38]] as const) blob(sph, dx, dy, 0.17, s, s * 0.7, 0.35, crust);
    g.add(wax, crust);
    const light = new THREE.PointLight(CYAN, 0, 5.4, 2.0); light.position.set(0, 0.32, 0.65); g.add(light);
    box('wire', b.wx + b.nx * 0.05, 2.18, b.wz + b.nz * 0.05, 0.08, Math.max(0.1, roof(b.i, b.j) - 2.18), 0.08);
    return { arm, dot, light, wax, crust, k: 0, v: 0, pop: 0 };
  });

  /* ── chairs with slatted backs and floor contact shadows ── */
  const chair = new THREE.BufferGeometry(); {
    const own = bags.trim; bags.trim = { p: [], n: [], u: [] };
    box('trim', 0, 0.42, 0, 0.5, 0.06, 0.5);
    box('trim', -0.24, 0.46, -0.22, 0.05, 0.56, 0.06); box('trim', -0.24, 0.46, 0.22, 0.05, 0.56, 0.06);
    box('trim', -0.24, 0.62, 0, 0.04, 0.12, 0.42); box('trim', -0.24, 0.84, 0, 0.04, 0.14, 0.42);
    for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) box('trim', a, 0, b, 0.05, 0.42, 0.05);
    chair.setAttribute('position', new THREE.Float32BufferAttribute(bags.trim.p, 3)); chair.setAttribute('normal', new THREE.Float32BufferAttribute(bags.trim.n, 3)); chair.setAttribute('uv', new THREE.Float32BufferAttribute(bags.trim.u, 2)); bags.trim = own;
  }
  const rows = new THREE.InstancedMesh(chair, mats.trim, seats.length); rows.castShadow = rows.receiveShadow = true; rows.frustumCulled = false; world.add(rows);
  const shTex = shadowTex();
  const shGeo = new THREE.PlaneGeometry(0.76, 0.76); shGeo.rotateX(-Math.PI / 2);
  const seatShadows = new THREE.InstancedMesh(shGeo, new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0.92, depthWrite: false }), seats.length);
  seatShadows.frustumCulled = false; world.add(seatShadows);

  /* ── the waiting room: ~2,000 physical wall switches with subtle per-bulb variance & ripple bloom ── */
  const spots: any[] = [], O = new THREE.Object3D();
  const pilotPalette = [new THREE.Color('#ccb4ff'), new THREE.Color('#b698ff'), new THREE.Color('#9ecbff'), new THREE.Color('#d8c4ff'), new THREE.Color('#6f5b99')];
  const popCol = new THREE.Color('#f7f0ff'), off1 = new THREE.Color('#17121e'), tmpCol = new THREE.Color();
  for (let j = 7; j < 12; j++) for (let i = 14; i < 22; i++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const m = mid(i, j), br = BREAKERS[0], from = open(i + a, j + b) ? roof(i + a, j + b) + 0.15 : 0;   /* over a doorway too */
    if (from > 4.6) continue;
    for (let u = 0; u < 10; u++) for (let v = 0; v < 17; v++) {
      const s = (u - 4.5) * 0.24, x = m.x + a * (C / 2 - 0.015) + b * s, z = m.z + b * (C / 2 - 0.015) + a * s, y = 0.4 + v * 0.27;
      if (y < from || Math.hypot(x - br.wx, z - br.wz) < 0.55 || rnd() < 0.04) continue;
      const r = rnd(), col = r < 0.09 ? pilotPalette[4] : pilotPalette[Math.floor(rnd() * 4)];
      spots.push({ x, y, z, r: Math.atan2(-a, -b), on: false, d: Math.hypot(x - br.wx, y - 1.4, z - br.wz), col, flash: 0 });
    }
  }
  const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.115, 0.175, 0.022), new THREE.MeshLambertMaterial({ map: switchPlate() }), spots.length);
  const levers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.044, 0.072), new THREE.MeshBasicMaterial(), spots.length);
  const lever = (k: number) => {
    const s = spots[k];
    if (s.on) { tmpCol.copy(s.col).lerp(popCol, s.flash); levers.setColorAt(k, tmpCol); }
    else levers.setColorAt(k, off1);
    O.position.set(s.x, s.y, s.z); O.rotation.set(0, s.r, 0); O.translateZ(0.03); O.rotateX(s.on ? -0.7 : 0.7); O.updateMatrix(); levers.setMatrixAt(k, O.matrix);
  };
  spots.forEach((s, k) => { O.position.set(s.x, s.y, s.z); O.rotation.set(0, s.r, (rnd() - 0.5) * 0.08); O.updateMatrix(); plates.setMatrixAt(k, O.matrix); lever(k); });
  /** every chair turned towards one place, grounded with a floor contact shadow */
  const sit = (tx?: number, tz?: number, twist = 0) => {
    seats.forEach((s, k) => {
      s.skew = twist && k % 3 === 1 ? ((k % 2 ? 1 : -1) * (0.24 + (k % 5) * 0.06)) * Math.min(1, twist) : 0;
      s.yaw = (tx === undefined ? Math.PI / 2 : Math.atan2(-(tz! - s.z), tx - s.x)) + s.skew;
      O.position.set(s.x, 0, s.z); O.rotation.set(0, s.yaw, 0); O.updateMatrix(); rows.setMatrixAt(k, O.matrix);
      O.position.set(s.x, 0.004, s.z); O.rotation.set(0, s.yaw, 0); O.updateMatrix(); seatShadows.setMatrixAt(k, O.matrix);
    });
    rows.instanceMatrix.needsUpdate = seatShadows.instanceMatrix.needsUpdate = true;
  }; sit();
  levers.frustumCulled = plates.frustumCulled = false; world.add(plates, levers);
  /* soft eerie twilight glow from ~2,000 lit pilot lights once the wave washes across the waiting room */
  const waitGlow = new THREE.PointLight('#9e84f0', 0, 16, 1.5); waitGlow.position.set(17.8 * C, 2.7, 9.2 * C); world.add(waitGlow);

  /* ── the door: blazing cyan-vs-magenta threshold, zero floor gap, iconic wax-free clicker ── */
  const dx = DOOR.i * C, dz = DOOR.z, dt = new THREE.Texture(doorPic); dt.magFilter = THREE.NearestFilter; dt.colorSpace = THREE.SRGBColorSpace; dt.needsUpdate = true;
  const doorMat = new THREE.MeshLambertMaterial({ map: dt, transparent: true, emissive: '#541446', emissiveMap: dt, side: THREE.DoubleSide });
  const hinge = new THREE.Group(); hinge.position.set(dx - 0.04, 0, dz - 1); world.add(hinge);
  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.89), doorMat); leaf.position.set(0, 1.44, 1); leaf.rotation.y = -Math.PI / 2; hinge.add(leaf);
  /* threshold floor extension + metallic sill so the open doorway never exposes a black floor void */
  quad('floor', [dx - 0.02, 0.002, dz + 1.2], [dx + 0.9, 0.002, dz + 1.2], [dx + 0.9, 0.002, dz - 1.2], [dx - 0.02, 0.002, dz - 1.2], [0, 1, 0], 0, 0, 0.4, 1);
  box('iron', dx - 0.02, 0, dz, 0.16, 0.028, 2.15);
  const blaze = new THREE.Mesh(new THREE.PlaneGeometry(C, 2.94), new THREE.MeshBasicMaterial({ map: doorBlaze(), fog: false }));
  blaze.position.set(dx + 0.56, 1.46, dz); blaze.rotation.y = -Math.PI / 2; blaze.visible = false; world.add(blaze);
  /* iconic Inter-Conexion on-and-off wax-free clicker cartridge perched cleanly inside the blazing threshold above the subtitle */
  const clicker = new THREE.Group(); clicker.position.set(dx + 0.28, 0.036, dz + 0.04); clicker.rotation.y = 0.58; clicker.scale.setScalar(1.14); clicker.visible = false; world.add(clicker);
  let clickerTaken = false;
  const cDark = new THREE.MeshPhongMaterial({ color: '#1d1828', specular: '#766b96', shininess: 30 });
  const cFace = new THREE.MeshPhongMaterial({ color: '#f0eaff', specular: '#ffffff', shininess: 22 });
  const cBrass = new THREE.MeshPhongMaterial({ color: '#d4a64a', specular: '#fff0be', shininess: 55 });
  const cSwitch = new THREE.MeshBasicMaterial({ color: CYAN });
  const cPart = (w: number, h: number, d: number, x: number, y: number, z: number, m: any, rx = 0) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; clicker.add(o); return o;
  };
  cPart(0.18, 0.045, 0.28, 0, 0.025, 0, cDark);          /* beveled dark matte housing */
  cPart(0.15, 0.02, 0.24, 0, 0.052, 0, cFace);           /* crisp ivory Cosmolight faceplate */
  cPart(0.085, 0.022, 0.11, 0, 0.062, -0.01, cDark);     /* recessed rocker well */
  const cRocker = cPart(0.065, 0.04, 0.082, 0, 0.08, -0.015, cSwitch, -0.28); /* glowing cyan toggle paddle */
  cPart(0.02, 0.016, 0.06, -0.042, 0.024, 0.16, cBrass); /* brass contact prongs */
  cPart(0.02, 0.016, 0.06, 0.042, 0.024, 0.16, cBrass);
  cPart(0.016, 0.01, 0.016, 0, 0.063, -0.095, mats.iron); cPart(0.016, 0.01, 0.016, 0, 0.063, 0.095, mats.iron);
  const cShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.44), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0.82, depthWrite: false }));
  cShadow.rotation.x = -Math.PI / 2; cShadow.position.y = 0.003; clicker.add(cShadow);
  for (const s of [-1, 1]) box('trim', dx, 0, dz + s * 1.12, 0.3, 3, 0.24); box('iron', dx, 2.86, dz, 0.3, 0.3, 2.5);   /* iron casts no shadow: the light comes in above it */
  const doorGlow = new THREE.PointLight(MAG, 6.2, 12.5, 1.75); doorGlow.position.set(dx - 1.15, 1.55, dz); world.add(doorGlow);

  const dawn = new THREE.SpotLight('#9ef2fc', 0, 36, 0.68, 0.42, 1.05); dawn.position.set(dx + 1.6, 3.6, dz); dawn.target.position.set(dx - 13, 0.2, dz); dawn.castShadow = true; dawn.shadow.mapSize.set(1024, 1024); dawn.shadow.camera.near = 0.3; dawn.shadow.bias = -0.004; world.add(dawn, dawn.target);
  /* you, for the shadow only: clear head, neck gap, shoulders, legs, left lamp & right hammer silhouette */
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), body = new THREE.Group(); world.add(body);
  for (const [w, h, d, x, y, z, rz] of [
    [0.2, 0.54, 0.4, 0, 1.04, 0, 0], [0.1, 0.12, 0.1, 0, 1.36, 0, 0], [0.22, 0.28, 0.24, 0, 1.58, 0, 0],
    [0.12, 0.76, 0.12, 0, 0.38, -0.15, 0], [0.12, 0.76, 0.12, 0, 0.38, 0.15, 0],
    [0.1, 0.48, 0.1, -0.12, 1.02, -0.32, 0.32], [0.1, 0.48, 0.1, -0.14, 1.04, 0.32, -0.35],
    [0.06, 0.28, 0.16, -0.28, 1.18, 0.36, -0.15]
  ] as const) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ghost); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true; body.add(m); }

  /* ── where you fell in: recessed dark smashed Cosmolight bezel shaft, snapped terminals & wax shards ── */
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.76, 3.2, 4, 1, true, Math.PI / 4), new THREE.MeshBasicMaterial({ color: LILAC, transparent: true, opacity: 0.036, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  shaft.position.set(START.x, 1.62, START.z); world.add(shaft);
  const above = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.06), new THREE.MeshBasicMaterial({ map: aboveTex(), fog: false })); above.position.set(START.x, 4.35, START.z); above.rotation.x = Math.PI / 2; world.add(above);
  const sky = new THREE.PointLight('#a884ff', 5.0, 7.2, 1.85); sky.position.set(START.x, 2.85, START.z); world.add(sky);
  for (const [a, b, w, d] of [[0, -1, C, 0.72], [0, 1, C, 0.72], [-1, 0, 0.72, C], [1, 0, 0.72, C]]) box('trim', START.x + a * (C / 2 - 0.36), 3, START.z + b * (C / 2 - 0.36), w, 0.12, d);
  /* 4 dark vertical recessed shaft walls above the ceiling lip so looking up reads as a real broken switch housing */
  const hs = 0.49;
  quad('roof', [START.x - hs, 3.05, START.z - hs], [START.x + hs, 3.05, START.z - hs], [START.x + hs, 4.36, START.z - hs], [START.x - hs, 4.36, START.z - hs], [0, 0, 1], 0, 0, 1, 1);
  quad('roof', [START.x + hs, 3.05, START.z + hs], [START.x - hs, 3.05, START.z + hs], [START.x - hs, 4.36, START.z + hs], [START.x + hs, 4.36, START.z + hs], [0, 0, -1], 0, 0, 1, 1);
  quad('roof', [START.x - hs, 3.05, START.z + hs], [START.x - hs, 3.05, START.z - hs], [START.x - hs, 4.36, START.z - hs], [START.x - hs, 4.36, START.z + hs], [1, 0, 0], 0, 0, 1, 1);
  quad('roof', [START.x + hs, 3.05, START.z - hs], [START.x + hs, 3.05, START.z + hs], [START.x + hs, 4.36, START.z + hs], [START.x + hs, 4.36, START.z - hs], [-1, 0, 0], 0, 0, 1, 1);
  /* fractured Cosmolight faceplate collar tabs flush-anchored into the ceiling rim + wall-mounted snapped copper contacts */
  const shardMat = new THREE.MeshLambertMaterial({ color: '#463f58' });
  for (const [ox, oz, rx, rz, w, d] of [[-0.56, -0.06, 0, -0.08, 0.24, 0.54], [0.56, 0.08, 0, 0.07, 0.24, 0.58], [0.06, -0.56, 0.08, 0, 0.52, 0.24], [-0.1, 0.56, -0.07, 0, 0.48, 0.24]] as const) {
    const chunk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), shardMat); chunk.position.set(START.x + ox, 3.01, START.z + oz); chunk.rotation.set(rx, 0, rz); world.add(chunk);
  }
  for (const [ox, oz, rz] of [[-0.45, 0.18, -0.52], [0.45, -0.22, 0.56]] as const) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.035), cBrass); blade.position.set(START.x + ox, 3.12, START.z + oz); blade.rotation.z = rz; world.add(blade);
  }
  for (const [ox, oz, curve, len] of [[-0.28, -0.16, 0.18, 0.88], [0.24, 0.14, -0.2, 0.72], [-0.08, 0.28, 0.12, 0.56]] as const) {
    const pEnd = new THREE.Vector3(START.x + ox + curve * 0.45, 3.1 - len, START.z + oz - 0.06);
    const wgeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(START.x + ox, 3.25, START.z + oz), new THREE.Vector3(START.x + ox + curve, 3.1 - len * 0.5, START.z + oz + 0.09), pEnd]), 9, 0.02, 4);
    world.add(new THREE.Mesh(wgeo, mats.wire));
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.03), cBrass); tip.position.copy(pEnd); world.add(tip);
  }
  /* shattered Cosmolight bezel debris & glossy melted candle-wax puddles directly below the smashed switch */
  for (const [ox, oz, rw, rd, rot] of [[-0.26, -0.68, 0.44, 0.32, 0.4], [0.24, -0.98, 0.36, 0.26, -0.6], [-0.06, 0.32, 0.26, 0.2, 0.9]] as const) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(rw * 0.55, rw * 0.65, 0.026, 7), waxMat); p.scale.z = rd / rw; p.position.set(START.x + ox, 0.013, START.z + oz); p.rotation.y = rot; p.receiveShadow = true; world.add(p);
  }
  for (const [ox, oz, rw, rd, rot] of [[-0.4, -0.82, 0.3, 0.17, 0.5], [0.36, -1.12, 0.26, 0.15, -0.4], [0.06, -0.58, 0.22, 0.23, 1.1], [-0.16, -1.24, 0.18, 0.13, 0.2]] as const) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.032, rd), shardMat); s.position.set(START.x + ox, 0.018, START.z + oz); s.rotation.set(0.08, rot, -0.05); s.receiveShadow = true; world.add(s);
  }

  for (const k in bags) {
    const b = bags[k], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    const m = new THREE.Mesh(g, mats[k]); m.receiveShadow = true; m.castShadow = k === 'trim' || k === 'tall' || k === 'wall'; world.add(m);
  }

  /* ── left hand: caged incandescent work lamp with brass collar, soft halo & zero unlit artifacts ── */
  const hand = new THREE.Group(); cam.add(hand);
  const part = (g: any, m: any, x: number, y: number, z: number, rx = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); hand.add(o); return o; };
  const cloth = new THREE.MeshLambertMaterial({ color: '#08070b' }), cuff = new THREE.MeshLambertMaterial({ color: '#0c0a10' }), glove = new THREE.MeshLambertMaterial({ color: '#17131b' });   /* this near the bulb anything lighter burns out */
  const cage = new THREE.MeshPhongMaterial({ color: '#0d0b11', specular: '#3a3444', shininess: 32 }), brassMat = new THREE.MeshPhongMaterial({ color: '#2e2415', specular: '#5a4a30', shininess: 48 });
  part(new THREE.BoxGeometry(0.088, 0.082, 0.24), cloth, 0.008, -0.138, 0.16, 0.3);
  part(new THREE.BoxGeometry(0.096, 0.088, 0.048), cuff, 0.006, -0.102, 0.062, 0.24);
  part(new THREE.BoxGeometry(0.078, 0.074, 0.08), glove, 0, -0.058, 0.012, 0.18);
  for (let k = 0; k < 4; k++) part(new THREE.BoxGeometry(0.086, 0.017, 0.032), glove, 0.012, -0.082 + k * 0.02, -0.032, 0.14);
  part(new THREE.CylinderGeometry(0.022, 0.025, 0.2, 8), cage, 0, -0.03, -0.01);
  part(new THREE.CylinderGeometry(0.048, 0.034, 0.042, 8), brassMat, 0, 0.082, -0.01);
  const bulb = new THREE.MeshBasicMaterial({ color: '#fff3d6' }); part(new THREE.SphereGeometry(0.028, 8, 6), bulb, 0, 0.132, -0.01);
  const haloMat = new THREE.SpriteMaterial({ map: haloTex(), color: '#ffdfaa', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
  const halo = new THREE.Sprite(haloMat); halo.position.set(0, 0.132, -0.01); halo.scale.set(0.24, 0.24, 1); hand.add(halo);
  for (let k = 0; k < 3; k++) { const r = part(new THREE.TorusGeometry(0.052, 0.0045, 4, 12), cage, 0, 0.106 + k * 0.035, -0.01, Math.PI / 2); r.scale.setScalar(k === 2 ? 0.74 : 1); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; part(new THREE.CylinderGeometry(0.0038, 0.0038, 0.115, 4), cage, Math.cos(a) * 0.05, 0.136, -0.01 + Math.sin(a) * 0.05); }
  part(new THREE.TorusGeometry(0.018, 0.0035, 4, 8, Math.PI * 1.4), cage, 0, 0.205, -0.01, 0, 0.3);   /* wire hang-hook */
  /* warm tungsten-ivory primary beam + warm local lamp spill so left lamp naturally cross-lights the cage and hammer */
  const beam = new THREE.SpotLight('#f2dfc2', 0, 32, 0.66, 0.85, 1.3); beam.castShadow = true; beam.shadow.mapSize.set(1024, 1024); beam.shadow.camera.near = 0.25; beam.shadow.bias = -0.004; world.add(beam, beam.target);
  const spill = new THREE.PointLight('#d8b896', 0, 6.2, 1.6); world.add(spill);

  /* ── right hand: Toby's claw hammer — hickory grain, forged steel bevels, twin curved claws, wax smear ── */
  const rhand = new THREE.Group(); cam.add(rhand);
  const wood = new THREE.MeshLambertMaterial({ map: woodTex() });
  const steel = new THREE.MeshPhongMaterial({ color: '#9a9eb4', specular: '#ffe4b8', shininess: 48 });
  const rpart = (g: any, m: any, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); rhand.add(o); return o; };
  /* the wrist bends in a swing, or the cut end of the sleeve comes up into view */
  const fore = new THREE.Group(); fore.position.set(0, -0.08, 0.04); rhand.add(fore);
  fore.add(rpart(new THREE.BoxGeometry(0.086, 0.082, 0.22), cloth, 0.016, -0.058, 0.11, 0.26), rpart(new THREE.BoxGeometry(0.094, 0.088, 0.046), cuff, 0.012, -0.022, 0.018, 0.22));
  rpart(new THREE.BoxGeometry(0.076, 0.074, 0.08), glove, 0, -0.058, 0.012, 0.18);
  rpart(new THREE.BoxGeometry(0.026, 0.032, 0.058), glove, -0.042, -0.038, -0.008, -0.2, 0.25); /* thumb */
  for (let k = 0; k < 4; k++) rpart(new THREE.BoxGeometry(0.072, 0.016, 0.028), glove, -0.01, -0.082 + k * 0.019, -0.028, 0.12);
  rpart(new THREE.BoxGeometry(0.027, 0.34, 0.035), wood, 0, 0.082, -0.015, -0.08);
  /* forged head: collar, waisted neck, round beveled face with dried candle-wax trace, twin curved claws */
  rpart(new THREE.BoxGeometry(0.042, 0.048, 0.054), steel, 0, 0.242, -0.024, -0.08);
  rpart(new THREE.CylinderGeometry(0.019, 0.023, 0.055, 8), steel, 0, 0.252, -0.068, Math.PI / 2 - 0.08);
  rpart(new THREE.CylinderGeometry(0.028, 0.024, 0.032, 8), steel, 0, 0.255, -0.104, Math.PI / 2 - 0.08);
  rpart(new THREE.BoxGeometry(0.036, 0.034, 0.022), waxMat, -0.008, 0.264, -0.114, -0.08, 0.2, 0.18); /* dried Cosmolight wax smudge */
  for (const sx of [-0.012, 0.012]) {
    rpart(new THREE.BoxGeometry(0.013, 0.026, 0.055), steel, sx, 0.254, 0.026, 0.24, sx * 2.5);
    rpart(new THREE.BoxGeometry(0.011, 0.018, 0.052), steel, sx * 1.15, 0.236, 0.068, 0.62, sx * 3.2);
  }

  /* ── pooled tactile impact VFX: 3D tumbling wax chips + directional sparks/dust puffs ── */
  const CHIPS = 18;
  const chipMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.036, 0), waxMat, CHIPS);
  chipMesh.frustumCulled = false; chipMesh.visible = false; world.add(chipMesh);
  const chipPos = Array.from({ length: CHIPS }, () => new THREE.Vector3()), chipVel = Array.from({ length: CHIPS }, () => new THREE.Vector3());
  const chipRot = Array.from({ length: CHIPS }, () => new THREE.Euler()), chipSpin = Array.from({ length: CHIPS }, () => new THREE.Vector3());
  let chipLife = 0;

  const PARTS = 36, pPos = new Float32Array(PARTS * 3), pCol = new Float32Array(PARTS * 3);
  const pVel = Array.from({ length: PARTS }, () => new THREE.Vector3()), pAge = new Float32Array(PARTS), pMax = new Float32Array(PARTS), pGrav = new Float32Array(PARTS);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const sparks = new THREE.Points(pg, new THREE.PointsMaterial({ size: 2.8, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
  sparks.frustumCulled = false; sparks.visible = false; world.add(sparks);
  let pCursor = 0, pActive = false;
  function emitPart(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, g: number, b: number, life: number, grav: number) {
    const k = pCursor; pCursor = (pCursor + 1) % PARTS;
    pPos[k * 3] = x; pPos[k * 3 + 1] = y; pPos[k * 3 + 2] = z;
    pVel[k].set(vx, vy, vz); pCol[k * 3] = r; pCol[k * 3 + 1] = g; pCol[k * 3 + 2] = b;
    pAge[k] = life; pMax[k] = life; pGrav[k] = grav; pActive = true; sparks.visible = true;
  }

  let swingT = 0, swingHit = false, trauma = 0, surgeT = 0, doorShake = 0, entrySpark = 2.4;
  function swing(x?: number, y?: number, z?: number, kind: HitKind | boolean = 'air', nx = 0, nz = 0) {
    const k: HitKind = kind === true ? 'wax' : kind === false ? 'door' : kind;
    swingT = 1; swingHit = k !== 'air';
    const add = k === 'wax' ? 0.48 : k === 'door' ? 0.34 : k === 'metal' ? 0.24 : k === 'wall' || k === 'chair' ? 0.18 : 0.04;
    trauma = Math.min(1, trauma + add);
    if (k === 'door') doorShake = 1;
    if (x === undefined || y === undefined || z === undefined) return;
    if (k === 'wax') {
      chipLife = 1.35; chipMesh.visible = true;
      for (let i = 0; i < CHIPS; i++) {
        chipPos[i].set(x + (rnd() - 0.5) * 0.22, y + (rnd() - 0.5) * 0.24, z + (rnd() - 0.5) * 0.22);
        chipVel[i].set(nx * (0.9 + rnd() * 1.4) + (rnd() - 0.5) * 2.4, 0.8 + rnd() * 2.2, nz * (0.9 + rnd() * 1.4) + (rnd() - 0.5) * 2.4);
        chipRot[i].set(rnd() * 6, rnd() * 6, rnd() * 6); chipSpin[i].set((rnd() - 0.5) * 14, (rnd() - 0.5) * 14, (rnd() - 0.5) * 14);
      }
      /* golden wax dust + crisp electric contact arc sparks */
      for (let i = 0; i < 12; i++) emitPart(x + (rnd() - 0.5) * 0.18, y + (rnd() - 0.5) * 0.18, z + (rnd() - 0.5) * 0.18, nx * 0.8 + (rnd() - 0.5) * 1.6, 0.2 + rnd() * 0.9, nz * 0.8 + (rnd() - 0.5) * 1.6, 0.95, 0.78, 0.42, 0.55 + rnd() * 0.3, 1.4);
      for (let i = 0; i < 8; i++) emitPart(x, y + 0.08, z, nx * (1.2 + rnd() * 1.8) + (rnd() - 0.5) * 2.2, 0.5 + rnd() * 2.0, nz * (1.2 + rnd() * 1.8) + (rnd() - 0.5) * 2.2, 0.58, 0.96, 1.0, 0.32 + rnd() * 0.2, 7.5);
    } else if (k === 'metal' || k === 'door') {
      const mcol = k === 'door' ? [1.0, 0.58, 0.92] : [1.0, 0.84, 0.52];
      for (let i = 0; i < 11; i++) emitPart(x, y, z, nx * (1.1 + rnd() * 1.8) + (rnd() - 0.5) * 2.0, 0.4 + rnd() * 1.8, nz * (1.1 + rnd() * 1.8) + (rnd() - 0.5) * 2.0, mcol[0], mcol[1], mcol[2], 0.28 + rnd() * 0.24, 7.2);
    } else if (k === 'wall' || k === 'chair') {
      for (let i = 0; i < 10; i++) emitPart(x + (rnd() - 0.5) * 0.08, y + (rnd() - 0.5) * 0.08, z + (rnd() - 0.5) * 0.08, nx * (0.4 + rnd() * 0.7) + (rnd() - 0.5) * 0.9, 0.1 + rnd() * 0.6, nz * (0.4 + rnd() * 0.7) + (rnd() - 0.5) * 0.9, 0.72, 0.66, 0.82, 0.48 + rnd() * 0.28, 0.9);
    }
  }
  /** fast ray-march against walls, breakers, door, pillars and chairs for free hammer swings */
  function hitTest(you: { x: number; z: number; eye: number }, yaw: number, pitch: number): { hit: boolean; kind: HitKind; x: number; y: number; z: number; nx: number; nz: number } {
    const cp = Math.cos(pitch), dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp;
    let px = you.x, py = you.eye, pz = you.z;
    for (let d = 0.25; d <= 1.85; d += 0.1) {
      const x = you.x + dx * d, y = you.eye + dy * d, z = you.z + dz * d;
      for (let k = 0; k < BREAKERS.length; k++) {
        const b = BREAKERS[k];
        if (Math.hypot(x - b.wx, z - b.wz) < 0.42 && Math.abs(y - 1.35) < 0.5) return { hit: true, kind: sim.thrown[k] ? 'metal' : 'wax', x: b.wx + b.nx * 0.2, y: 1.35, z: b.wz + b.nz * 0.2, nx: b.nx, nz: b.nz };
      }
      if (y <= 0.06) return { hit: true, kind: zone(...cellOf(x, z)) === 'relay' ? 'metal' : 'wall', x, y: 0.06, z, nx: 0, nz: 0 };
      const [i, j] = cellOf(x, z), top = roof(i, j);
      if (y >= top - 0.06) return { hit: true, kind: isDuct(i, j) ? 'metal' : 'wall', x, y: top - 0.06, z, nx: 0, nz: 0 };
      for (const s of SEATS) if (y < 0.98 && Math.abs(x - s.x) < CHAIR + 0.08 && Math.abs(z - s.z) < CHAIR + 0.08) return { hit: true, kind: 'chair', x, y, z, nx: -dx, nz: -dz };
      if (at(i, j) === 'I') { const m = mid(i, j); if (Math.abs(x - m.x) < PILLAR + 0.06 && Math.abs(z - m.z) < PILLAR + 0.06) return { hit: true, kind: 'metal', x: px, y: py, z: pz, nx: -dx, nz: -dz }; }
      if (!open(i, j)) {
        const nx = Math.abs(x - px) > Math.abs(z - pz) ? (px < x ? -1 : 1) : 0, nz = nx ? 0 : (pz < z ? -1 : 1);
        const zn = zone(...cellOf(px, pz));
        const kind: HitKind = at(i, j) === 'D' ? 'door' : (zn === 'relay' || zn === 'duct') ? 'metal' : 'wall';
        return { hit: true, kind, x: px, y: py, z: pz, nx, nz };
      }
      px = x; py = y; pz = z;
    }
    return { hit: false, kind: 'air', x: you.x + dx * 1.1, y: you.eye + dy * 1.1, z: you.z + dz * 1.1, nx: -dx, nz: -dz };
  }

  const foe = makeFoe(); world.add(foe.root);
  const N = 160, dust = new Float32Array(N * 3), dustA = new Float32Array(N * 3); for (let k = 0; k < N * 3; k++) dust[k] = rnd() * 9;
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); dg.setAttribute('color', new THREE.BufferAttribute(dustA, 3));
  const motes = new THREE.Points(dg, new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); motes.frustumCulled = false; world.add(motes);

  /* ── the pass ── */
  const rt = new THREE.WebGLRenderTarget(480, LINES, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(480, LINES) });
  const u: Record<string, { value: any }> = { map: { value: rt.texture }, res: { value: new THREE.Vector2(480, LINES) }, t: { value: 0 }, near: { value: 0 }, fade: { value: 0 }, calm: { value: 0 },
    depth: { value: rt.depthTexture }, lens: { value: new THREE.Vector2() }, cam: { value: cam.matrixWorld }, lamp: { value: 0 }, from: { value: new THREE.Vector3() }, along: { value: new THREE.Vector3() }, beam: { value: new THREE.Color() }, door: { value: new THREE.Vector3(DOOR.i * C - 0.5, 1.5, DOOR.z) }, glow: { value: new THREE.Color() } };
  const post = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: POST, depthTest: false })));
  /* a phone held upright keeps 270 across instead of down, and sees taller, not narrower */
  let slim = 1;
  function size() {
    const a = innerWidth / innerHeight, w = a < 1 ? LINES : Math.round(LINES * a), tall = a < 1 ? Math.round(LINES / a) : LINES;
    gl.setSize(w, tall, false); rt.setSize(w, tall); u.res.value.set(w, tall); cam.aspect = w / tall; cam.fov = Math.min(104, Math.max(74, Math.atan(0.6 / cam.aspect) * 360 / Math.PI)); cam.updateProjectionMatrix(); const k = Math.tan(cam.fov * Math.PI / 360); u.lens.value.set(k * cam.aspect, k); slim = Math.min(1, k * cam.aspect);
  }
  size();

  const warmBeam = new THREE.Color('#f2dfc2'), hot = new THREE.Color('#ff8a42'), warmBulb = new THREE.Color('#fff1d4'), darkBulb = new THREE.Color('#000000');
  const fx = { lamp: 0, want: 1, fade: 0, /** being caught shows its face */ face: true }, aim = new THREE.Vector3(), dir = new THREE.Vector3(), at3 = new THREE.Vector3();
  const ghostly: Foe = { mood: 'off', x: 0, z: 0, yaw: Math.PI / 2, d: 3, walked: 0, held: false, t: 0 };
  let swayY = 0, swayP = 0, oldYaw = 0, oldPitch = 0, first = true, litCount = 0;

  function draw(dt: number, L: Look) {
    const y = sim.you, f = sim.foe, t = sim.t, caught = sim.caught > 0 && fx.face, calm = L.calm ? 1 : 0;
    const heat = sim.lamp.heat, bob = calm ? 0 : Math.min(1, y.speed / 3), ph = y.walked * 3.6;
    const breath = calm ? 0 : Math.sin(t * 1.45), ductTuck = y.duct ? 1 : 0;
    cam.position.set(y.x, y.eye + Math.sin(ph) * 0.035 * bob, y.z);
    trauma = Math.max(0, trauma - dt * 2.4);
    const shk = calm ? 0 : trauma * trauma;
    cam.rotation.set(L.pitch + Math.sin(t * 47) * 0.034 * shk, L.yaw + Math.sin(ph / 2) * 0.004 * bob + Math.sin(t * 39) * 0.026 * shk, Math.sin(ph / 2) * 0.006 * bob + Math.sin(t * 53) * 0.042 * shk);
    /* in the light of the door there is only its shadow, a step behind you and much too long */
    const shade = sim.open > 0.5; foe.shade(shade);
    if (shade) { const lag = 1 - Math.exp(-dt * 2.2), sx = Math.min(y.x + 0.25, DOOR.i * C - 2.7), sz = DOOR.z + (y.z - DOOR.z) * 0.5 - 0.75; if (ghostly.mood === 'off') { ghostly.x = sx; ghostly.z = sz; ghostly.mood = 'stalk'; } const mx = (sx - ghostly.x) * lag, mz = (sz - ghostly.z) * lag; ghostly.x += mx; ghostly.z += mz; ghostly.walked += Math.hypot(mx, mz); }
    foe.pose(t + (caught ? 1.1 - sim.caught : 0), shade ? ghostly : f, !!calm, caught);
    if (caught) {                                                  /* it has you: its face, as near as a face can be */
      const k = 1.1 - sim.caught; foe.head.getWorldPosition(at3); at3.y += 0.28;
      dir.set(-Math.sin(f.yaw), -0.1, -Math.cos(f.yaw)).multiplyScalar(0.74).add(at3); cam.position.lerp(dir, Math.min(1, k * 6)); cam.lookAt(at3);
      if (!calm) cam.rotation.z += Math.sin(k * 90) * 0.05;
    }
    cam.updateMatrixWorld();
    /* the lamp is heavy: it follows the look a little late, breathes quietly, and tucks down inside ducts */
    swayY += (L.yaw - oldYaw) * 0.55; swayP += (L.pitch - oldPitch) * 0.55; oldYaw = L.yaw; oldPitch = L.pitch; if (first) { swayY = swayP = 0; first = false; }
    swayY *= Math.exp(-dt * 7.5); swayP *= Math.exp(-dt * 7.5); swayY = Math.max(-0.5, Math.min(0.5, swayY));
    /* four-phase hammer curve: anticipation -> fast whip snap -> brief micro hit-stop -> damped settle */
    if (swingT > 0) swingT = Math.max(0, swingT - dt * 2.9);
    const sp = 1 - swingT;
    let sw = 0, swRoll = 0, swYaw = 0;
    if (swingT > 0) {
      if (calm) sw = Math.sin(sp * Math.PI) * 0.55;
      else if (sp < 0.18) { const k = sp / 0.18; sw = -0.36 * k * k; swRoll = -0.18 * k; }
      else if (sp < 0.34) { const k = (sp - 0.18) / 0.16; sw = -0.36 + 1.56 * (1 - Math.pow(1 - k, 3)); swRoll = -0.18 + 0.42 * k; swYaw = 0.24 * k; }
      else if (swingHit && sp < 0.42) { sw = 1.2 - (sp - 0.34) * 1.4; swRoll = 0.24; swYaw = 0.24; } /* tactile micro hit-stop */
      else { const k = (sp - (swingHit ? 0.42 : 0.34)) / (swingHit ? 0.58 : 0.66); const e = Math.pow(1 - k, 2.2); sw = (swingHit ? 1.08 : 1.2) * e * Math.cos(k * 2.1); swRoll = 0.24 * e; swYaw = 0.24 * e; }
    }
    const counterDip = sw * 0.018;
    hand.position.set(-0.31 * slim + swayY * 0.15 + Math.sin(ph / 2) * 0.011 * bob, -0.255 + breath * 0.004 - Math.abs(Math.sin(ph / 2)) * 0.013 * bob - ductTuck * 0.055 - counterDip - (caught ? 0.32 : 0), -0.5);
    hand.rotation.set(0.06 - swayP * 0.28 + breath * 0.012, 0.08 - swayY * 0.55, 0.08 + sw * 0.05);
    rhand.position.set(0.32 * slim + swayY * 0.12 - Math.sin(ph / 2) * 0.01 * bob - sw * 0.12, -0.27 - breath * 0.0035 - Math.abs(Math.sin(ph / 2)) * 0.012 * bob - ductTuck * 0.055 - (caught ? 0.34 : 0) + sw * 0.04, -0.52 - sw * 0.11);
    fore.rotation.x = Math.max(0, sw) * 0.95;
    rhand.rotation.set(-0.2 - swayP * 0.24 - sw * 0.86, -0.22 - swayY * 0.48 + swYaw, 0.1 - swRoll * 0.85);

    /* update 3D tumbling wax chips & spark/dust pool */
    if (chipLife > 0) {
      chipLife = Math.max(0, chipLife - dt);
      const sc = Math.min(1, chipLife * 1.8);
      for (let i = 0; i < CHIPS; i++) {
        chipVel[i].y -= 8.8 * dt;
        chipPos[i].addScaledVector(chipVel[i], dt);
        if (chipPos[i].y < 0.024) { chipPos[i].y = 0.024; chipVel[i].y *= -0.34; chipVel[i].x *= 0.68; chipVel[i].z *= 0.68; chipSpin[i].multiplyScalar(0.7); }
        chipRot[i].x += chipSpin[i].x * dt; chipRot[i].y += chipSpin[i].y * dt; chipRot[i].z += chipSpin[i].z * dt;
        O.position.copy(chipPos[i]); O.rotation.copy(chipRot[i]); O.scale.setScalar(sc * (0.7 + (i % 4) * 0.22)); O.updateMatrix();
        chipMesh.setMatrixAt(i, O.matrix);
      }
      chipMesh.instanceMatrix.needsUpdate = true;
      if (chipLife <= 0) chipMesh.visible = false;
    }
    /* subtle occasional electrical spark from snapped entry wires overhead (never in calm mode) */
    if (!calm && Math.hypot(y.x - START.x, y.z - START.z) < 7) {
      entrySpark -= dt;
      if (entrySpark <= 0) {
        entrySpark = 3.2 + rnd() * 5.5;
        for (let i = 0; i < 3; i++) emitPart(START.x + 0.14, 2.38, START.z + 0.08, (rnd() - 0.5) * 0.9, -0.2 - rnd() * 0.5, (rnd() - 0.5) * 0.9, 0.72, 0.95, 1.0, 0.45 + rnd() * 0.25, 3.2);
      }
    }
    if (pActive) {
      let alive = false;
      for (let i = 0; i < PARTS; i++) {
        if (pAge[i] > 0) {
          pAge[i] = Math.max(0, pAge[i] - dt);
          pVel[i].y -= pGrav[i] * dt;
          pPos[i * 3] += pVel[i].x * dt; pPos[i * 3 + 1] = Math.max(0.015, pPos[i * 3 + 1] + pVel[i].y * dt); pPos[i * 3 + 2] += pVel[i].z * dt;
          if (pAge[i] > 0) alive = true;
          else { pPos[i * 3 + 1] = -99; }
        }
      }
      pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
      if (!alive) { pActive = false; sparks.visible = false; }
    }

    /* lamp intensity + single smooth power-surge brownout (<2 Hz, calm-safe) */
    fx.lamp += ((sim.lit() ? fx.want : 0) - fx.lamp) * Math.min(1, dt * (sim.lit() ? 7 : 22));
    if (surgeT > 0) surgeT = Math.max(0, surgeT - dt);
    const surge = calm || surgeT <= 0 ? 1 : 1 - 0.48 * Math.sin((surgeT / 0.55) * Math.PI);
    const sag = calm ? 0 : Math.max(0, Math.sin(t * 9.5) * Math.sin(t * 4.3));
    const lamp = fx.lamp * surge * (1 - (1 - calm) * 0.3 * Math.max(0, Math.sin(t * 1.9) * Math.sin(t * 0.73) * Math.sin(t * 5.1))) * (1 + heat * 0.34 - Math.max(0, heat - 0.45) * (0.7 + sag * 1.05));
    beam.position.copy(at3.set(-0.22, -0.1, -0.22).applyMatrix4(cam.matrixWorld));
    aim.set(-swayY * 3.1, -0.05 - swayP * 2.9, -6).applyMatrix4(cam.matrixWorld); beam.target.position.copy(aim); beam.target.updateMatrixWorld();
    beam.color.copy(warmBeam).lerp(hot, heat * 0.72);
    beam.intensity = 42 * lamp * (L.bright ? 1.65 : 1);
    spill.position.copy(at3.set(-0.18, 0.03, -0.46).applyMatrix4(cam.matrixWorld));
    spill.color.copy(warmBeam).lerp(hot, heat * 0.65);
    spill.intensity = (y.duct ? 0.3 : 0.34) * lamp * (L.bright ? 1.55 : 1);
    /* unlit lamp goes pure #000000 so no stray speckled sphere ever floats in dark void shots (gap.png / hall.png) */
    if (lamp <= 0.04) bulb.color.setHex(0x000000);
    else bulb.color.copy(darkBulb).lerp(warmBulb, Math.min(1, lamp * 1.15)).lerp(hot, heat * 0.75 * Math.min(1, lamp));
    halo.visible = lamp > 0.04; haloMat.opacity = Math.min(0.76, lamp * 0.76); haloMat.color.copy(warmBulb).lerp(hot, heat * 0.75);

    /* breakers: damped spring lever snap, cyan slow pulse while dead, bright pop -> steady violet once thrown */
    pilots.forEach((p, k) => {
      const done = sim.thrown[k], target = done ? 1 : 0;
      p.v += (target - p.k) * Math.min(1, dt * 16) * 14; p.v *= Math.exp(-dt * 9); p.k = Math.max(-0.08, Math.min(1.16, p.k + p.v * dt));
      p.arm.rotation.x = 0.95 - p.k * 0.95; p.wax.visible = !done; p.crust.visible = done;
      if (done && p.pop > 0) p.pop = Math.max(0, p.pop - dt * 2.2);
      const b = done ? 1 + p.pop * 0.9 : calm ? 0.6 : Math.pow(Math.max(0, Math.sin(t * 1.9 + k)), 4);
      p.dot.color.set(done ? LILAC : CYAN).lerp(popCol, done ? p.pop * 0.7 : 0).multiplyScalar(0.18 + 0.82 * Math.min(1.5, b));
      p.light.color.set(done ? LILAC : CYAN); p.light.intensity = (done ? 2.1 : 1.55) * b;
    });

    /* waiting-room ~2,000-switch radial wave with brief bright electric pop per switch */
    let switchDirty = false;
    if (wave >= 0) {
      wave += dt;
      let n = 0;
      spots.forEach((s, k) => {
        if (!s.on && s.d < wave * 9.2) { s.on = true; s.flash = 1; litCount++; lever(k); n++; }
        else if (s.flash > 0) { s.flash = Math.max(0, s.flash - dt * 3.8); lever(k); n++; }
      });
      if (n) switchDirty = true;
      else if (wave > 3.2) wave = -1;
    } else if (spots.some((s) => s.flash > 0)) {
      spots.forEach((s, k) => { if (s.flash > 0) { s.flash = Math.max(0, s.flash - dt * 3.8); lever(k); switchDirty = true; } });
    }
    waitGlow.intensity += ((litCount / Math.max(1, spots.length)) * 1.65 - waitGlow.intensity) * Math.min(1, dt * 3);

    flips.length = 0;
    if (f.mood !== 'off' && f.mood !== 'gone' && !f.held && wave < 0 && t > nextFlip) {
      nextFlip = t + 0.07 + rnd() * 0.25; const close = spots.filter((s) => s.on && Math.hypot(s.x - f.x, s.z - f.z) < 1.9);
      if (close.length) {
        const s = close[Math.floor(rnd() * close.length)]; s.on = false; s.flash = 0; litCount = Math.max(0, litCount - 1);
        lever(spots.indexOf(s)); switchDirty = true; flips.push(s);
      }
    }
    if (switchDirty) levers.instanceMatrix.needsUpdate = levers.instanceColor.needsUpdate = true;

    /* door hall: locked rattle wobble, blazing cyan-vs-magenta spill, glinting clicker on threshold */
    if (doorShake > 0) doorShake = Math.max(0, doorShake - dt * 3.4);
    const o = sim.open, rattle = calm || o > 0.02 ? 0 : Math.sin(doorShake * 38) * 0.026 * doorShake;
    hinge.rotation.y = o * o * (3 - 2 * o) * 1.78 + rattle;
    blaze.visible = o > 0;
    clicker.visible = o > 0.05 && !clickerTaken;
    if (clicker.visible) {
      clicker.rotation.y = 0.52 + (calm ? 0 : Math.sin(t * 2.1) * 0.09);
      cRocker.scale.setScalar(calm ? 1 : 1 + Math.sin(t * 3.2) * 0.04);
    }
    doorGlow.color.set(o > 0.05 ? CYAN : MAG);
    dawn.intensity = 130 * Math.max(0, o - 0.08); dawn.castShadow = o > 0;
    body.visible = o > 0; body.position.set(y.x, 0, y.z); body.rotation.y = L.yaw + Math.PI / 2;
    doorGlow.intensity = o > 0.05 ? 4 + 3 * o : calm ? 6.2 : 6.2 + Math.sin(t * 1.3) * 1.2;

    const P = dg.attributes.position.array; cam.getWorldDirection(dir);
    for (let k = 0; k < N; k++) {
      const w = (v: number, c: number) => c + (((v - c) % 9) + 13.5) % 9 - 4.5, x = w(dust[k * 3] + t * 0.05, cam.position.x), yy = w(dust[k * 3 + 1] - t * 0.03, cam.position.y), z = w(dust[k * 3 + 2], cam.position.z);
      P[k * 3] = x; P[k * 3 + 1] = yy; P[k * 3 + 2] = z; at3.set(x, yy, z).sub(cam.position); const l = at3.length(), a = at3.dot(dir) / (l || 1), b = Math.max(0, (a - 0.85) * 5) * Math.max(0, 1 - l / 4.8) * lamp * 0.34; dustA[k * 3] = b * 0.95; dustA[k * 3 + 1] = b * 0.84; dustA[k * 3 + 2] = b * 0.72;
    }
    dg.attributes.position.needsUpdate = dg.attributes.color.needsUpdate = true;
    u.t.value = t + (caught ? 1.1 - sim.caught : 0); u.near.value = caught ? 0.35 : 0;
    u.lamp.value = lamp * (L.bright ? 1.5 : 1); u.from.value.copy(beam.position); u.along.value.copy(aim).sub(beam.position).normalize(); u.beam.value.copy(beam.color); u.glow.value.copy(doorGlow.color).multiplyScalar(doorGlow.intensity);
    u.fade.value = fx.fade; u.calm.value = calm;
    gl.setRenderTarget(rt); gl.render(world, cam); gl.setRenderTarget(null); gl.render(post, flat);
  }

  let wave = -1, nextFlip = 0; const flips: any[] = [];
  /** unmistakably haunting environmental shifts after each catch */
  function change(times: number, tx: number, tz: number) {
    sit(tx, tz, times);
    if (times >= 1) {
      sky.intensity = Math.max(1.0, 5.2 - times * 1.6);
      (shaft.material as any).opacity = Math.max(0.01, 0.038 - times * 0.011);
      scuffs.visible = true;
      sagCables.forEach((cm, idx) => { cm.scale.y = 1 + Math.min(0.65, times * 0.25); cm.rotation.z = (idx % 2 ? 1 : -1) * Math.min(0.32, times * 0.14); });
    }
    if (times >= 2 && spots.length) {
      /* coherent clawed dark streaks swept across the switch wall instead of uniform random noise */
      let n = 0;
      spots.forEach((s, k) => {
        const streak = Math.sin(s.x * 0.9 + s.z * 0.7 + s.y * 1.8) + Math.cos(s.y * 2.3 - s.x * 0.5);
        if (streak > 0.72 && s.on) { s.on = false; s.flash = 0; litCount = Math.max(0, litCount - 1); lever(k); n++; }
      });
      if (n) levers.instanceMatrix.needsUpdate = levers.instanceColor.needsUpdate = true;
    }
  }
  function takeClicker() {
    if (clickerTaken) return;
    clickerTaken = true; clicker.visible = false;
    for (let i = 0; i < 10; i++) emitPart(dx + 0.28, 0.16, dz + 0.04, (rnd() - 0.5) * 1.4, 0.4 + rnd() * 1.2, (rnd() - 0.5) * 1.4, 0.42, 0.96, 1.0, 0.42 + rnd() * 0.25, 1.2);
  }
  /** something heavy came down, far away: the lamp sags and the ceiling lets go of some dust */
  function quake() {
    trauma = Math.max(trauma, 0.36); surgeT = 0.55; const y = sim.you, top = roof(...cellOf(y.x, y.z)) - 0.05;
    for (let k = 0; k < 22; k++) { const a = rnd() * 6.28, r = 0.8 + rnd() * 3, x = y.x + Math.cos(a) * r, z = y.z + Math.sin(a) * r; if (open(...cellOf(x, z))) emitPart(x, top, z, (rnd() - 0.5) * 0.2, -rnd() * 0.4, (rnd() - 0.5) * 0.2, 0.34, 0.31, 0.36, 1.6 + rnd(), 1.1); }
  }
  function surge(idx?: number) { surgeT = 0.55; if (idx !== undefined && pilots[idx]) pilots[idx].pop = 1; }
  function free() { world.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { if ((m as any).map) (m as any).map.dispose(); (m as any).dispose(); } }); rt.dispose(); gl.dispose(); gl.forceContextLoss(); }
  return { draw, size, free, fx, /** switches that went off this frame, on their own */ flips, sit, change, swing, hitTest, surge, quake, takeClicker, /** every switch in the waiting room goes up, from the breaker outwards */ ripple() { wave = 0; }, info: () => gl.info.render };
}
