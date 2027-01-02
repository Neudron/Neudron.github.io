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
function bundle(len: number, n: number, amp: number, r = 0.011, up = false): any {
  const e = V(0, up ? len : -len, 0), l: any[] = [];
  for (let k = 0; k < n; k++) l.push(wire(V(0, 0, 0), e, amp * (0.5 + rnd() * 0.8), r * (0.7 + rnd() * 0.7), 1 + rnd() * 2, k % 3 ? 0 : 0.16));
  return join(l);
}
export function makeFoe() {
  const skin = new THREE.MeshLambertMaterial({ color: '#43303d', emissive: '#050306' }), root = new THREE.Group();
  const hot = new THREE.MeshBasicMaterial({ color: '#ff3a24' }), eye = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  /* something dark inside the wire: against small lights it is a hole in the shape of a man */
  const black = new THREE.MeshBasicMaterial({ color: 0 }), core = (len: number, r: number, to: any, y = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.45, r * 1.1, len, 6), black); m.position.y = y - len / 2; to.add(m); return m; };
  const bone = (g: any, at: any, to: any) => { const m = new THREE.Mesh(g, skin); m.castShadow = true; m.position.copy(at); to.add(m); return m; };
  const hips = new THREE.Group(); hips.position.y = 1.42; root.add(hips);
  const spine = new THREE.Group(); hips.add(spine);
  bone(bundle(0.8, 8, 0.045, 0.012, true), V(0, 0, 0), spine);
  bone(join([wire(V(-0.15, 0, 0), V(0.15, 0, 0), 0.04, 0.014, 1), wire(V(-0.14, 0.03, 0), V(0.14, -0.02, 0), 0.05, 0.01, 2)]), V(0, 0, 0), hips);
  /* no ribs: a cage of snapped wire round the coil, and the collar the arms hang from */
  const ribs: any[] = [];
  for (let k = 0; k < 15; k++) {
    const a = rnd() * 6.28, w = 0.1 + rnd() * 0.09, y = 0.26 + rnd() * 0.2, q = (t: number, r: number, h: number) => V(Math.cos(a + t) * r, h, Math.sin(a + t) * r * 0.62 - 0.02);
    ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([q(0, 0.03, y - 0.16), q(0.5, w, y), q(0.9 + rnd(), w * 1.25, y + 0.2), q(1.6, w * 0.8, y + 0.42), k % 4 ? q(2, 0.03, 0.78) : q(1.9, w * 1.9, y + 0.5)]), 12, 0.005 + rnd() * 0.007, 3));
  }
  ribs.push(wire(V(-0.3, 0.77, 0), V(0.3, 0.77, 0), 0.03, 0.015, 2), wire(V(-0.28, 0.74, 0), V(0.28, 0.79, 0), 0.045, 0.01, 3));
  bone(join(ribs), V(0, 0, 0), spine);
  core(0.8, 0.13, spine, 0.82).scale.z = 0.55; core(0.3, 0.05, spine, 1.08);
  /* a coil where a heart would be; it heats up when it has seen you */
  const coil: any[] = []; for (let k = 0; k <= 60; k++) coil.push(V(Math.cos(k * 0.9) * 0.045, 0.52 + k * 0.0026, -0.03 + Math.sin(k * 0.9) * 0.045));
  const heat = new THREE.MeshBasicMaterial({ color: '#040101' });
  const heart = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 110, 0.007, 3), heat); spine.add(heart);

  const neck = new THREE.Group(); neck.position.y = 0.8; spine.add(neck);
  bone(bundle(0.24, 5, 0.022, 0.011, true), V(0, 0, 0), neck);
  let dark: any;
  const head = new THREE.Group(); head.position.y = 0.23; neck.add(head);
  const brass = new THREE.Mesh(new THREE.LatheGeometry([[0.03, 0], [0.062, 0.01], [0.055, 0.03], [0.066, 0.045], [0.055, 0.06], [0.066, 0.075], [0.055, 0.09], [0.07, 0.105]].map(([a, b]) => new THREE.Vector2(a, b)), 9), new THREE.MeshLambertMaterial({ color: '#b39a78', side: THREE.DoubleSide, flatShading: true }));
  brass.castShadow = true; head.add(brass);
  const prof = [[0.066, 0.1], [0.085, 0.14], [0.135, 0.2], [0.17, 0.27], [0.178, 0.33], [0.165, 0.39], [0.125, 0.44], [0.06, 0.47], [0.005, 0.478]].map(([a, b]) => new THREE.Vector2(a, b));
  const shell = new THREE.LatheGeometry(prof, 14).toNonIndexed(), P = shell.attributes.position.array, keep: number[] = [];
  for (let i = 0; i < P.length; i += 9) {                       /* the blow took the crown and one cheek */
    const x = (P[i] + P[i + 3] + P[i + 6]) / 3, y = (P[i + 1] + P[i + 4] + P[i + 7]) / 3;
    if (y > 0.4 + Math.sin(i) * 0.05 || (x > 0.07 && y > 0.3 + Math.sin(i * 7) * 0.05)) continue;
    for (let k = 0; k < 9; k++) keep.push(P[i + k]);
  }
  const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); gl.computeVertexNormals();
  const glass = new THREE.Mesh(gl, new THREE.MeshPhongMaterial({ color: '#3a3050', specular: '#564d6d', shininess: 28, transparent: true, opacity: 0.55, side: THREE.DoubleSide, flatShading: true, depthWrite: false }));
  const rim = new THREE.LineSegments(new THREE.EdgesGeometry(gl, 24), new THREE.LineBasicMaterial({ color: '#a08fc0', transparent: true, opacity: 0.7 })); head.add(glass, rim); head.scale.setScalar(1.42);
  const zig = [V(-0.05, 0.1, 0), V(-0.075, 0.27, 0), V(-0.05, 0.33, 0), V(-0.025, 0.27, 0), V(0, 0.34, 0), V(0.025, 0.27, 0), V(0.05, 0.33, 0), V(0.075, 0.27, 0), V(0.05, 0.1, 0)];
  const fil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zig, false, 'catmullrom', 0.1), 40, 0.006, 3), heat); head.add(fil);
  { const m = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), black); m.position.y = 0.3; head.add(m); dark = m; }
  /* the two lights that watched you in the old dark room */
  const eyes: any[] = [];
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.01), eye); e.position.set(s * 0.062, 0.25, -0.175); head.add(e); eyes.push(e); }
  const glow = new THREE.PointLight('#ff2a18', 0, 6, 2); glow.position.set(0, 0.26, -0.3); head.add(glow);

  const limb = (s: number) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.29, 0.77, 0); spine.add(sh); bone(bundle(0.62, 6, 0.03), V(0, 0, 0), sh); core(0.62, 0.035, sh);
    bone(join([wire(V(-0.06, 0.02, -0.05), V(0.06, -0.04, 0.06), 0.04, 0.011, 1.5, 0.14)]), V(0, 0, 0), sh);
    const el = new THREE.Group(); el.position.y = -0.62; sh.add(el); bone(bundle(0.66, 5, 0.024), V(0, 0, 0), el); core(0.66, 0.028, el);
    bone(join([wire(V(-0.05, 0.02, 0), V(0.05, -0.03, 0.04), 0.035, 0.009, 2, 0.12)]), V(0, 0, 0), el);
    const ha = new THREE.Group(); ha.position.y = -0.66; el.add(ha);
    const f: any[] = [];
    /* palm/knuckle wire cage so hands read clearly against light */
    f.push(wire(V(-0.065, -0.02, -0.01), V(0.065, -0.02, -0.01), 0.022, 0.011, 1.5));
    f.push(wire(V(-0.055, -0.075, -0.015), V(0.06, -0.075, -0.015), 0.018, 0.01, 1.5));
    /* five long crooked fingers with irregular spacing/curl */
    for (let k = 0; k < 5; k++) {
      const x = (k - 2) * (0.032 + rnd() * 0.014), jy = (rnd() - 0.5) * 0.035;
      f.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x * 1.1, -0.02, 0), V(x * 1.65, -0.1 + jy, -0.025 - rnd() * 0.03), V(x * 2.2, -0.22 + jy, -0.015 - rnd() * 0.04), V(x * 2.45, -0.32 - rnd() * 0.12, -0.075 - rnd() * 0.05)]), 8, 0.0085, 3));
    }
    /* opposing thumb wire */
    f.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * -0.05, -0.03, -0.01), V(s * -0.12, -0.09, -0.06), V(s * -0.15, -0.16, -0.12)]), 6, 0.0095, 3));
    bone(join(f), V(0, 0, 0), ha);
    const th = new THREE.Group(); th.position.set(s * 0.14, 0, 0); hips.add(th); bone(bundle(0.72, 6, 0.032), V(0, 0, 0), th); core(0.72, 0.05, th);
    const kn = new THREE.Group(); kn.position.y = -0.72; th.add(kn); bone(bundle(0.7, 5, 0.025), V(0, 0, 0), kn); core(0.7, 0.035, kn);
    bone(join([wire(V(-0.05, 0.03, -0.04), V(0.05, -0.03, 0.04), 0.035, 0.011, 2, 0.14)]), V(0, 0, 0), kn);
    const t: any[] = []; for (let k = -1; k < 2; k++) t.push(wire(V(0, 0, 0), V(k * 0.06, 0.005, -0.2), 0.012, 0.009, 1)); bone(join(t), V(0, -0.69, 0), kn);
    return { sh, el, ha, th, kn };
  };
  const L = limb(-1), Rr = limb(1);
  const P0: Record<string, number> = { lean: 0, drop: 0, arm: 0, bend: 0, nod: 0, roll: 0, step: 0.3 };
  let held = -1;
  /** t in seconds. The pose changes ten times a second and holds between: wrong in the way a puppet is wrong. */
  function pose(t: number, f: Foe, still = false, has = false) {
    root.visible = f.shown && f.mood !== 'off' && f.mood !== 'gone'; root.position.set(f.x, 0, f.z); root.rotation.y = f.yaw;
    const hunt = f.mood === 'hunt', peer = f.mood === 'peer', k = Math.floor(t * (hunt ? 14 : 10));
    eye.color.set(has ? '#000000' : '#ffffff'); for (const e of eyes) if (has) e.scale.set(0.75, 1.5, 1); else e.scale.setScalar(Math.max(1, f.d / 5));   /* far off they are all there is of it */
    rim.visible = has || f.held; for (const e of eyes) e.visible = has || f.held || hunt || peer;   /* roaming it has no eyes, only an outline */
    dark.visible = !has;                                           /* lit from inside only when it has you */
    heat.color.set(has ? '#ff5a34' : '#040101'); glow.intensity = has ? 5 : 0;   /* no sign of anger until it has you */
    if (k === held || (f.held && !has)) return;                        /* in the light it is a thing that hangs there */
    held = k;
    /* peer folds down to the 1.15 m duct mouth: head near 0.75 m eye line, hands braced low, eerie sideways tilt */
    const want = has ? { lean: 0.6, drop: 0.4, arm: 1.7, bend: 1.1, nod: 0.42, roll: 0.22, step: 0 } : hunt ? { lean: 0.55, drop: 0.12, arm: 1.25, bend: 0.5, nod: 0.5, roll: 0, step: 0.85 } : peer ? { lean: 1.78, drop: 0.5, arm: 1.35, bend: 0.65, nod: 1.78, roll: Math.min(1.35, 0.55 + f.t * 0.35), step: 0 } : { lean: 0.08, drop: 0, arm: 0.04, bend: 0.1, nod: 0.12, roll: 0.16, step: 0.36 };
    for (const n in P0) P0[n] += (want[n as keyof typeof want] - P0[n]) * (peer ? 0.16 : has ? 0.8 : 0.42);
    const s = Math.sin(f.walked / 1.15 * Math.PI), c = Math.cos(f.walked / 1.15 * Math.PI), tw = still ? 0 : (rnd() - 0.5) * (hunt ? 0.2 : 0.06), bow = P0.drop * 2.1;
    hips.position.y = 1.42 - P0.drop - Math.abs(c) * 0.05 * P0.step * 2;
    spine.rotation.set(-P0.lean, s * 0.12 * P0.step, tw * 0.3);
    neck.rotation.set(P0.nod * 0.5, 0, P0.roll * 0.35 + tw); head.rotation.set(P0.nod * 0.5, tw * 1.5, P0.roll * 0.65 + tw);
    for (const [b, m] of [[L, 1], [Rr, -1]] as const) {
      b.th.rotation.x = s * m * P0.step + bow; b.kn.rotation.x = -Math.max(0, c * m) * P0.step * 1.5 - bow * 2;
      b.sh.rotation.set(P0.arm + P0.lean * 0.9 - s * m * P0.step * 0.35, 0, m * -0.1 + tw * 0.5); b.el.rotation.x = P0.bend + (hunt ? s * m * 0.25 : 0); b.ha.rotation.x = hunt ? -0.5 : 0.1;
    }
  }
  return { root, head, pose };
}
