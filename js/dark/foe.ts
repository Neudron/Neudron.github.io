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
  /* oxidized charred copper-slate wire: catches cold rim glints from the lamp and pilot lights so the silhouette
     reads cleanly in mid/close/duct views without ever emitting red anger light (fear rule 8). */
  const skin = new THREE.MeshPhongMaterial({ color: '#61536e', specular: '#c8bcdf', shininess: 26, emissive: '#0c0912' }), root = new THREE.Group();
  const eye = new THREE.MeshBasicMaterial({ color: '#eaf2ff' });
  /* something dark inside the wire: slimmed slightly so light cuts through the ribcage and legs,
     yet against small pilot lights it still reads as a tall hole in the shape of a man */
  const black = new THREE.MeshBasicMaterial({ color: 0 });
  const core = (len: number, r: number, to: any, y = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 0.95, len, 6), black); m.position.y = y - len / 2; to.add(m); return m; };
  const bone = (g: any, at: any, to: any) => { const m = new THREE.Mesh(g, skin); m.castShadow = true; m.position.copy(at); to.add(m); return m; };
  const hips = new THREE.Group(); hips.position.y = 1.42; root.add(hips);
  const spine = new THREE.Group(); hips.add(spine);
  bone(bundle(0.8, 8, 0.045, 0.012, true), V(0, 0, 0), spine);
  bone(join([wire(V(-0.15, 0, 0), V(0.15, 0, 0), 0.04, 0.014, 1), wire(V(-0.14, 0.03, 0), V(0.14, -0.02, 0), 0.05, 0.01, 2)]), V(0, 0, 0), hips);
  /* snapped wire cage around the chest + wide frayed collar so shoulders silhouette clearly */
  const ribs: any[] = [];
  for (let k = 0; k < 16; k++) {
    const a = rnd() * 6.28, w = 0.11 + rnd() * 0.095, y = 0.25 + rnd() * 0.22, q = (t: number, r: number, h: number) => V(Math.cos(a + t) * r, h, Math.sin(a + t) * r * 0.62 - 0.02);
    ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([q(0, 0.03, y - 0.16), q(0.5, w, y), q(0.9 + rnd(), w * 1.28, y + 0.2), q(1.6, w * 0.82, y + 0.42), k % 4 ? q(2, 0.03, 0.78) : q(1.9, w * 1.95, y + 0.52)]), 12, 0.0055 + rnd() * 0.007, 3));
  }
  ribs.push(wire(V(-0.32, 0.77, 0), V(0.32, 0.77, 0), 0.032, 0.016, 2), wire(V(-0.29, 0.74, 0), V(0.29, 0.79, 0), 0.048, 0.011, 3));
  bone(join(ribs), V(0, 0, 0), spine);
  core(0.76, 0.11, spine, 0.8).scale.z = 0.5; core(0.28, 0.042, spine, 1.06);
  /* a coil where a heart would be; stays dark charcoal until it has you */
  const coil: any[] = []; for (let k = 0; k <= 60; k++) coil.push(V(Math.cos(k * 0.9) * 0.046, 0.52 + k * 0.0026, -0.03 + Math.sin(k * 0.9) * 0.046));
  const heat = new THREE.MeshBasicMaterial({ color: '#09070d' });
  const heart = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 110, 0.0075, 3), heat); spine.add(heart);

  const neck = new THREE.Group(); neck.position.y = 0.8; spine.add(neck);
  bone(bundle(0.24, 6, 0.028, 0.011, true), V(0, 0, 0), neck);
  bone(join([wire(V(-0.07, 0.04, 0.04), V(0.08, 0.2, 0.05), 0.032, 0.01, 2, 0.14), wire(V(0.06, 0.02, 0.05), V(-0.07, 0.22, 0.04), 0.03, 0.009, 2, 0.12)]), V(0, 0, 0), neck);
  let dark: any;
  const head = new THREE.Group(); head.position.y = 0.23; neck.add(head);
  const brass = new THREE.Mesh(new THREE.LatheGeometry([[0.03, 0], [0.062, 0.01], [0.055, 0.03], [0.066, 0.045], [0.055, 0.06], [0.066, 0.075], [0.055, 0.09], [0.07, 0.105]].map(([a, b]) => new THREE.Vector2(a, b)), 9), new THREE.MeshPhongMaterial({ color: '#b89f7c', specular: '#ebd8b4', shininess: 30, side: THREE.DoubleSide, flatShading: true }));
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
  const glass = new THREE.Mesh(gl, new THREE.MeshPhongMaterial({ color: '#463d5e', specular: '#a494c8', shininess: 38, transparent: true, opacity: 0.6, side: THREE.DoubleSide, flatShading: true, depthWrite: false }));
  const rimMat = new THREE.LineBasicMaterial({ color: '#c8b8eb', transparent: true, opacity: 0.82 });
  const rim = new THREE.LineSegments(new THREE.EdgesGeometry(gl, 22), rimMat); head.add(glass, rim); head.scale.setScalar(1.42);
  /* exposed snapped tungsten lead-in posts + coiled broken filament inside the shattered dome */
  const posts = join([wire(V(-0.045, 0.1, 0), V(-0.068, 0.34, -0.015), 0.008, 0.005, 0.5), wire(V(0.045, 0.1, 0), V(0.072, 0.31, 0.01), 0.008, 0.005, 0.5)]);
  head.add(new THREE.Mesh(posts, skin));
  const zig = [V(-0.066, 0.33, -0.015), V(-0.042, 0.25, 0.01), V(-0.018, 0.35, -0.01), V(0.008, 0.26, 0.012), V(0.036, 0.34, -0.008), V(0.07, 0.3, 0.01)];
  const fil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zig, false, 'catmullrom', 0.15), 40, 0.0065, 3), heat); head.add(fil);
  { const m = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), black); m.position.y = 0.265; head.add(m); dark = m; }
  /* two crisp recessed asymmetric eye pinpricks backed by dark socket slivers when watching; jagged void fractures when caught */
  const eyes: any[] = [], sockets: any[] = [];
  for (const [s, dy, rz] of [[-1, 0.007, 0.16], [1, -0.006, -0.22]] as const) {
    const sk = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.058, 0.008), black);
    sk.position.set(s * 0.056, 0.255 + dy, -0.165); sk.rotation.z = rz; head.add(sk); sockets.push(sk);
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.042, 0.012), eye);
    e.position.set(s * 0.056, 0.255 + dy, -0.174); e.rotation.z = rz; head.add(e); eyes.push(e);
  }
  const glow = new THREE.PointLight('#ff2a18', 0, 6, 2); glow.position.set(0, 0.26, -0.3); head.add(glow);

  const limb = (s: number) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.3, 0.77, 0); spine.add(sh); bone(bundle(0.62, 6, 0.03), V(0, 0, 0), sh); core(0.62, 0.028, sh);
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
      f.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x * 1.1, -0.02, 0), V(x * 1.7, -0.1 + jy, -0.025 - rnd() * 0.03), V(x * 2.25, -0.22 + jy, -0.015 - rnd() * 0.04), V(x * 2.55, -0.34 - rnd() * 0.12, -0.08 - rnd() * 0.05)]), 8, 0.009, 3));
    }
    /* opposing thumb wire */
    f.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * -0.05, -0.03, -0.01), V(s * -0.12, -0.09, -0.06), V(s * -0.16, -0.17, -0.12)]), 6, 0.01, 3));
    bone(join(f), V(0, 0, 0), ha);
    const th = new THREE.Group(); th.position.set(s * 0.145, 0, 0); hips.add(th); bone(bundle(0.72, 6, 0.034), V(0, 0, 0), th); core(0.72, 0.038, th);
    const kn = new THREE.Group(); kn.position.y = -0.72; th.add(kn); bone(bundle(0.7, 5, 0.027), V(0, 0, 0), kn); core(0.7, 0.026, kn);
    bone(join([wire(V(-0.05, 0.03, -0.04), V(0.05, -0.03, 0.04), 0.035, 0.012, 2, 0.15)]), V(0, 0, 0), kn);
    const t: any[] = []; for (let k = -1; k < 2; k++) t.push(wire(V(0, 0, 0), V(k * 0.065, 0.005, -0.21), 0.012, 0.01, 1)); bone(join(t), V(0, -0.69, 0), kn);
    return { sh, el, ha, th, kn };
  };
  const L = limb(-1), Rr = limb(1);
  const P0: Record<string, number> = { lean: 0, drop: 0, arm: 0, bend: 0, nod: 0, roll: 0, step: 0.3 };
  let held = -1, wasHeld = false, lookTicks = 0, lookTilt = 0;
  /** t in seconds. The pose changes in irregular puppet steps and holds between.
      When held in your light it hangs dead-still; only after you look away and catch it again does its broken head tick crooked. */
  function pose(t: number, f: Foe, still = false, has = false) {
    root.visible = f.shown && f.mood !== 'off' && f.mood !== 'gone'; root.position.set(f.x, 0, f.z); root.rotation.y = f.yaw;
    const hunt = f.mood === 'hunt', peer = f.mood === 'peer';
    if (f.held && !wasHeld && !still && !has) { lookTicks++; lookTilt = (lookTicks % 2 ? 1 : -1) * (0.12 + (lookTicks % 3) * 0.08); head.rotation.z = P0.roll * 0.65 + lookTilt; }
    wasHeld = f.held;
    const k = Math.floor(t * (hunt ? 12.5 : 8.5) + (still ? 0 : Math.sin(t * 2.7) * 0.45));
    eye.color.set(has ? '#000000' : '#eaf2ff');
    for (let i = 0; i < eyes.length; i++) {
      const e = eyes[i];
      if (has) { e.scale.set(1.1 + i * 0.35, 1.9 - i * 0.25, 1); e.rotation.z = i ? -0.42 : 0.36; }
      else { const sc = Math.max(0.85, Math.min(2.2, f.d / 5.5)); e.scale.set(sc * (i ? 0.9 : 1.05), sc, 1); e.rotation.z = i ? -0.22 : 0.16; }
    }
    rim.visible = true; rimMat.opacity = has ? 0.92 : f.held ? 0.82 : peer ? 0.62 : 0.26; /* fractured glass rim catches faint ambient light without glowing */
    const showEyes = has || f.held || hunt || peer;
    for (const e of eyes) e.visible = showEyes;   /* roaming it has no eyes, only an outline */
    for (const sk of sockets) sk.visible = showEyes && !has;
    dark.visible = !has;                                               /* lit from inside only when it has you */
    heat.color.set(has ? '#ff6430' : '#09070d'); glow.intensity = has ? 5.5 : 0;   /* fear rule 8: zero red anger glow before caught */
    if (k === held || (f.held && !has)) return;                        /* in the light it hangs dead-still */
    held = k;
    /* peer folds down to the 1.15 m duct mouth: head near 0.72 m eye line, splayed hands braced wide around the opening */
    const want = has ? { lean: 0.58, drop: 0.4, arm: 1.7, bend: 1.1, nod: 0.42, roll: 0.26, step: 0 } : hunt ? { lean: 0.55, drop: 0.12, arm: 1.28, bend: 0.52, nod: 0.5, roll: 0.08, step: 0.85 } : peer ? { lean: 1.8, drop: 0.52, arm: 1.4, bend: 0.62, nod: 1.8, roll: Math.min(1.4, 0.62 + f.t * 0.35), step: 0 } : { lean: 0.08, drop: 0, arm: 0.04, bend: 0.1, nod: 0.12, roll: 0.16, step: 0.36 };
    for (const n in P0) P0[n] += (want[n as keyof typeof want] - P0[n]) * (peer ? 0.18 : has ? 0.8 : 0.42);
    const s = Math.sin(f.walked / 1.15 * Math.PI), c = Math.cos(f.walked / 1.15 * Math.PI), tw = still ? 0 : (rnd() - 0.5) * (hunt ? 0.22 : 0.065), bow = P0.drop * 2.1;
    hips.position.y = 1.42 - P0.drop - Math.abs(c) * 0.05 * P0.step * 2;
    spine.rotation.set(-P0.lean, s * 0.13 * P0.step, tw * 0.3);
    neck.rotation.set(P0.nod * 0.5, 0, P0.roll * 0.35 + tw); head.rotation.set(P0.nod * 0.5, tw * 1.5, P0.roll * 0.65 + lookTilt * 0.5 + tw);
    const spread = peer ? 0.28 : 0;
    for (const [b, m] of [[L, 1], [Rr, -1]] as const) {
      b.th.rotation.x = s * m * P0.step + bow; b.kn.rotation.x = -Math.max(0, c * m) * P0.step * 1.5 - bow * 2;
      b.sh.rotation.set(P0.arm + P0.lean * 0.9 - s * m * P0.step * 0.35, 0, m * (-0.1 - spread) + tw * 0.5);
      b.el.rotation.x = P0.bend + (hunt ? s * m * 0.25 : 0); b.ha.rotation.x = hunt ? -0.52 : peer ? -0.25 : 0.1;
    }
  }
  return { root, head, pose };
}
