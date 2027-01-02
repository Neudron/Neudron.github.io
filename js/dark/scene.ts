/* The dark in three.js. Draws the sim small (270 lines), then one pass dithers it into black. */
import * as THREE from 'three';
import { BREAKERS, C, D, DOOR, H, PILLAR, SEATS, START, W, at, isDuct, mid, open, roof, zone } from './map.ts';
import { makeFoe } from './foe.ts';
import { cabinet, ceiling, doorWall, ductSkin, eastWall, floor, relayWall, rnd, rough, stencil, tallWall, wall } from './paint.ts';
import type { Sim } from './sim.ts';

const LINES = 270, LILAC = '#B892FF', CYAN = '#5FF2FF', MAG = '#FF3FD0';
type Bag = { p: number[]; n: number[]; u: number[] };
export interface Look { yaw: number; pitch: number; /** 0..1 */ calm: boolean; bright: boolean; }

const POST = `
precision highp float; uniform sampler2D map; uniform vec2 res; uniform float t, near, fade, red, calm; varying vec2 v;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bayer(vec2 p){ vec2 a = mod(p, 2.), b = mod(floor(p / 2.), 2.); float x = a.x * 2. + a.y * 3. - a.x * a.y * 4., y = b.x * 2. + b.y * 3. - b.x * b.y * 4.; return (x * 4. + y) / 16.; }
void main(){
  vec2 px = floor(v * res); float tick = floor(t * mix(20., 2., calm));
  float row = h(vec2(floor(px.y / 3.), tick)), tear = step(1. - near * near * .22, row) * (row - .5) * 26. * near * (1. - calm);
  vec2 uv = (px + .5 + vec2(tear, 0.)) / res; float ca = near * 1.6 / res.x * (1. - calm);
  vec3 c = vec3(texture2D(map, uv + vec2(ca, 0.)).r, texture2D(map, uv).g, texture2D(map, uv - vec2(ca, 0.)).b);
  vec2 q = v - .5; c *= 1. - dot(q, q) * 1.15;
  c = c / (c + .62) * 1.5; c = pow(max(c, 0.), vec3(1. / 2.2)); c = max(c - .035, 0.);
  c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * vec3(1., .22, .2), red * .55);
  vec2 cell = floor(px / (h(floor(px / 24.) + tick) < .25 ? vec2(3., 1.) : vec2(1.))); float n = h(cell + tick * 7.13), lim = near * near * mix(.1, .02, calm) * h(floor(px / vec2(40., 9.)) + tick * 3.1);
  if (n < lim) { float k = h(cell + tick + 1.); c = mix(c, (k < .5 ? vec3(.93, .88, 1.) : k < .8 ? vec3(.6, .45, .95) : vec3(.9, .16, .14)) * (.3 + .5 * near), .85); }
  c *= 1. - fade;
  c = floor(c * 22. + bayer(px)) / 22.;
  gl_FragColor = vec4(c, 1.);
}`;

