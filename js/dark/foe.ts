/* What was left in the bulb: burnt wire, standing up, with the broken bulb for a head.
   Built from strands so the lamp shows through it; posed in steps, like a puppet, never smoothly. */
import * as THREE from 'three';
import { rnd } from './paint.ts';
import type { Foe } from './sim.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function join(list: any[]): any {
  const g = new THREE.BufferGeometry(), all = list.map((x) => (x.index ? x.toNonIndexed() : x));
  for (const [k, n] of [['position', 3], ['normal', 3]] as const) {
    const out = new Float32Array(all.reduce((s, x) => s + x.attributes[k].array.length, 0)); let o = 0;
    for (const x of all) { out.set(x.attributes[k].array, o); o += x.attributes[k].array.length; }
    g.setAttribute(k, new THREE.BufferAttribute(out, n));
  }
  return g;
}
/** one wire from a to b that winds round the line between them */
function wire(a: any, b: any, amp: number, r: number, turns: number, fray = 0): any {
  const p: any[] = [], ph = rnd() * 6.28, n = 9, side = V(1, 0, 0), up = V(0, 0, 1);
  for (let k = 0; k <= n; k++) {
    const t = k / n, w = amp * (0.45 + 0.75 * Math.sin(Math.PI * t)) * (0.7 + rnd() * 0.6), q = a.clone().lerp(b, t), h = ph + turns * 6.28 * t;
    p.push(q.addScaledVector(side, Math.cos(h) * w).addScaledVector(up, Math.sin(h) * w));
  }
  if (fray) p.push(p[n].clone().add(V((rnd() - 0.5) * fray, (rnd() - 0.5) * fray, (rnd() - 0.5) * fray)));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 14, r, 3);
}
function bundle(len: number, n: number, amp: number, r = 0.015, up = false): any {
  const e = V(0, up ? len : -len, 0), l: any[] = [];
  for (let k = 0; k < n; k++) l.push(wire(V(0, 0, 0), e, amp * (0.5 + rnd() * 0.8), r * (0.7 + rnd() * 0.7), 1 + rnd() * 2, k % 3 ? 0 : 0.16));
  return join(l);
}
/** a knot of it, growing out of a wall: +z is into the room */
export function tangle(): any {
  const l: any[] = [];
  for (let k = 0; k < 7; k++) {
    const a = rnd() * 6.28, b = a + (rnd() - 0.5) * 2, r = 0.25 + rnd() * 0.55;
    l.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, 0.05 + rnd() * 0.1), V(Math.cos(b) * r * 0.8, Math.sin(b) * r * 0.8, 0.03), V(Math.cos(b) * r, Math.sin(b) * r, 0.02 + rnd() * 0.14)]), 8, 0.008 + rnd() * 0.013, 3));
  }
  return join(l);
}
/** the others who were early. Burnt out: they sit, or stand in the water. The head is its own piece, it turns when you do not look */
export function husk(sits: boolean) {
  const skin = new THREE.MeshPhongMaterial({ color: '#29242e', specular: '#6f6876', shininess: 20 }), black = new THREE.MeshBasicMaterial({ color: 0 }), root = new THREE.Group(), w: any[] = [], c: any[] = [];
  const part = (a: any, b: any, n: number, amp: number, r: number) => { for (let k = 0; k < n; k++) w.push(wire(a, b, amp * (0.5 + rnd() * 0.8), 0.009 + rnd() * 0.008, 1 + rnd() * 2, k % 3 ? 0 : 0.14)); c.push(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, r, 6)); };
  const h = sits ? 0.52 : 1.3, top = V(0, h + 0.72, sits ? -0.16 : -0.05); part(V(0, h, 0.05), top, 9, 0.11, 0.085); part(V(-0.28, top.y - 0.03, top.z), V(0.28, top.y - 0.05, top.z), 4, 0.04, 0.03);
  for (const s of [-1, 1]) {
    const sh = V(s * 0.27, top.y - 0.04, top.z), kn = sits ? V(s * 0.15, 0.53, -0.46) : V(s * 0.13, 0.66, -0.02), el = sits ? V(s * 0.33, 0.82, -0.14) : V(s * 0.33, top.y - 0.62, 0.02);
    part(V(s * 0.1, h, 0.04), kn, 4, 0.035, 0.036); part(kn, V(s * 0.15, 0.03, sits ? -0.42 : 0), 4, 0.028, 0.026); part(sh, el, 4, 0.03, 0.026); part(el, sits ? V(s * 0.17, 0.57, -0.5) : V(s * 0.3, top.y - 1.24, -0.03), 4, 0.026, 0.02);
  }
  for (const [g, m] of [[join(w), skin], [join(c), black]] as const) { const o = new THREE.Mesh(g, m); o.castShadow = true; root.add(o); }
  const head = new THREE.Group(); head.position.copy(top); root.add(head);
  const neck = new THREE.Mesh(join([wire(V(0, 0, 0), V(0.02, 0.2, 0), 0.03, 0.012, 2), wire(V(0, 0, 0), V(-0.02, 0.22, 0), 0.03, 0.012, 1), new THREE.CylinderGeometry(0.1, 0.07, 0.16, 8).translate(0, 0.2, 0)]), skin);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), new THREE.MeshPhongMaterial({ color: '#060508', specular: '#2b2830', shininess: 60, flatShading: true })); bulb.position.set(0, 0.45, 0); bulb.scale.y = 1.28; bulb.castShadow = true;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.085, 7), black); hole.position.set(0.03, 0.47, -0.192); hole.rotation.y = Math.PI; head.add(neck, bulb, hole); head.rotation.z = (rnd() - 0.5) * 0.5;
  return { root, head };
}
export function makeFoe() {
  /* oxidized charred copper-slate wire: catches cold rim glints from the lamp and pilot lights so the silhouette
     reads cleanly in mid/close/duct views without ever emitting red anger light (fear rule 8). */
  const skin = new THREE.MeshPhongMaterial({ color: '#2d2732', specular: '#8d8494', shininess: 22 }), root = new THREE.Group();
  const eye = new THREE.MeshBasicMaterial({ color: '#eaf2ff' });
  /* something dark inside the wire: slimmed slightly so light cuts through the ribcage and legs,
     yet against small pilot lights it still reads as a tall hole in the shape of a man */
  const black = new THREE.MeshBasicMaterial({ color: 0 });
  const core = (len: number, r: number, to: any, y = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 0.95, len, 6), black); m.position.y = y - len / 2; m.castShadow = true; to.add(m); return m; };
  const bone = (g: any, at: any, to: any) => { const m = new THREE.Mesh(g, skin); m.castShadow = true; m.position.copy(at); to.add(m); return m; };
  const hips = new THREE.Group(); hips.position.y = 1.7; root.add(hips);
  const spine = new THREE.Group(); hips.add(spine);
  bone(bundle(0.8, 8, 0.045, 0.012, true), V(0, 0, 0), spine);
  bone(join([wire(V(-0.15, 0, 0), V(0.15, 0, 0), 0.04, 0.014, 1), wire(V(-0.14, 0.03, 0), V(0.14, -0.02, 0), 0.05, 0.01, 2)]), V(0, 0, 0), hips);
  /* snapped wire cage around the chest + wide frayed collar so shoulders silhouette clearly */
  const ribs: any[] = [];
  for (let k = 0; k < 16; k++) {
    const a = rnd() * 6.28, w = 0.11 + rnd() * 0.095, y = 0.25 + rnd() * 0.22, q = (t: number, r: number, h: number) => V(Math.cos(a + t) * r, h, Math.sin(a + t) * r * 0.62 - 0.02);
    ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([q(0, 0.03, y - 0.16), q(0.5, w, y), q(0.9 + rnd(), w * 1.28, y + 0.2), q(1.6, w * 0.82, y + 0.42), k % 4 ? q(2, 0.03, 0.78) : q(1.9, w * 1.95, y + 0.52)]), 12, 0.0055 + rnd() * 0.007, 3));
  }
  ribs.push(wire(V(-0.4, 0.75, 0.02), V(0.4, 0.75, 0.02), 0.036, 0.017, 2), wire(V(-0.37, 0.72, 0), V(0.37, 0.8, 0), 0.055, 0.012, 3), wire(V(-0.4, 0.8, 0.05), V(0.38, 0.72, 0.03), 0.05, 0.011, 4));
  bone(join(ribs), V(0, 0, 0), spine);
  core(0.76, 0.11, spine, 0.8).scale.z = 0.5; 
  /* a coil where a heart would be; stays dark charcoal until it has you */
  const coil: any[] = []; for (let k = 0; k <= 60; k++) coil.push(V(Math.cos(k * 0.9) * 0.046, 0.52 + k * 0.0026, -0.03 + Math.sin(k * 0.9) * 0.046));
  const heat = new THREE.MeshBasicMaterial({ color: '#09070d' });
  const heart = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 110, 0.0075, 3), heat); spine.add(heart);

  const neck = new THREE.Group(); neck.position.y = 0.8; spine.add(neck);
  bone(bundle(0.35, 7, 0.03, 0.011, true), V(0, 0, 0), neck); core(0.34, 0.03, neck, 0.34);
  bone(join([wire(V(-0.07, 0.04, 0.04), V(0.08, 0.2, 0.05), 0.032, 0.01, 2, 0.14), wire(V(0.06, 0.02, 0.05), V(-0.07, 0.22, 0.04), 0.03, 0.009, 2, 0.12)]), V(0, 0, 0), neck);
  const head = new THREE.Group(); head.position.y = 0.34; neck.add(head);
  const brass = new THREE.Mesh(new THREE.LatheGeometry([[0.03, 0], [0.062, 0.01], [0.055, 0.03], [0.066, 0.045], [0.055, 0.06], [0.066, 0.075], [0.055, 0.09], [0.07, 0.105]].map(([a, b]) => new THREE.Vector2(a, b)), 9), new THREE.MeshPhongMaterial({ color: '#4f4230', specular: '#5c4d36', shininess: 30, side: THREE.DoubleSide, flatShading: true }));
  brass.castShadow = true; head.add(brass);
  const prof = [[0.066, 0.1], [0.085, 0.14], [0.135, 0.2], [0.172, 0.27], [0.18, 0.33], [0.165, 0.39], [0.125, 0.44], [0.06, 0.47], [0.005, 0.478]].map(([a, b]) => new THREE.Vector2(a, b));
  const shell = new THREE.LatheGeometry(prof, 14).toNonIndexed(), P = shell.attributes.position.array, keep: number[] = [];
  for (let i = 0; i < P.length; i += 9) {                       /* shattered crown + jagged front-right cheek break visible from front and side */
    const x = (P[i] + P[i + 3] + P[i + 6]) / 3, y = (P[i + 1] + P[i + 4] + P[i + 7]) / 3, z = (P[i + 2] + P[i + 5] + P[i + 8]) / 3;
    const jag = Math.sin(Math.atan2(z, x) * 5.2 + 0.7) * 0.055;
    if (y > 0.34 + jag || (x > 0.03 && z < 0.06 && y > 0.25 + jag * 0.8)) continue;
    for (let k = 0; k < 9; k++) keep.push(P[i + k]);
  }
  /* protruding jagged glass tooth shards around the broken rim so the shattered crown breaks silhouette at every angle */
  const shardAngles = [-2.5, -1.9, -1.2, -0.45, 0.45, 1.35, 2.25];
  for (let k = 0; k < shardAngles.length; k++) {
    const a = shardAngles[k], r0 = 0.168, h0 = 0.305 + (k % 2 ? 0.02 : -0.015), tip = 0.43 + (k % 3) * 0.032;
    const da = 0.22, pA = [Math.cos(a - da) * r0, h0, Math.sin(a - da) * r0], pB = [Math.cos(a + da) * r0, h0, Math.sin(a + da) * r0];
    const pC = [Math.cos(a + (k % 2 ? 0.05 : -0.06)) * (r0 * 0.82), tip, Math.sin(a) * (r0 * 0.82)];
    keep.push(...pA, ...pB, ...pC);
  }
  const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); gl.computeVertexNormals();
  const glass = new THREE.Mesh(gl, new THREE.MeshPhongMaterial({ color: '#0a080c', specular: '#17151b', shininess: 70, transparent: true, opacity: 0.88, side: THREE.DoubleSide, flatShading: true, depthWrite: false }));
  const rimMat = new THREE.LineBasicMaterial({ color: '#e0d6c4', transparent: true, opacity: 0.2 });
  const rim = new THREE.LineSegments(new THREE.EdgesGeometry(gl, 22), rimMat); glass.castShadow = true; head.add(glass, rim); head.scale.setScalar(1.42);
  /* exposed snapped tungsten lead-in posts + coiled broken filament inside the shattered dome */
  const posts = join([wire(V(-0.045, 0.1, 0), V(-0.068, 0.34, -0.015), 0.008, 0.005, 0.5), wire(V(0.045, 0.1, 0), V(0.072, 0.31, 0.01), 0.008, 0.005, 0.5)]);
  head.add(new THREE.Mesh(posts, skin));
  const zig = [V(-0.066, 0.33, -0.015), V(-0.042, 0.25, 0.01), V(-0.018, 0.35, -0.01), V(0.008, 0.26, 0.012), V(0.036, 0.34, -0.008), V(0.07, 0.3, 0.01)];
  const fil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zig, false, 'catmullrom', 0.15), 40, 0.0065, 3), heat); head.add(fil);
  { const m = new THREE.Mesh(new THREE.SphereGeometry(0.158, 10, 8), black); m.position.y = 0.275; m.scale.set(0.84, 1.12, 0.96); m.castShadow = true; head.add(m); }
  /* two small cold lights in a burnt-out bulb; two holes when it has you and the bulb is on */
  const eyes: any[] = [];
  for (const [s, dy, rz] of [[-1, 0.007, 0.16], [1, -0.006, -0.22]] as const) {
    const e = new THREE.Mesh(new THREE.CircleGeometry(0.0125, 9), eye), pupil = new THREE.Mesh(new THREE.CircleGeometry(0.0042, 6), black); pupil.position.z = 0.002; e.add(pupil); e.rotation.y = Math.PI;   /* near enough, they have pupils, and those are on you */
    e.position.set(s * 0.056 + 0.01, 0.262 + dy * 3, -0.2); e.rotation.z = rz; head.add(e); eyes.push(e);
  }
  /* and lower down, where the neck of the glass is: a jaw on wires. It comes open slowly while you hold the lamp on it */
  const jaw = new THREE.Group(), teeth = new THREE.MeshPhongMaterial({ color: '#2b262b', specular: '#8b8378', shininess: 30 }); jaw.position.set(0.006, 0.212, -0.07); head.add(jaw);
  { const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 9, 8), black); m.scale.set(0.86, 1.15, 1); m.position.y = -0.1; jaw.add(m);
    const l: any[] = []; for (let k = 0; k < 9; k++) { const a = (k - 4) * 0.3 + (rnd() - 0.5) * 0.1, r = 0.108, x = Math.sin(a) * r * 0.86, z = -Math.cos(a) * r, e = [0.19, 0.07, 0.11, 0.21, 0.06, 0.15, 0.09, 0.2, 0.12][k]; l.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x, 0.02, z), V(x * 1.08 + (rnd() - 0.5) * 0.02, -e * 0.5, z * 1.06), V(x * 0.9 + (rnd() - 0.5) * 0.06, -e, z * 0.98)]), 5, 0.0034, 3)); }
    for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.36, x = Math.sin(a) * 0.07, z = -Math.cos(a) * 0.085; l.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x, -0.205, z * 0.7), V(x * 1.2, -0.17, z * 1.05), V(x * 1.1, -0.13 - rnd() * 0.02, z * 1.16)]), 4, 0.004, 3)); }
    jaw.add(new THREE.Mesh(join(l), teeth)); }
  /* wire hanging out of the broken crown, over the face and down the back */
  const hair = new THREE.Group(); hair.position.y = 0.34; head.add(hair);
  { const l: any[] = []; for (let k = 0; k < 26; k++) { const a = k / 26 * 6.28 + rnd() * 0.2, front = Math.sin(a) < -0.6, r = 0.15 + rnd() * 0.03, n = front ? 0.16 + rnd() * 0.2 : 0.35 + rnd() * 0.5, x = Math.cos(a) * r, z = Math.sin(a) * r; if (front && k % 3) continue;
      l.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x * 0.5, 0.05, z * 0.5), V(x * 1.15, 0.03, z * 1.15), V(x * 1.35, -n * 0.45, z * 1.38), V(x * (1.2 + rnd() * 0.5), -n, z * (1.25 + rnd() * 0.5))]), 9, 0.0032 + rnd() * 0.003, 3)); }
    const m = new THREE.Mesh(join(l), skin); m.castShadow = true; hair.add(m); }
  /* what it still drags behind it */
  const tail = new THREE.Group(); hips.add(tail); bone(join([-1, 0, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.05, 0.35, 0.06), V(s * 0.12, -0.4, 0.3), V(s * 0.2, -1.5, 0.55), V(s * 0.3 + 0.1, -1.66, 1.1 + rnd() * 0.5)]), 12, 0.014, 4))), V(0, 0, 0), tail);
  /* a second pair of arms, thinner, folded on the chest until you are close */
  const small = [-1, 1].map((s) => {
    const sh = new THREE.Group(), el = new THREE.Group(); sh.position.set(s * 0.17, 0.5, -0.07); spine.add(sh); el.position.y = -0.46; sh.add(el); bone(bundle(0.46, 4, 0.016, 0.011), V(0, 0, 0), sh); bone(bundle(0.5, 4, 0.014, 0.01), V(0, 0, 0), el); core(0.46, 0.014, sh); core(0.5, 0.011, el);
    bone(join([-2, -1, 0, 1, 2].map((k) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -0.48, 0), V(k * 0.03, -0.58, -0.02), V(k * 0.045, -0.72 - rnd() * 0.06, -0.06)]), 5, 0.009, 3))), V(0, 0, 0), el); return { sh, el, s };
  });
  const glow = new THREE.PointLight('#ffdca6', 0, 6, 2); glow.position.set(0.05, -0.12, -0.42); head.add(glow);

  const limb = (s: number) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.37, 0.76, 0.02); spine.add(sh); bone(bundle(0.62, 6, 0.03), V(0, 0, 0), sh); core(0.62, 0.028, sh);
    bone(join([wire(V(-0.06, 0.02, -0.05), V(0.06, -0.04, 0.06), 0.04, 0.012, 1.5, 0.15)]), V(0, 0, 0), sh);
    const el = new THREE.Group(); el.position.y = -0.62; sh.add(el); bone(bundle(0.66, 5, 0.025), V(0, 0, 0), el); core(0.66, 0.022, el);
    bone(join([wire(V(-0.05, 0.02, 0), V(0.05, -0.03, 0.04), 0.035, 0.01, 2, 0.13)]), V(0, 0, 0), el);
    const ha = new THREE.Group(); ha.position.y = -0.66; el.add(ha);
    const f: any[] = [];
    /* palm/knuckle wire cage so hands read clearly against light */
    f.push(wire(V(-0.068, -0.02, -0.01), V(0.068, -0.02, -0.01), 0.022, 0.012, 1.5));
    f.push(wire(V(-0.058, -0.075, -0.015), V(0.062, -0.075, -0.015), 0.018, 0.011, 1.5));
    /* five long crooked fingers with irregular spacing/curl */
    for (let k = 0; k < 5; k++) {
      const x = (k - 2) * (0.034 + rnd() * 0.014), jy = (rnd() - 0.5) * 0.035;
      f.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x * 1.1, -0.02, 0), V(x * 1.7, -0.1 + jy, -0.025 - rnd() * 0.03), V(x * 2.25, -0.22 + jy, -0.015 - rnd() * 0.04), V(x * 2.55, -0.34 - rnd() * 0.12, -0.08 - rnd() * 0.05)]), 8, 0.015, 3));
    }
    /* opposing thumb wire */
    f.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * -0.05, -0.03, -0.01), V(s * -0.12, -0.09, -0.06), V(s * -0.16, -0.17, -0.12)]), 6, 0.015, 3));
    bone(join(f), V(0, 0, 0), ha);
    const th = new THREE.Group(); th.position.set(s * 0.145, 0, 0); th.scale.y = 1.2; hips.add(th); bone(bundle(0.72, 6, 0.034), V(0, 0, 0), th); core(0.72, 0.038, th);
    const kn = new THREE.Group(); kn.position.y = -0.72; th.add(kn); bone(bundle(0.7, 5, 0.027), V(0, 0, 0), kn); core(0.7, 0.026, kn);
    bone(join([wire(V(-0.05, 0.03, -0.04), V(0.05, -0.03, 0.04), 0.035, 0.012, 2, 0.15)]), V(0, 0, 0), kn);
    const t: any[] = []; for (let k = -1; k < 2; k++) t.push(wire(V(0, 0, 0), V(k * 0.065, 0.005, -0.21), 0.012, 0.01, 1)); bone(join(t), V(0, -0.69, 0), kn);
    return { sh, el, ha, th, kn };
  };
  const L = limb(-1), Rr = limb(1);
  const P0: Record<string, number> = { lean: 0, drop: 0, arm: 0, bend: 0, nod: 0, roll: 0, step: 0.3 };
  const tilt = { x: 0, z: 0 }; let held = -1, gone = 0, old = 0, gape = 0, wasHeld = false, lookTicks = 0, lookTilt = 0;
  /** t in seconds. The pose changes in irregular puppet steps and holds between.
      When held in your light it hangs dead-still; only after you look away and catch it again does its broken head tick crooked. */
  /** grown: 0..1, longer in the arm and lower in the back with every breaker. drag: it has you by the foot */
  function pose(t: number, f: Foe, still = false, has = false, grown = 0, drag = false) {
    root.visible = f.mood !== 'off' && f.mood !== 'gone';
    const jump = Math.hypot(f.x - root.position.x, f.z - root.position.z) > 1.2;   /* it was put somewhere else */
    const hunt = f.mood === 'hunt', peer = f.mood === 'peer', stand = f.mood === 'stand';
    if (f.held && !wasHeld && !still && !has) { lookTicks++; lookTilt = (lookTicks % 2 ? 1 : -1) * (0.12 + (lookTicks % 3) * 0.08); head.rotation.z = P0.roll * 0.65 + lookTilt; }
    wasHeld = f.held; { const dt = Math.max(0, Math.min(0.1, t - old)); old = t; gape += ((has || drag ? 1 : f.held ? 0.95 : hunt || peer ? 0.6 : 0.06) - gape) * Math.min(1, dt * (has ? 14 : f.held ? 0.7 : 4)); jaw.scale.set(0.7 + gape * 0.3, 0.12 + gape * 1.05, 0.75 + gape * 0.25); }
    const k = Math.floor(t * (hunt ? 12.5 : 8.5) + (still ? 0 : Math.sin(t * 2.7) * 0.45));
    for (let i = 0; i < eyes.length; i++) {
      const e = eyes[i];
      const sc = has ? 0.75 : Math.max(1.3, Math.min(3, f.d / 3.6)); e.scale.set(sc * (i ? 0.62 : 1.1), sc * (i ? 0.62 : 1.1), 1);
    }
    rim.visible = has;   /* otherwise the bulb is a hole in whatever is behind it, and two lights */
    const showEyes = has || f.held || hunt || peer || stand;
    for (const e of eyes) e.visible = showEyes;   /* roaming it has no eyes, only an outline */
    glow.intensity = has ? 2.2 : 0;   /* your own lamp, caught under its chin. Never red: fear rule 8 */
    const near = f.held && f.walked !== gone; gone = f.walked;   /* the lamp dipped: one step, and still again */
    if (!jump && !near && (k === held || (f.held && !has))) { if (f.shake && !still) head.rotation.set(tilt.x + (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 1.1, tilt.z + (rnd() - 0.5) * 0.8); return; }             /* in the light it hangs dead-still */
    held = k; root.position.set(f.x, f.y + (f.hang ? 3 : 0), f.z); root.rotation.set(0, f.yaw, f.hang ? Math.PI : 0);   /* it does not glide: it is here, and then it is there */
    /* peer folds down to the 1.15 m duct mouth: head near 0.72 m eye line, splayed hands braced wide around the opening */
    const want = drag && !f.flat ? { lean: 1.05, drop: 0.5, arm: 0.95, bend: 0.1, nod: 1.1, roll: 0.5, step: 0.7 } : f.flat ? { lean: 1.42, drop: 0, arm: 1.4, bend: 0.35, nod: 1.5, roll: 0.4, step: 0.9 } : f.hang ? { lean: 0.12, drop: 0, arm: 2.9, bend: 0.15, nod: 0.2, roll: 0.62, step: 0 } : has ? { lean: 0.58, drop: 0.4, arm: 1.7, bend: 1.1, nod: 0.42, roll: 0.14, step: 0 } : hunt ? { lean: 0.8, drop: 0.14, arm: 0.42, bend: 0.3, nod: 0.8, roll: 0.25, step: 0.85 } : peer ? { lean: 2.4, drop: 0.5, arm: 1.6, bend: 0.1, nod: 2.3, roll: Math.min(0.95, 0.3 + f.t * 0.3), step: 0 } : f.held && f.d < 8 ? { lean: 0.55 + grown * 0.35, drop: 0.1 + grown * 0.14, arm: 0.3 + 1.3 * Math.max(0, 1 - f.d / 7), bend: 0.25, nod: 0.55 + grown * 0.35, roll: 0.3 + 1.1 * Math.min(1, f.d / 8), step: 0.7 } : { lean: 0.6 + grown * 0.32, drop: 0.08 + grown * 0.12, arm: 0.04, bend: 0.1, nod: 0.6 + grown * 0.32, roll: stand ? 1.75 : 1.15, step: 0.4 };
    for (const n in P0) P0[n] += (want[n as keyof typeof want] - P0[n]) * (jump || near ? 1 : peer ? 0.18 : has ? 0.8 : 0.42);
    const s = Math.sin(f.walked / 1.15 * Math.PI), c = Math.cos(f.walked / 1.15 * Math.PI), tw = still ? 0 : (rnd() - 0.5) * (hunt ? 0.22 : 0.065), bow = P0.drop * 2.1;
    hips.position.y = (f.flat ? 0.42 : f.hang ? 0.5 : 1.7) - P0.drop - Math.abs(c) * 0.05 * P0.step * 2;
    spine.rotation.set(-P0.lean, s * 0.13 * P0.step, tw * 0.3);
    const crane = has || drag || f.flat || f.hang || peer ? 0 : 0.5;   /* the neck goes forward and the face comes back up */
    neck.rotation.set(P0.nod * 0.5 - crane, 0, P0.roll * 0.35 + tw); head.rotation.set(P0.nod * 0.5 + crane - (peer || has ? 0 : Math.atan2(1.1, f.d)), tw * 1.5, P0.roll * 0.65 + lookTilt * 0.5 + tw);
    tilt.x = head.rotation.x; tilt.z = head.rotation.z; tail.visible = !f.flat && !f.hang; hair.scale.y = f.hang ? -1 : 1;
    const open = has || drag || hunt || (f.held && f.d < 5) ? 1 : 0; for (const q of small) { q.sh.rotation.set(open ? 1.35 + Math.sin(k * 1.7 + q.s) * 0.18 : 0.55, 0, q.s * (open ? 0.5 : -0.12)); q.el.rotation.x = open ? 0.45 + Math.sin(k * 2.3) * 0.2 : 2.35; }
    const spread = peer ? 0.28 : 0;
    for (const [b, m] of [[L, 1], [Rr, -1]] as const) {
      b.th.rotation.x = s * m * P0.step + bow; b.kn.rotation.x = -Math.max(0, c * m) * P0.step * 1.5 - bow * 2;
      b.sh.rotation.set(P0.arm + P0.lean * 0.9 - s * m * P0.step * 0.35, 0, m * (-0.1 - spread) + tw * 0.5);
      b.th.rotation.z = b.kn.rotation.z = 0; b.sh.scale.y = 1.12 + grown * 0.25 + (peer && m > 0 ? Math.min(1, f.t / 1.8) * 0.55 : 0);   /* one arm, into the vent, longer than it was */
      if (f.flat) { b.th.rotation.x = -1.3 + s * m * 0.35; b.kn.rotation.x = -0.25; b.th.rotation.z = m * -0.35; }
      if (f.hang) { b.th.rotation.x = 1.9; b.kn.rotation.x = -2.35; b.th.rotation.z = m * -0.5; }
      b.el.rotation.x = P0.bend + (hunt ? s * m * 0.25 : 0); b.ha.rotation.x = hunt ? -0.52 : peer ? -0.25 : 0.1;
    }
  }
  /** nothing but its shadow */
  function shade(v: boolean) { for (const m of [skin, teeth, black, glass.material, rimMat, eye, heat, brass.material]) { m.colorWrite = !v; if (m !== glass.material) m.depthWrite = !v; } }
  return { root, head, pose, shade };
}