export async function makeScene(canvas: HTMLCanvasElement, sim: Sim) {
  const pic = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const [floorPic, doorPic] = await Promise.all([pic('/img/act123/dark-floor.png'), pic('/img/act123/dark-door.png')]);
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.BasicShadowMap; gl.setPixelRatio(1); gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  const world = new THREE.Scene(); world.background = new THREE.Color(0); world.fog = new THREE.FogExp2(0x000000, 0.055);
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
  const tubes: [any, string][] = [], seats = SEATS.map((s) => ({ x: s.x, z: s.z, yaw: 0 }));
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
    if (c === 'I') {
      const m = mid(i, j), r = PILLAR * 2;
      box('tall', m.x, 0, m.z, r, H.high, r, 2.4); box('trim', m.x, 0, m.z, r + 0.24, 0.34, r + 0.24); box('trim', m.x, 1.2, m.z, r + 0.1, 0.1, r + 0.1); box('trim', m.x, 4.6, m.z, r + 0.3, 0.6, r + 0.3);
    }
    /* relay room (breaker 4): overhead conduit pipes and floor grate channels so it reads unmistakably */
    if (c === 'r' && j === 6) {
      box('iron', x + C / 2, 3.05, z + 0.5, C, 0.16, 0.16);
      box('wire', x + C / 2, 2.86, z + 0.85, C, 0.08, 0.08);
    }
    if (c === 'r' && i === 1 && j === 7) {
      const cx = x + 0.34, cz = z + C / 2;
      box('iron', cx, 0, cz, 0.56, 2.45, 0.9, 1.2);
      quad('cab', [cx + 0.285, 0, cz + 0.45], [cx + 0.285, 0, cz - 0.45], [cx + 0.285, 2.45, cz - 0.45], [cx + 0.285, 2.45, cz + 0.45], [1, 0, 0], 0, 0, 1, 1);
    }
    if (c === 'r' && i === 1 && j === 6) {
      const cx = x + 0.32, cz = z + 0.55;
      box('iron', cx, 0, cz, 0.5, 1.7, 0.72, 1.2);
      quad('cab', [cx + 0.255, 0, cz + 0.36], [cx + 0.255, 0, cz - 0.36], [cx + 0.255, 1.7, cz - 0.36], [cx + 0.255, 1.7, cz + 0.36], [1, 0, 0], 0, 0, 1, 1);
    }
    /* east hall overhead cable tray landmark */
    if (zn === 'east' && j === 2 && (i === 15 || i === 18)) box('iron', x + C / 2, 4.5, z + C / 2, C, 0.12, 0.62);
    /* ribs across the corridors: they cut the lamp into slices and tell you how fast you move */
    if (c === '.') for (const [a, b] of [[1, 0], [0, 1]]) {
      if (at(i + a, j + b) !== '.' || open(i + b, j + a) || open(i - b, j - a)) continue;
      const m = mid(i, j), rx = m.x + a * C / 2, rz = m.z + b * C / 2, o = C / 2 - 0.09;
      for (const s of [-1, 1]) box('trim', rx + b * o * s, 0, rz + a * o * s, a ? 0.22 : 0.18, 3, a ? 0.18 : 0.22);
      box('trim', rx, 2.78, rz, a ? 0.22 : C, 0.22, a ? C : 0.22);
      for (const s of [0.5, 0.72, -0.64]) {
        const A = new THREE.Vector3(m.x - a * C / 2 + b * s, 2.76, m.z - b * C / 2 + a * s), B = new THREE.Vector3(rx + b * s, 2.76, rz + a * s), M = A.clone().lerp(B, 0.5); M.y -= 0.1 + rnd() * 0.32;
        tubes.push([new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, M, B), 8, 0.02 + rnd() * 0.014, 4).toNonIndexed(), 'wire']);
      }
    }
  }
  const fl = floor(floorPic), mats: Record<string, any> = {
    wall: { map: wall() }, tall: { map: tallWall() }, relay: { map: relayWall() }, east: { map: eastWall() }, door: { map: doorWall() }, cab: { map: cabinet() },
    roof: { map: ceiling() }, duct: { map: ductSkin() }, floor: { map: fl }, trim: { map: rough('#544c66') }, wire: { color: '#2a2234' }, iron: { map: rough('#847a98') }
  };
  for (const k in mats) mats[k] = new THREE.MeshLambertMaterial(mats[k]);
  for (const [g, k] of tubes) { const b = bags[k] || (bags[k] = { p: [], n: [], u: [] }); b.p.push(...g.attributes.position.array); b.n.push(...g.attributes.normal.array); b.u.push(...g.attributes.uv.array); }

  /* ── breakers ── */
  const pilots = BREAKERS.map((b, idx) => {
    const g = new THREE.Group(); g.position.set(b.wx, 1.35, b.wz); g.rotation.y = Math.atan2(b.nx, b.nz); world.add(g);
    const part = (w: number, h: number, d: number, x: number, y: number, z: number, m: any, to: any = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); to.add(o); return o; };
    part(0.62, 0.86, 0.14, 0, 0, 0.07, mats.iron); part(0.5, 0.5, 0.03, 0, -0.1, 0.15, mats.trim); part(0.07, 0.34, 0.06, -0.16, -0.1, 0.18, mats.wire); part(0.07, 0.34, 0.06, 0.16, -0.1, 0.18, mats.wire);
    const arm = new THREE.Group(); arm.position.set(0, -0.28, 0.2); g.add(arm); part(0.04, 0.4, 0.04, -0.16, 0.2, 0, mats.iron, arm); part(0.04, 0.4, 0.04, 0.16, 0.2, 0, mats.iron, arm); part(0.44, 0.07, 0.07, 0, 0.42, 0, new THREE.MeshLambertMaterial({ color: '#c8324a' }), arm);
    const dot = new THREE.MeshBasicMaterial({ color: CYAN }); part(0.08, 0.08, 0.05, 0, 0.3, 0.15, dot);
    /* painted number stencil above each breaker box so rooms read as distinct landmarks */
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.29), new THREE.MeshLambertMaterial({ map: stencil('0' + (idx + 1)) }));
    sign.position.set(0, 0.68, 0.09); g.add(sign);
    /* melted candle wax sealing each jammed contact lever shut until hammered free */
    const waxMat = new THREE.MeshLambertMaterial({ color: '#cf9f4c' }), wax = new THREE.Group();
    const blob = (g: any, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const m = new THREE.Mesh(g, waxMat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); wax.add(m);
    };
    const sph = new THREE.SphereGeometry(0.06, 7, 5), drop = new THREE.CylinderGeometry(0.014, 0.008, 1, 5);
    blob(sph, -0.08, -0.2, 0.22, 1.9, 0.72, 0.65); blob(sph, 0.09, -0.21, 0.22, 1.7, 0.68, 0.6); blob(sph, 0, -0.18, 0.23, 1.3, 0.8, 0.62);
    blob(sph, -0.16, 0.03, 0.2, 0.9, 1.5, 0.55); blob(sph, 0.16, 0.09, 0.19, 0.85, 1.25, 0.52); blob(sph, 0.01, 0.13, 0.21, 1.6, 0.62, 0.55);
    for (const [dx, dy, len] of [[-0.14, -0.32, 0.22], [-0.02, -0.36, 0.3], [0.12, -0.3, 0.18], [0.17, -0.06, 0.2]] as const) {
      blob(drop, dx, dy, 0.215, 1, len, 1); blob(sph, dx, dy - len / 2, 0.215, 0.36, 0.42, 0.36);
    }
    g.add(wax);
    const light = new THREE.PointLight(CYAN, 0, 5, 2); light.position.set(0, 0.3, 0.45); g.add(light);
    box('wire', b.wx + b.nx * 0.05, 2.18, b.wz + b.nz * 0.05, 0.08, Math.max(0.1, roof(b.i, b.j) - 2.18), 0.08);
    return { arm, dot, light, wax, k: 0 };
  });
  const chair = new THREE.BufferGeometry(); {
    const own = bags.trim; bags.trim = { p: [], n: [], u: [] };
    box('trim', 0, 0.42, 0, 0.5, 0.06, 0.5); box('trim', -0.24, 0.46, 0, 0.05, 0.55, 0.5); for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) box('trim', a, 0, b, 0.05, 0.42, 0.05);
    chair.setAttribute('position', new THREE.Float32BufferAttribute(bags.trim.p, 3)); chair.setAttribute('normal', new THREE.Float32BufferAttribute(bags.trim.n, 3)); chair.setAttribute('uv', new THREE.Float32BufferAttribute(bags.trim.u, 2)); bags.trim = own;
  }
  const rows = new THREE.InstancedMesh(chair, mats.trim, seats.length); rows.castShadow = rows.receiveShadow = true; rows.frustumCulled = false; world.add(rows);
  /* ── the waiting room: every wall is switches, every switch is off ── */
  const spots: any[] = [], O = new THREE.Object3D();
  for (let j = 7; j < 12; j++) for (let i = 14; i < 22; i++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const m = mid(i, j), br = BREAKERS[0], from = open(i + a, j + b) ? roof(i + a, j + b) + 0.15 : 0;   /* over a doorway too */
    if (from > 4.6) continue;
    for (let u = 0; u < 10; u++) for (let v = 0; v < 17; v++) {
      const s = (u - 4.5) * 0.24, x = m.x + a * (C / 2 - 0.015) + b * s, z = m.z + b * (C / 2 - 0.015) + a * s, y = 0.4 + v * 0.27;
      if (y < from || Math.hypot(x - br.wx, z - br.wz) < 0.55 || rnd() < 0.04) continue;
      spots.push({ x, y, z, r: Math.atan2(-a, -b), on: false, d: Math.hypot(x - br.wx, y - 1.4, z - br.wz) });
    }
  }
  const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.17, 0.02), new THREE.MeshLambertMaterial({ color: '#5f5770' }), spots.length);
  const levers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.032, 0.045, 0.07), new THREE.MeshBasicMaterial(), spots.length);
  const on1 = new THREE.Color('#b99aff'), off1 = new THREE.Color('#191420');   /* each has a pilot light, as switches do that you must find at night */
  const lever = (k: number) => { const s = spots[k]; levers.setColorAt(k, s.on ? on1 : off1); O.position.set(s.x, s.y, s.z); O.rotation.set(0, s.r, 0); O.translateZ(0.03); O.rotateX(s.on ? -0.7 : 0.7); O.updateMatrix(); levers.setMatrixAt(k, O.matrix); };
  spots.forEach((s, k) => { O.position.set(s.x, s.y, s.z); O.rotation.set(0, s.r, (rnd() - 0.5) * 0.08); O.updateMatrix(); plates.setMatrixAt(k, O.matrix); lever(k); });
  /** every chair turned towards one place */
  const sit = (tx?: number, tz?: number) => { seats.forEach((s, k) => { s.yaw = tx === undefined ? Math.PI / 2 : Math.atan2(-(tz! - s.z), tx - s.x); O.position.set(s.x, 0, s.z); O.rotation.set(0, s.yaw, 0); O.updateMatrix(); rows.setMatrixAt(k, O.matrix); }); rows.instanceMatrix.needsUpdate = true; }; sit();
  levers.frustumCulled = plates.frustumCulled = false; world.add(plates, levers);

  /* ── the door: the one colour down here, with the wax-free clicker glinting on the threshold ── */
  const dx = DOOR.i * C, dz = DOOR.z, dt = new THREE.Texture(doorPic); dt.magFilter = THREE.NearestFilter; dt.colorSpace = THREE.SRGBColorSpace; dt.needsUpdate = true;
  const doorMat = new THREE.MeshLambertMaterial({ map: dt, transparent: true, emissive: '#5a1448', emissiveMap: dt, side: THREE.DoubleSide });
  const hinge = new THREE.Group(); hinge.position.set(dx - 0.04, 0, dz - 1); world.add(hinge);
  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.89), doorMat); leaf.position.set(0, 1.44, 1); leaf.rotation.y = -Math.PI / 2; hinge.add(leaf);
  const blaze = new THREE.Mesh(new THREE.PlaneGeometry(C, 2.9), new THREE.MeshBasicMaterial({ color: '#bffaff', fog: false })); blaze.position.set(dx + 0.5, 1.45, dz); blaze.rotation.y = -Math.PI / 2; blaze.visible = false; world.add(blaze);
  const clicker = new THREE.Group(); clicker.position.set(dx - 0.35, 0.06, dz + 0.12); clicker.rotation.y = 0.45; clicker.visible = false; world.add(clicker);
  const cBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.22), new THREE.MeshLambertMaterial({ color: '#efe8ff' })); clicker.add(cBody);
  const cCap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.09), new THREE.MeshBasicMaterial({ color: CYAN })); cCap.position.set(0, 0.045, -0.02); clicker.add(cCap);
  for (const s of [-1, 1]) box('trim', dx, 0, dz + s * 1.12, 0.3, 3, 0.24); box('trim', dx, 2.86, dz, 0.3, 0.3, 2.5);
  const doorGlow = new THREE.PointLight(MAG, 5, 9, 2); doorGlow.position.set(dx - 1, 1.5, dz); world.add(doorGlow);

  const dawn = new THREE.SpotLight('#9feef8', 0, 34, 0.62, 0.35, 1.1); dawn.position.set(dx + 1.6, 1.75, dz); dawn.target.position.set(dx - 12, 0.2, dz); dawn.castShadow = true; dawn.shadow.mapSize.set(1024, 1024); dawn.shadow.camera.near = 0.3; dawn.shadow.bias = -0.004; world.add(dawn, dawn.target);
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), body = new THREE.Group(); world.add(body);   /* you, for the shadow only */
  for (const [w, h, y] of [[0.42, 0.62, 1.05], [0.24, 0.28, 1.52], [0.15, 0.78, 0.38], [0.15, 0.78, 0.38]] as const) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, w), ghost); m.position.set(0, y, h === 0.78 ? (body.children.length - 2.5) * 0.24 : 0); m.castShadow = true; body.add(m); }

  /* ── where you fell in: the smashed Cosmolight switch bezel & wax shards on the floor ── */
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.8, 3.4, 4, 1, true, Math.PI / 4), new THREE.MeshBasicMaterial({ color: LILAC, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  shaft.position.set(START.x, 1.7, START.z); world.add(shaft);
  const above = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: '#8f74cf', fog: false })); above.position.set(START.x, 4.1, START.z); above.rotation.x = Math.PI / 2; world.add(above);
  const sky = new THREE.PointLight(LILAC, 5, 6, 2); sky.position.set(START.x, 2.8, START.z); world.add(sky);
  for (const [a, b, w, d] of [[0, -1, C, 0.72], [0, 1, C, 0.72], [-1, 0, 0.72, C], [1, 0, 0.72, C]]) box('trim', START.x + a * (C / 2 - 0.36), 3, START.z + b * (C / 2 - 0.36), w, 0.1, d);
  /* shattered plastic faceplate & wax puddles beneath the entry hole, plus broken lip & dangling wires above */
  const waxFloor = new THREE.MeshLambertMaterial({ color: '#c4a362' }), shardMat = new THREE.MeshLambertMaterial({ color: '#6b6380' });
  for (const [ox, oz, rw, rd, rot] of [[-0.28, -0.78, 0.42, 0.3, 0.4], [0.24, -1.05, 0.34, 0.24, -0.6], [-0.05, 0.34, 0.22, 0.18, 0.9]] as const) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(rw * 0.55, rw * 0.65, 0.022, 7), waxFloor); p.scale.z = rd / rw; p.position.set(START.x + ox, 0.011, START.z + oz); p.rotation.y = rot; p.receiveShadow = true; world.add(p);
  }
  for (const [ox, oz, rw, rd, rot] of [[-0.42, -0.92, 0.28, 0.16, 0.5], [0.38, -1.2, 0.24, 0.14, -0.4], [0.08, -0.68, 0.2, 0.22, 1.1], [-0.18, -1.32, 0.16, 0.12, 0.2]] as const) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.03, rd), shardMat); s.position.set(START.x + ox, 0.018, START.z + oz); s.rotation.set(0.08, rot, -0.05); s.receiveShadow = true; world.add(s);
  }
  for (const [ox, oz, rz, rx, w] of [[-0.56, -0.18, 0.28, 0.08, 0.34], [0.56, 0.14, -0.22, -0.1, 0.38], [0.08, -0.56, 0.06, 0.28, 0.32], [-0.18, 0.56, -0.06, -0.26, 0.3]] as const) {
    const chunk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.18), shardMat); chunk.position.set(START.x + ox, 3.01, START.z + oz); chunk.rotation.set(rx, 0.2 * ox, rz); world.add(chunk);
  }
  for (const [ox, oz, curve] of [[-0.32, -0.18, 0.16], [0.28, 0.14, -0.18]] as const) {
    const wgeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(START.x + ox, 3.05, START.z + oz), new THREE.Vector3(START.x + ox + curve, 2.65, START.z + oz + 0.08), new THREE.Vector3(START.x + ox + curve * 0.5, 2.25, START.z + oz - 0.06)]), 8, 0.018, 4);
    world.add(new THREE.Mesh(wgeo, mats.wire));
  }

  for (const k in bags) {
    const b = bags[k], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    const m = new THREE.Mesh(g, mats[k]); m.receiveShadow = true; m.castShadow = k === 'trim' || k === 'tall' || k === 'wall'; world.add(m);
  }

  /* ── you: a caged work lamp in the left hand ── */
  const hand = new THREE.Group(); cam.add(hand);
  const part = (g: any, m: any, x: number, y: number, z: number, rx = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; hand.add(o); return o; };
  const cloth = new THREE.MeshLambertMaterial({ color: '#0b0910' }), bonec = new THREE.MeshLambertMaterial({ color: '#5a5066' }), cage = new THREE.MeshLambertMaterial({ color: '#1c1824' });
  part(new THREE.BoxGeometry(0.1, 0.1, 0.34), cloth, 0.01, -0.13, 0.2, 0.35); part(new THREE.BoxGeometry(0.09, 0.085, 0.09), bonec, 0, -0.055, 0.02, 0.2);
  for (let k = 0; k < 4; k++) part(new THREE.BoxGeometry(0.1, 0.018, 0.03), bonec, 0.012, -0.085 + k * 0.021, -0.035, 0.15);
  part(new THREE.CylinderGeometry(0.022, 0.026, 0.2, 7), cage, 0, -0.03, -0.01); part(new THREE.CylinderGeometry(0.048, 0.036, 0.035, 8), cage, 0, 0.08, -0.01);
  const bulb = new THREE.MeshBasicMaterial({ color: '#e9dcff' }); part(new THREE.SphereGeometry(0.03, 8, 6), bulb, 0, 0.13, -0.01);
  for (let k = 0; k < 3; k++) { const r = part(new THREE.TorusGeometry(0.052, 0.004, 4, 12), cage, 0, 0.105 + k * 0.035, -0.01, Math.PI / 2); r.scale.setScalar(k === 2 ? 0.75 : 1); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; part(new THREE.CylinderGeometry(0.0035, 0.0035, 0.11, 4), cage, Math.cos(a) * 0.05, 0.135, -0.01 + Math.sin(a) * 0.05); }
  const beam = new THREE.SpotLight('#cbb4ff', 0, 30, 0.7, 0.9, 1.5); beam.castShadow = true; beam.shadow.mapSize.set(1024, 1024); beam.shadow.camera.near = 0.3; beam.shadow.bias = -0.004; world.add(beam, beam.target);
  const spill = new THREE.PointLight('#b892ff', 0, 5.5, 1.7); world.add(spill);
  /* right hand: the hammer toby spat out — the same one that smashed the Cosmolight */
  const rhand = new THREE.Group(); cam.add(rhand);
  const wood = new THREE.MeshLambertMaterial({ color: '#7c5c44' }), steel = new THREE.MeshLambertMaterial({ color: '#a49cb8' });
  const rpart = (g: any, m: any, x: number, y: number, z: number, rx = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); rhand.add(o); return o; };
  rpart(new THREE.BoxGeometry(0.095, 0.095, 0.32), cloth, 0.02, -0.14, 0.2, 0.3);
  rpart(new THREE.BoxGeometry(0.085, 0.08, 0.085), bonec, 0, -0.055, 0.015, 0.2);
  rpart(new THREE.BoxGeometry(0.03, 0.34, 0.036), wood, 0, 0.08, -0.015, -0.08);
  rpart(new THREE.BoxGeometry(0.055, 0.055, 0.15), steel, 0, 0.25, -0.03, -0.08);
  rpart(new THREE.BoxGeometry(0.048, 0.035, 0.065), steel, 0, 0.255, 0.055, 0.32);   /* claw tail */
  /* small wax-shard burst pool when the hammer breaks a breaker's wax seal */
  const SHARDS = 16, sPos = new Float32Array(SHARDS * 3), sVel = Array.from({ length: SHARDS }, () => new THREE.Vector3());
  let sLife = 0, swingT = 0, trauma = 0;
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const shards = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#e6c57a', size: 3, sizeAttenuation: false, transparent: true, opacity: 0.9 }));
  shards.frustumCulled = false; shards.visible = false; world.add(shards);
  function swing(x?: number, y?: number, z?: number, wax = false) {
    swingT = 1; trauma = Math.min(1, trauma + (wax ? 0.42 : 0.25));
    if (wax && x !== undefined && y !== undefined && z !== undefined) {
      sLife = 0.65; shards.visible = true;
      for (let k = 0; k < SHARDS; k++) {
        sPos[k * 3] = x + (rnd() - 0.5) * 0.22; sPos[k * 3 + 1] = y + (rnd() - 0.5) * 0.22; sPos[k * 3 + 2] = z + (rnd() - 0.5) * 0.22;
        sVel[k].set((rnd() - 0.5) * 2.8, 0.6 + rnd() * 1.9, (rnd() - 0.5) * 2.8);
      }
      sg.attributes.position.needsUpdate = true;
    }
  }

  const foe = makeFoe(); world.add(foe.root);
  const N = 160, dust = new Float32Array(N * 3), dustA = new Float32Array(N * 3); for (let k = 0; k < N * 3; k++) dust[k] = rnd() * 9;
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); dg.setAttribute('color', new THREE.BufferAttribute(dustA, 3));
  const motes = new THREE.Points(dg, new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); motes.frustumCulled = false; world.add(motes);

  /* ── the pass ── */
  const rt = new THREE.WebGLRenderTarget(480, LINES, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const u: Record<string, { value: any }> = { map: { value: rt.texture }, res: { value: new THREE.Vector2(480, LINES) }, t: { value: 0 }, near: { value: 0 }, fade: { value: 0 }, red: { value: 0 }, calm: { value: 0 } };
  const post = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: POST, depthTest: false })));
  function size() { const w = Math.round(LINES * innerWidth / innerHeight); gl.setSize(w, LINES, false); rt.setSize(w, LINES); u.res.value.set(w, LINES); cam.aspect = w / LINES; cam.updateProjectionMatrix(); }
  size();

  const hot = new THREE.Color('#ff8a4a'), fx = { lamp: 0, want: 1, fade: 0, /** being caught shows its face */ face: true }, aim = new THREE.Vector3(), dir = new THREE.Vector3(), at3 = new THREE.Vector3(); let swayY = 0, swayP = 0, oldYaw = 0, oldPitch = 0, first = true;
  function draw(dt: number, L: Look) {
    const y = sim.you, f = sim.foe, t = sim.t, caught = sim.caught > 0 && fx.face, calm = L.calm ? 1 : 0;
    const heat = sim.lamp.heat, bob = calm ? 0 : Math.min(1, y.speed / 3), ph = y.walked * 3.6;
    cam.position.set(y.x, y.eye + Math.sin(ph) * 0.035 * bob, y.z);
    trauma = Math.max(0, trauma - dt * 2.2);
    const shk = calm ? 0 : trauma * trauma;
    cam.rotation.set(L.pitch + Math.sin(t * 47) * 0.03 * shk, L.yaw + Math.sin(ph / 2) * 0.004 * bob + Math.sin(t * 39) * 0.025 * shk, Math.sin(ph / 2) * 0.006 * bob + Math.sin(t * 53) * 0.04 * shk);
    foe.pose(t + (caught ? 1.1 - sim.caught : 0), f, !!calm, caught);
    if (caught) {                                                  /* it has you: its face, as near as a face can be */
      const k = 1.1 - sim.caught; foe.head.getWorldPosition(at3); at3.y += 0.3;
      dir.set(-Math.sin(f.yaw), -0.12, -Math.cos(f.yaw)).multiplyScalar(0.74).add(at3); cam.position.lerp(dir, Math.min(1, k * 6)); cam.lookAt(at3);
      if (!calm) cam.rotation.z += Math.sin(k * 90) * 0.05;
    }
    cam.updateMatrixWorld();
    /* the lamp is heavy: it follows the look a little late */
    swayY += (L.yaw - oldYaw) * 0.55; swayP += (L.pitch - oldPitch) * 0.55; oldYaw = L.yaw; oldPitch = L.pitch; if (first) { swayY = swayP = 0; first = false; }
    swayY *= Math.exp(-dt * 7); swayP *= Math.exp(-dt * 7); swayY = Math.max(-0.5, Math.min(0.5, swayY));
    hand.position.set(-0.3 + swayY * 0.16 + Math.sin(ph / 2) * 0.012 * bob, -0.27 - Math.abs(Math.sin(ph / 2)) * 0.014 * bob - (caught ? 0.3 : 0), -0.52); hand.rotation.set(0.1 - swayP * 0.3, -swayY * 0.6, 0.12);
    /* hammer: eased anticipation -> snap -> settle swing when breaking wax seals */
    if (swingT > 0) swingT = Math.max(0, swingT - dt * 3.1);
    const sp = 1 - swingT;
    const sw = swingT <= 0 ? 0 : calm ? Math.sin(sp * Math.PI) * 0.45 : sp < 0.25 ? -sp * 1.4 : sp < 0.48 ? -0.35 + (sp - 0.25) / 0.23 * 1.45 : 1.1 * Math.pow(1 - (sp - 0.48) / 0.52, 2);
    rhand.position.set(0.32 + swayY * 0.12 - Math.sin(ph / 2) * 0.01 * bob - sw * 0.07, -0.28 - Math.abs(Math.sin(ph / 2)) * 0.012 * bob - (caught ? 0.32 : 0) + sw * 0.06, -0.49 - sw * 0.14);
    rhand.rotation.set(-0.18 - swayP * 0.25 - sw * 1.05, -swayY * 0.5 + sw * 0.18, -0.14 - sw * 0.12);
    if (sLife > 0) {
      sLife = Math.max(0, sLife - dt);
      for (let k = 0; k < SHARDS; k++) { sVel[k].y -= 6.5 * dt; sPos[k * 3] += sVel[k].x * dt; sPos[k * 3 + 1] = Math.max(0.02, sPos[k * 3 + 1] + sVel[k].y * dt); sPos[k * 3 + 2] += sVel[k].z * dt; }
      sg.attributes.position.needsUpdate = true; (shards.material as any).opacity = Math.min(1, sLife * 2); if (sLife <= 0) shards.visible = false;
    }
    fx.lamp += ((sim.lit() ? fx.want : 0) - fx.lamp) * Math.min(1, dt * (sim.lit() ? 7 : 22));
    /* under three dips a second, always: the house rule for anything that flashes */
    const sag = calm ? 0 : Math.max(0, Math.sin(t * 9.5) * Math.sin(t * 4.3)), lamp = fx.lamp * (1 - 0.02 * Math.sin(t * 23) * (1 - calm)) * (1 + heat * 0.35 - Math.max(0, heat - 0.45) * (0.7 + sag * 1.1)), over = 1;
    beam.position.copy(at3.set(-0.22, -0.12, -0.25).applyMatrix4(cam.matrixWorld)); aim.set(-swayY * 3.2, -0.05 - swayP * 3, -6).applyMatrix4(cam.matrixWorld); beam.target.position.copy(aim); beam.target.updateMatrixWorld();
    beam.intensity = 46 * lamp * over * (L.bright ? 1.7 : 1); spill.position.copy(at3.set(-0.16, 0.02, -0.72).applyMatrix4(cam.matrixWorld)); spill.intensity = 0.4 * lamp * over * (L.bright ? 1.7 : 1);
    bulb.color.set('#e9dcff').lerp(hot, heat * 0.8).multiplyScalar(0.002 + 0.998 * Math.min(1, lamp));
    /* breakers: cyan and slow while dead, steady violet once thrown */
    pilots.forEach((p, k) => {
      const done = sim.thrown[k]; p.k += ((done ? 1 : 0) - p.k) * Math.min(1, dt * 16); p.arm.rotation.x = 0.95 - p.k * 0.95; p.wax.visible = !done;
      const b = done ? 1 : calm ? 0.6 : Math.pow(Math.max(0, Math.sin(t * 1.9 + k)), 4); p.dot.color.set(done ? LILAC : CYAN).multiplyScalar(0.15 + 0.85 * b); p.light.color.set(done ? LILAC : CYAN); p.light.intensity = (done ? 2.6 : 2) * b;
    });
    if (wave >= 0) { wave += dt; let n = 0; spots.forEach((s, k) => { if (!s.on && s.d < wave * 9) { s.on = true; lever(k); n++; } }); if (n) levers.instanceMatrix.needsUpdate = levers.instanceColor.needsUpdate = true; else if (wave > 3) wave = -1; }
    flips.length = 0;
    if (f.mood !== 'off' && f.mood !== 'gone' && !f.held && wave < 0 && t > nextFlip) {
      nextFlip = t + 0.02 + rnd() * 0.14; const close = spots.filter((s) => s.on && Math.hypot(s.x - f.x, s.z - f.z) < 1.9);
      if (close.length) { const s = close[Math.floor(rnd() * close.length)]; s.on = false; lever(spots.indexOf(s)); levers.instanceMatrix.needsUpdate = levers.instanceColor.needsUpdate = true; flips.push(s); }
    }
    const o = sim.open; hinge.rotation.y = o * o * (3 - 2 * o) * 1.75; blaze.visible = o > 0; clicker.visible = o > 0.05; clicker.rotation.y = 0.45 + (calm ? 0 : Math.sin(t * 2.2) * 0.08); doorGlow.color.set(o > 0.05 ? CYAN : MAG); dawn.intensity = 90 * Math.max(0, o - 0.1); dawn.castShadow = o > 0; body.visible = o > 0; body.position.set(y.x, 0, y.z); doorGlow.intensity = o > 0.05 ? 5 + 14 * o : calm ? 5 : 5 + Math.sin(t * 1.3) * 1.2;
    const P = dg.attributes.position.array; cam.getWorldDirection(dir);
    for (let k = 0; k < N; k++) {
      const w = (v: number, c: number) => c + (((v - c) % 9) + 13.5) % 9 - 4.5, x = w(dust[k * 3] + t * 0.05, cam.position.x), yy = w(dust[k * 3 + 1] - t * 0.03, cam.position.y), z = w(dust[k * 3 + 2], cam.position.z);
      P[k * 3] = x; P[k * 3 + 1] = yy; P[k * 3 + 2] = z; at3.set(x, yy, z).sub(cam.position); const l = at3.length(), a = at3.dot(dir) / (l || 1), b = Math.max(0, (a - 0.84) * 5) * Math.max(0, 1 - l / 5) * lamp * 0.4; dustA[k * 3] = b * 0.8; dustA[k * 3 + 1] = b * 0.7; dustA[k * 3 + 2] = b;
    }
    dg.attributes.position.needsUpdate = dg.attributes.color.needsUpdate = true;
    u.t.value = t + (caught ? 1.1 - sim.caught : 0); u.near.value = caught ? 0.75 : 0;   /* no static before it has you: a warning would be a comfort */
     u.red.value = caught ? 0.45 : 0; u.fade.value = fx.fade; u.calm.value = calm;
    gl.setRenderTarget(rt); gl.render(world, cam); gl.setRenderTarget(null); gl.render(post, flat);
  }
  let wave = -1, nextFlip = 0; const flips: any[] = [];
  /** subtle environmental shifts after each catch so the maze feels watched */
  function change(times: number, tx: number, tz: number) {
    sit(tx, tz);
    if (times >= 1) {
      sky.intensity = Math.max(1.2, 5 - times * 1.4);
      (shaft.material as any).opacity = Math.max(0.012, 0.045 - times * 0.012);
    }
    if (times >= 2 && spots.length) {
      let n = 0;
      spots.forEach((s, k) => { if (rnd() < 0.25) { s.on = !s.on; lever(k); n++; } });
      if (n) levers.instanceMatrix.needsUpdate = levers.instanceColor.needsUpdate = true;
    }
  }
  function free() { world.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { if ((m as any).map) (m as any).map.dispose(); (m as any).dispose(); } }); rt.dispose(); gl.dispose(); gl.forceContextLoss(); }
  return { draw, size, free, fx, /** switches that went off this frame, on their own */ flips, sit, change, swing, /** every switch in the waiting room goes up, from the breaker outwards */ ripple() { wave = 0; }, info: () => gl.info.render };
}
