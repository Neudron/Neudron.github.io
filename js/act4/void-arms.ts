/* void-arms.js: the two arms that come out of the cube.
   ───────────────────────────────────────────────────────────────────
   THE SWITCHBLADE. An arm is a hole cut out of a torn violet rag: two thin
   black bones, an elbow like a thorn, and a hand that is a sword until it
   opens into three long knives and a hooked thumb. The page is almost black,
   so a black arm cannot carry itself on an outline: the rag behind it and the
   ground edge of every blade (bone) do that.

   It moves like a drawing, not like a spring. It holds a pose dead still,
   trembling, and the next frame it is somewhere else, with the whole swing
   standing in the air as one solid crescent (cut) that tears into slivers.

   This file owns the anatomy, the pixels, the poses and the acting.
   crack-duel.ts asks for parry / claw / clap, crack-cine.ts for show.
   Every pose is a list of keys read at a time, so any moment can be drawn
   alone; the fingers and the rag trail by reading the same list a few frames
   earlier. Pixels are set by hand in a small id buffer: no soft edges. */
(function () {
  'use strict';
  const NEU: any = window.NEU = window.NEU || {};
  type P = number[];
  const PI = Math.PI, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const rnd = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const at = (p: P, a: number, d: number, o = 0): P => [p[0] + Math.cos(a) * d - Math.sin(a) * o, p[1] + Math.sin(a) * d + Math.cos(a) * o];
  const near = (a: number, to: number) => a + Math.round((to - a) / (2 * PI)) * 2 * PI;      /* the same angle, the short way round */

  /* ── pixels ───────────────────────────────────────────────────────
     Every part is filled into one id buffer, later parts over earlier ones.
     Then void that touches the open air turns to bone, and void that touches
     another part of itself to violet. Void on the rag gets no line at all.
     A part that is `back` is cut off by the cube (the span of it on every row),
     and gets no line along that cut. Everything asked for in one call is put on
     the canvas in one go (flush). */
  const VOID = 1, BONE = 2, VIO = 3, DEEP = 4, DUSK = 5;
  const inks = (c: string[]) => Uint32Array.from([0].concat(c.map((h) => (255 << 24 | parseInt(h.slice(5, 7), 16) << 16 | parseInt(h.slice(3, 5), 16) << 8 | parseInt(h.slice(1, 3), 16)) >>> 0)));
  const INKS: { [k: string]: Uint32Array } = {
    real: inks(['#08080B', '#EDE7DE', '#B892FF', '#6648AD', '#3A2B60']),
    key: inks(['#ff0000', '#00ff00', '#ff00ff', '#00ffff', '#f04000']),       /* crack-cine's colours, in front of the cube */
    far: inks(['#000000', '#0000ff', '#0000ff', '#0000ff', '#000000'])        /* and behind it */
  };
  let W = 0, H = 0, rl = new Int16Array(0), rr = new Int16Array(0), id = new Uint8Array(0), mat: number[] = [0], back: number[] = [0], hl = new Int16Array(0), hr = new Int16Array(0), x0 = 0, y0 = 0, x1 = 0, y1 = 0, pad: any = null, padG: any = null, im: any = null, px = new Uint32Array(0);
  /* rl, rr: the first and last painted column of every row, so that empty picture is never walked */
  const mark = (y: number, l: number, r: number) => { if (l < rl[y]) rl[y] = l; if (r > rr[y]) rr[y] = r; if (l < x0) x0 = l; if (r > x1) x1 = r; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  const clear = () => { rl.fill(32000); rr.fill(-1); mat = [0]; back = [0]; x0 = W; y0 = H; x1 = y1 = -1; };
  function begin(g: any) {
    if (g.canvas.width !== W || g.canvas.height !== H) { W = g.canvas.width; H = g.canvas.height; id = new Uint8Array(W * H); rl = new Int16Array(H); rr = new Int16Array(H); hl = new Int16Array(H); hr = new Int16Array(H); pad = null; clear(); }
  }
  /* the cube, as the span it covers on every row */
  function behind(hull: P[]) {
    hl.fill(W); hr.fill(-1);
    for (let i = 0; i < hull.length; i++) { const a = hull[i], b = hull[(i + 1) % hull.length], lo = Math.max(0, Math.ceil(Math.min(a[1], b[1]) - 0.5)), hi = Math.min(H - 1, Math.floor(Math.max(a[1], b[1]) - 0.5)); for (let y = lo; y <= hi; y++) { const x = mix(a[0], b[0], (y + 0.5 - a[1]) / (b[1] - a[1] || 1)) - 0.5; hl[y] = Math.min(hl[y], Math.max(0, Math.ceil(x))); hr[y] = Math.max(hr[y], Math.min(W - 1, Math.floor(x))); } }
  }
  const part = (m: number, cut = false, air = false) => { back.push((cut ? 1 : 0) + (air ? 2 : 0)); return mat.push(m) - 1; };      /* air: a track in the air, it gets no moat */
  const run = (n: number, a: number, b: number) => { const I = id; if (b - a > 40) I.fill(n, a, b); else for (let i = a; i < b; i++) I[i] = n; };      /* most of them are short */
  /* each edge leaves its crossing on the rows it passes, kept in order; then the rows are filled */
  const MAX = 32; let hit = new Float32Array(0), way = new Int8Array(0), many = new Uint8Array(0);
  function fill(q: P[], n: number) {
    const N = q.length, cut = back[n] & 1; let a = H, b = -1;
    if (many.length !== H) { many = new Uint8Array(H); hit = new Float32Array(H * MAX); way = new Int8Array(H * MAX); }
    for (let i = 0, p = q[N - 1]; i < N; i++) {
      const r = q[i], down = r[1] > p[1], t = down ? p : r, e = down ? r : p, lo = Math.max(0, Math.ceil(t[1] - 0.5)), hi = Math.min(H - 1, Math.ceil(e[1] - 0.5) - 1);
      if (lo <= hi) {
        const slope = (e[0] - t[0]) / (e[1] - t[1]); let x = t[0] + (lo + 0.5 - t[1]) * slope;
        if (lo < a) a = lo; if (hi > b) b = hi;
        for (let y = lo; y <= hi; y++, x += slope) { const m = many[y], o = y * MAX; if (m === MAX) continue; let j = o + m; while (j > o && hit[j - 1] > x) { hit[j] = hit[j - 1]; way[j] = way[j - 1]; j--; } hit[j] = x; way[j] = down ? 1 : -1; many[y] = m + 1; }
      }
      p = r;
    }
    for (let y = a; y <= b; y++) {
      const o = y * MAX, m = o + many[y]; many[y] = 0;
      for (let i = o, w = 0; i < m - 1; i++) {
        w += way[i]; if (!w) continue;
        const l = Math.max(0, Math.ceil(hit[i] - 0.5)), r = Math.min(W - 1, Math.floor(hit[i + 1] - 0.5)); if (r < l) continue;
        if (cut && hr[y] >= l && hl[y] <= r) { if (hl[y] > l) run(n, y * W + l, y * W + hl[y]); if (hr[y] < r) run(n, y * W + hr[y] + 1, y * W + r + 1); } else run(n, y * W + l, y * W + r + 1);
        mark(y, l, r);
      }
    }
  }
  /* a point thinner than a pixel still gets its pixels */
  function line(a: P, b: P, n: number) {
    const k = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1));
    if (k > 4000) return;
    for (let i = 0; i <= k; i++) { const x = Math.floor(mix(a[0], b[0], i / k)), y = Math.floor(mix(a[1], b[1], i / k)); if (x < 0 || y < 0 || x >= W || y >= H || back[n] & 1 && x >= hl[y] && x <= hr[y]) continue; id[y * W + x] = n; mark(y, x, x); }
  }
  /* thick: how wide the bone line is. moat: how far round an arm the picture behind it is blacked out, so that it reads on broken glass */
  function flush(g: any, ink: Uint32Array, thick: number, moat = 0) {
    if (x1 < x0 || y1 < y0) { clear(); return; }
    x0 = Math.max(0, x0 - moat); y0 = Math.max(0, y0 - moat); x1 = Math.min(W - 1, x1 + moat); y1 = Math.min(H - 1, y1 + moat);
    if (!pad) { pad = document.createElement('canvas'); pad.width = W; pad.height = H; padG = pad.getContext('2d'); im = padG.createImageData(W, H); px = new Uint32Array(im.data.buffer); }
    const M = Uint8Array.from(mat), C = Uint8Array.from(back), black = ink[VOID], I = id, X = px, w0 = W, h0 = H, yb = y1, far = thick < 2 ? 1 : thick;
    for (let y = y0; y <= yb; y++) for (let x = rl[y], i = y * w0 + x, xb = rr[y]; x <= xb; x++, i++) {
      const v = I[i]; if (v === 0) continue;
      let m = M[v]; if (m > BONE || m === BONE && C[v] > 1) { X[i] = ink[m]; continue; }
      if ((m === VOID || m === BONE && moat) && !(I[i - 1] === v && I[i + 1] === v && I[i - w0] === v && I[i + w0] === v && (far < 2 || I[i - far] === v && I[i + far] === v && I[i - w0 * far] === v && I[i + w0 * far] === v))) {
        const cut = C[v] & 1, wide = C[v] > 1 ? 0 : moat; let over = false, open = false;
        for (let k = 0; k < 4; k++) {
          const step = k === 0 ? -1 : k === 1 ? 1 : k === 2 ? -w0 : w0, room = k === 0 ? x : k === 1 ? w0 - 1 - x : k === 2 ? y : h0 - 1 - y;
          for (let d = 1, j = i + step; d <= thick && d <= room; d++, j += step) {
            const o = I[j], n = M[o];
            if (!o) { const ny = k < 2 ? y : y + (k === 2 ? -d : d), nx = k === 0 ? x - d : k === 1 ? x + d : x; if (cut && nx >= hl[ny] && nx <= hr[ny]) break; open = true; for (let e = d, q = j; e <= wide && e <= room && !I[q]; e++, q += step) if (!X[q]) X[q] = black; break; }
            if (d === 1 && o < v && n === VOID) over = true;
          }
        }
        if (m === VOID) m = open ? BONE : over ? VIO : VOID;
      }
      X[i] = ink[m];
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    padG.putImageData(im, 0, 0, x0, y0, w, h); g.drawImage(pad, x0, y0, w, h, x0, y0, w, h);
    for (let y = y0; y <= y1; y++) { if (rr[y] >= 0) id.fill(0, y * W + rl[y], y * W + rr[y] + 1); px.fill(0, y * W + x0, y * W + x1 + 1); }
    clear();
  }

  /* ── shapes ───────────────────────────────────────────────────────── */
  function limb(q: P[]): P[] {
    const l: P[] = [], r: P[] = [];
    q.forEach((p, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * p[2], ny = (b[0] - a[0]) / d * p[2]; l.push([p[0] + nx, p[1] + ny]); r.unshift([p[0] - nx, p[1] - ny]); });
    return l.concat(r);
  }
  function thorn(b: P, a: number, len: number, w: number, n: number, bend = 0) {
    const t = at(b, a, len, bend * len), c = at(b, a, len * 0.5, -bend * len * 0.3);
    fill(limb([[b[0], b[1], w], [c[0], c[1], w * 0.7], [t[0], t[1], 0.3]]), n); line(c, t, n);
  }
  /* a knife: a narrow neck, the belly at a fifth, then a long taper. `edge` is the ground side; it shows bone */
  interface Blade { root: P; a: number; len: number; w: number; bow: number }
  const BN = 14, point = (b: Blade) => at(b.root, b.a, b.len, b.bow * b.len);
  function spine(b: Blade): P[] {
    const t = at(b.root, b.a, b.len, b.bow * b.len), c = at(b.root, b.a, b.len * 0.45, -b.bow * b.len * 0.55), o: P[] = [];
    for (let i = 0; i <= BN; i++) { const k = i / BN, j = 1 - k; o.push([b.root[0] * j * j + 2 * c[0] * j * k + t[0] * k * k, b.root[1] * j * j + 2 * c[1] * j * k + t[1] * k * k]); }
    return o;
  }
  function blade(b: Blade, edge: number, cut = false, ground = 0.8) {
    const s = spine(b), out: P[] = [], rear: P[] = [], hi: P[] = [], lo: P[] = [], turn = Math.max(0.3, Math.abs(edge)), sg = edge < 0 ? -1 : 1;
    for (let i = 0; i <= BN; i++) {
      const k = i / BN, p = s[Math.max(0, i - 1)], q = s[Math.min(BN, i + 1)], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / d * sg, ny = (q[0] - p[0]) / d * sg;
      const w = b.w * turn * (k < 0.2 ? mix(0.5, 1, Math.sin(k / 0.2 * PI / 2)) : Math.pow(1 - (k - 0.2) / 0.8, 0.8)), f = w * 1.25, g = f * (1 - ground * Math.sin(clamp((k - 0.12) / 0.84) * PI));
      out.push([s[i][0] + nx * f, s[i][1] + ny * f]); rear.unshift([s[i][0] - nx * w * 0.6, s[i][1] - ny * w * 0.6]);
      if (k > 0.12 && k < 0.97) { hi.push([s[i][0] + nx * f, s[i][1] + ny * f]); lo.unshift([s[i][0] + nx * g, s[i][1] + ny * g]); }
    }
    const n = part(VOID, cut); fill(out.concat(rear), n); line(s[BN - 3], s[BN], n);
    if (b.w * turn > 2.4) fill(hi.concat(lo), part(BONE, cut));
  }
  /* torn cloth hanging off a line, its teeth swept along `dir` */
  function rag(q: P[], dir: number[], len: number, n: number, seed: number, t: number, n0: number) {
    const o: P[] = [], top: P[] = [], M = n * 2;
    for (let i = 0; i <= M; i++) {
      const k = i / M * (q.length - 1), j = Math.min(q.length - 2, Math.floor(k)), f = k - j, way = mix(dir[j], near(dir[j + 1], dir[j]), f), c: P = [mix(q[j][0], q[j + 1][0], f), mix(q[j][1], q[j + 1][1], f)], e = i / M;
      const l = len * (0.35 + 0.65 * Math.sin(PI * (0.1 + 0.8 * e))) * (0.5 + 1.05 * rnd(seed + i)) * (1 + 0.1 * Math.sin(t * 6 + i * 1.9));
      o.push(at(c, way + (i % 2 ? (rnd(seed + i * 3) - 0.5) * 0.4 + 0.1 * Math.sin(t * 4.3 + i) : 0), i % 2 ? l : Math.max(l * 0.5, len * 0.3))); top.unshift(c);
    }
    fill(o.concat(top), n0);
  }

  /* ── the arm ──────────────────────────────────────────────────────
     x y  the wrist, canvas px        a    where the hand points
     el   which side the elbow is on  e    1 the back of the hand, -1 the palm; through 0 it turns over
     shut 1 a sword, 0 a claw         fan  how far the knives spread      hook  how far they curl
     thumb more or less of it         z    how big the hand is            hid   1: cut off by the cube, it is inside
     out  how much of the arm has come out of the cube, 0..1
     over 1: the forearm lies straight behind the hand and passes in front of the cube
     long stretches the two bones, to go round a corner of the cube
     pin  where the four points are stuck, canvas px (thumb first) */
  interface Pose { x: number; y: number; a: number; el: number; e: number; shut: number; fan: number; hook: number; thumb: number; z: number; hid: number; over: number; long: number; out: number; pin?: P[] }
  const NUM = ['x', 'y', 'a', 'el', 'e', 'shut', 'fan', 'hook', 'thumb', 'z', 'hid', 'over', 'long', 'out'];
  const LEN = [58, 74, 61], WID = [6, 6.9, 6], OFF = [7, 0, -7], FAN = [0.5, -0.02, -0.52];
  /* the four blades of a hand: thumb, then the three knives. `lag`: how far behind the hand they trail */
  function knives(p: Pose, u: number, lag: number, t: number): { palm: P; list: Blade[] } {
    const z = p.z * u, h: P = [p.x, p.y], palm = at(h, p.a, 12 * z), e = p.e, s = p.shut, o: Blade[] = [], beat = Math.floor(t * 12);
    o.push({ root: at(h, p.a, 4 * z, 3 * z * e), a: p.a + e * mix(1.25 - 0.35 * p.hook, 1.95, s) - lag * 0.5, len: mix(36, 24, s) * p.thumb * z, w: 4.6 * z, bow: -e * 0.2 });
    for (let i = 0; i < 3; i++) {
      const wob = (1 - s) * (0.035 * Math.sin(t * 5 - i * 0.9) + 0.03 * (rnd(beat + i * 7) - 0.5));
      o.push({ root: at(palm, p.a, i === 1 ? s * -3 * z : 0, OFF[i] * z * e * (1 - 0.55 * s)), a: p.a + e * (FAN[i] * p.fan * (1 - s) + p.hook * (0.34 + 0.07 * i) * (1 - s) + wob) - lag * (0.55 + 0.22 * i) * (1 - 0.8 * s),
        len: (LEN[i] + (i === 1 ? 20 : 4) * s) * z, w: (WID[i] + (i === 1 ? 2 : -1.4) * s) * z, bow: e * ((0.1 + 0.3 * p.hook) * (1 - s)) - lag * 0.16 * (1 - s) });
    }
    if (p.pin) p.pin.forEach((q, i) => { const b = o[i], d = Math.hypot(q[0] - b.root[0], q[1] - b.root[1]); b.bow = (i ? e : -e) * 0.2; b.len = d / Math.hypot(1, b.bow); b.a = near(Math.atan2(q[1] - b.root[1], q[0] - b.root[0]) - Math.atan(b.bow), p.a); b.w = Math.min(b.w, d * 0.14); });
    return { palm, list: o };
  }
  function elbow(s: P, h: P, l1: number, l2: number, el: number): P {
    const d = Math.hypot(h[0] - s[0], h[1] - s[1]) || 1, m = (l1 + l2) * 0.985; if (d > m) { l1 *= d / m; l2 *= d / m; }
    return at(s, Math.atan2(h[1] - s[1], h[0] - s[0]) + el * Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), l1);
  }

  type Ease = 'snap' | 'ease' | 'in' | 'over' | 'lin';
  const EASE: { [k: string]: (k: number) => number } = { lin: (k) => k, snap: (k) => 1 - Math.pow(1 - k, 3), ease: (k) => k * k * (3 - 2 * k), in: (k) => k * k * k, over: (k) => 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2) };
  interface Key { at: number; dur: number; ease: Ease; p: Pose; cut: number }
  const key = (t: number, dur: number, ease: Ease, p: Pose, cut = 0): Key => ({ at: t, dur, ease, p, cut });
  /* between two poses the hand swings round the shoulder; out of the cube it comes straight */
  function between(a: Pose, b: Pose, k: number, s: P): Pose {
    const o: any = {}; for (const n of NUM) o[n] = mix((a as any)[n], (b as any)[n], k);
    if (!a.hid && !b.hid) {
      const ax = a.x - s[0], ay = a.y - s[1], bx = b.x - s[0], by = b.y - s[1], ra = Math.hypot(ax, ay), rb = Math.hypot(bx, by), ta = Math.atan2(ay, ax);
      if (ra > 20 && rb > 20) { const th = mix(ta, near(Math.atan2(by, bx), ta), k), r = mix(ra, rb, k); o.x = s[0] + Math.cos(th) * r; o.y = s[1] + Math.sin(th) * r; }
    } else o.hid = k >= 1 ? b.hid : 1;
    if (k > 0.55 ? b.pin : a.pin) o.pin = k > 0.55 ? b.pin : a.pin;
    return o;
  }
  function play(keys: Key[], t: number, s: P): Pose {
    const far = (i: number) => { const k = keys[i], n = keys[i + 1]; return k.dur ? clamp(((n && t > n.at ? n.at : t) - k.at) / k.dur) : 1; };
    let j = keys.length - 1; while (j > 0 && (t < keys[j].at || far(j) < 1)) j--;      /* the last one it came to rest in */
    let p = keys[j].p;
    for (let i = j + 1; i < keys.length && t >= keys[i].at; i++) p = between(p, keys[i].p, EASE[keys[i].ease](far(i)), s);
    return p;
  }

  interface Draw { u: number; t: number; side: number; hull?: boolean; calm?: boolean; size?: number; shake?: number; still?: boolean; bare?: boolean }
  interface Drawn { p: Pose; el: P; tip: P }
  /* one arm from the shoulder s, at time t of its keys */
  function arm(s: P, keys: Key[], t: number, o: Draw): Drawn {
    const u = o.u, now = play(keys, t, s), past: Pose[] = [now], side = o.side, seed = side * 13 + 40, jig = (o.shake || 1) * 1.6 * u, L = 70 * u * (o.size || 1) * now.long, calm = !!o.calm, hull = !!o.hull;
    const p = { ...now }, reach = Math.hypot(p.x - s[0], p.y - s[1]);
    if (p.hid > 0.5 && !o.still && reach < 110 * u && (p.x - s[0]) * side < 0) return { p, el: s, tip: s };
    if (!calm) { const b = Math.floor(o.t * 24); p.x += (rnd(b + seed) - 0.5) * jig; p.y += (rnd(b + seed + 9) - 0.5) * jig; p.a += (rnd(b + seed + 5) - 0.5) * 0.035; }
    /* how the hand has moved in the last frames: what hangs on it is late, and then swings past */
    let lag = 0, vx = 0, vy = 0;
    if (!calm) for (let i = 0; i < 6; i++) {
      past.push(play(keys, t - (i + 1) / 30, s)); const a = past[i], b = past[i + 1], dx = (a.x - b.x) / u, dy = (a.y - b.y) / u;
      if (b.hid) break;
      lag += [0.55, 0.42, 0.05, -0.22, -0.16, -0.05][i] * (clamp(a.a - b.a, -1.3, 1.3) * 0.5 + clamp(-dx * Math.sin(p.a) + dy * Math.cos(p.a), -60, 60) * 0.011);
      vx += dx * [0.5, 0.4, 0.3, 0.2, 0.1, 0.05][i]; vy += dy * [0.5, 0.4, 0.3, 0.2, 0.1, 0.05][i];
    }
    const h: P = [p.x, p.y], grow = clamp(p.out, 0.25, 1), bent = elbow(s, h, L * 0.95 * grow, L * grow, p.el), straight = at(h, p.a + PI, 100 * u * (o.size || 1) * p.long, side * 16 * u), el: P = [mix(bent[0], straight[0], p.over), mix(bent[1], straight[1], p.over)], up = Math.atan2(el[1] - s[1], el[0] - s[0]), f = Math.atan2(h[1] - el[1], h[0] - el[0]), O = p.el < 0 ? -1 : 1, w = u * (o.size || 1) * mix(0.7, 1, grow), fl = Math.hypot(h[0] - el[0], h[1] - el[1]);
    const line5 = [at(s, up, -4 * u), at(s, up, L * 0.45 * grow), el, at(el, f, fl * 0.5), at(h, p.a, 6 * u * p.z)], drag = Math.atan2(30 - vy, -side * 9 - vx), long = (1 + clamp(Math.hypot(vx, vy) / 90) * 0.7) * mix(0.3, 1, grow) * u * (o.size || 1);
    /* it falls, but it always stands a little off the bone it hangs from, on the inside of the elbow */
    const hang = (bone: number) => { const c = Math.cos(drag), d = Math.sin(drag), m = (-Math.sin(bone) * c + Math.cos(bone) * d) * O > 0.3 ? O : -O; return Math.atan2(d + Math.cos(bone) * m * 0.9, c - Math.sin(bone) * m * 0.9); };
    if (!o.bare) { const from = p.over > 0.5 ? 2 : 0, ways = [up, up, near(f, up) * 0.5 + up * 0.5, f, f].map(hang).slice(from), sleeve = line5.slice(from);      /* a forearm folded back in front of the cube wears only its own half */
      rag(sleeve, ways, 56 * long, 9, seed, o.t, part(DUSK, hull)); rag(sleeve, ways, 34 * long, 10, seed + 40, o.t + 1, part(DEEP, hull)); }
    if (!o.still && !calm) cuts(keys, t, s, o);
    /* the upper arm and the points of void that stand out of the glass where it comes through */
    let F = 0; const A = part(VOID, hull), lick = calm ? 1 : 0.85 + 0.3 * rnd(Math.floor(o.t * 12) + seed), wake = 1 + 1.1 * (1 - grow);
    if (!o.bare) {
      fill(limb([[s[0] - Math.cos(up) * 9 * u, s[1] - Math.sin(up) * 9 * u, 16 * w], [...at(s, up, 14 * u), 13 * w], [...at(s, up, L * 0.55 * grow), 7 * w], [...el, 8 * w]]), A);
      for (const [r, l, b] of [[-1.35, 34, 8], [-0.8, 20, 7], [0.85, 22, 7], [1.4, 40, 8]]) thorn([s[0] - side * 8 * u, s[1] + r * 11 * u], (side > 0 ? 0 : PI) + side * r, l * u * lick * wake, b * u, A, side * r * 0.1);
      F = part(VOID, hull && !p.over);
      /* elbow thorn, forearm, three thorns swept back along it */
      thorn(el, f + PI - O * 0.12, 44 * w, 8 * w, F, O * 0.12);
      fill([at(el, f, -4 * w, -O * 7 * w), at(el, f, fl * 0.24, -O * 10 * w), at(el, f, fl * 0.66, -O * 8 * w), at(h, f, 2 * w, -4.5 * w * O), at(h, f, 2 * w, 4.5 * w * O), at(el, f, fl * 0.62, O * 8 * w), at(el, f, fl * 0.3, O * 15 * w), at(el, f, -4 * w, O * 8 * w)], F);
      for (const [d, l, b] of [[0.34, 42, 7], [0.6, 35, 6], [0.82, 25, 5]]) thorn(at(el, f, fl * d, O * 5 * w), f + PI - O * (0.46 - d * 0.2) + lag * 0.25, l * w, b * w, F, O * 0.1);
      /* tears in it: the cloth shows through */
      for (const [a, b, d, m] of [[0.2, 0.52, 7, 2.2], [0.46, 0.8, 1.5, 1.7], [0.3, 0.44, -3, 1.2]]) { const c = part(DEEP, hull && !p.over), i = at(el, f, fl * a, O * d * w), j = at(el, f, fl * b, O * (d - 2.5) * w); fill(limb([[...i, 0.3], [(i[0] + j[0] * 2) / 3, (i[1] + j[1] * 2) / 3, m * w], [...j, 0.3]]), c); }
    }
    /* the hand */
    const inside = hull && p.hid > 0.5, K = knives(p, u, clamp(lag, -0.9, 0.9), calm ? 0 : o.t), z = p.z * u, k = K.palm, e = p.e, c = (x: number, y: number, a = p.a) => at(k, a, x * z, y * z * Math.max(0.35, Math.abs(e)));
    if (p.shut > 0.2) blade({ root: at(h, p.a, 3 * z, -3 * z * e), a: p.a - e * 2.1, len: 26 * z * p.shut, w: 4 * z * p.shut, bow: 0.16 * e }, e, inside, 0);
    blade(K.list[0], -e || -1, inside);
    fill([at(h, p.a, -4 * z, -4 * z), at(h, p.a, -4 * z, 4 * z), c(-1, 9), c(6, 4), c(7, -4), c(0, -9)], inside ? part(VOID, true) : p.over || !hull ? F || part(VOID) : part(VOID));
    for (const i of p.shut > 0.5 ? [1, 3, 2] : [3, 1, 2]) blade(K.list[i], e || 1, inside);
    return { p, el, tip: point(K.list[2]) };
  }

  /* ── the cut ──────────────────────────────────────────────────────
     A key with `cut` leaves its whole swing in the air: a solid crescent, bone
     on the leading side, void in it, torn violet behind. Two frames of that,
     then slivers. An open hand leaves four thin ones, a sword one big one. */
  const LIFE = 0.2;
  function cuts(keys: Key[], t: number, s: P, o: Draw) {
    for (let i = 1; i < keys.length; i++) {
      const K = keys[i], age = t - K.at; if (!K.cut || age <= 0 || age > LIFE + K.dur) continue;
      const from = play(keys.slice(0, i), K.at, s);
      slash(from, { ...K.p, pin: undefined }, !!o.hull && from.hid > 0.5, s, EASE[K.ease](clamp(age / K.dur)), clamp((age - K.dur * 0.6) / LIFE), o.u, K.cut, i);
    }
  }
  function slash(a: Pose, b: Pose, cut: boolean, s: P, head: number, old: number, u: number, big: number, seed: number) {
    const N = 26, tail = mix(0, 0.72, old), sword = Math.max(a.shut, b.shut) > 0.5, tips: P[][] = [], roots: P[][] = [];
    if (head - tail < 0.05) return;
    for (let i = 0; i <= N; i++) { const q = knives(between(a, b, mix(tail, head, i / N), s), u, 0, 0).list; q.forEach((f, n) => { if (sword ? n === 2 : n || big > 1) { (tips[n] = tips[n] || []).push(point(f)); (roots[n] = roots[n] || []).push(f.root); } }); }
    tips.forEach((T, n) => {
      const R = roots[n], deep = (sword ? 0.74 : 0.34) * big * (1 - old * 0.5), band = (lo: number, hi: number, m: number, tear: number) => {
        const out: P[] = [], inn: P[] = [];
        for (let i = 0; i <= N; i++) { const k = i / N, w = Math.pow(k, 0.75) * deep * (1 - 0.25 * k * k), r = tear && i % 2 ? 1 + tear * rnd(seed + i + n * 9) : 1, side = T[i]; out.push([mix(side[0], R[i][0], w * lo), mix(side[1], R[i][1], w * lo)]); inn.unshift([mix(side[0], R[i][0], w * hi * r), mix(side[1], R[i][1], w * hi * r)]); }
        fill(out.concat(inn), part(m, cut, true));
      };
      let bits = 0, vio = 0;
      if (old < 0.3) { band(0, 1.1, DUSK, 0.55); band(0, 0.8, DEEP, 0.4); band(0, 0.56, VOID, 0); band(0, old < 0.12 ? 0.34 : 0.16, BONE, 0); }
      else if (old < 0.62) { band(0, 0.7, DUSK, 0.9); band(0, 0.4, DEEP, 0.8); band(0, 0.12, BONE, 0); }
      for (let i = 2; i < N - 1; i += 3) if (old > 0.25 && rnd(seed + i * 3 + n) > old * 0.7) {          /* slivers of it, still going round */
        const d = rnd(i + seed) * 0.5 * deep, j = Math.min(N, i + 3 + Math.floor(rnd(i) * 3)), q = (x: number, k: number): P => [mix(T[x][0], R[x][0], d * k), mix(T[x][1], R[x][1], d * k)];
        fill(limb([[...q(i, 1), 0.3], [...q(Math.floor((i + j) / 2), 1.05), (2.6 - old * 2.2) * u], [...q(j, 1), 0.3]]), i % 2 ? bits || (bits = part(BONE, cut, true)) : vio || (vio = part(VIO, cut, true)));
      }
    });
  }

  /* steel on steel: four long needles and four short ones, white, then violet, then gone */
  function spark(g: any, x: number, y: number, age: number, u: number, big: number) {
    if (age < 0 || age > 0.17) return;
    begin(g); const k = age / 0.17, lit = age < 0.07, n = part(lit ? BONE : VIO);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.35, l = (i % 2 ? 26 : 64) * big * u * (0.55 + 0.6 * k) * (i % 4 ? 0.8 : 1), i0 = l * k * 0.75; fill(limb([[...at([x, y], a, i0), lit ? 3.2 * u : 1], [...at([x, y], a, mix(i0, l, 0.3)), (lit ? 2.6 : 1.3) * u], [...at([x, y], a, l), 0.3]]), n); line(at([x, y], a, mix(i0, l, 0.6)), at([x, y], a, l), n); }
    flush(g, INKS.real, 1);
  }

  /* ── where things are ─────────────────────────────────────────────
     A stage: c the cube's middle and half its width (canvas px), on(x, y, z) a
     point of the cube, hull its outline, wound the corner it has to keep a sword out of. Poses are written for the right arm
     in half widths of the cube, x outward; the left one is the mirror image. */
  interface Stage { g: any; c: P; half: number; u: number; t: number; calm: boolean; hull: P[]; wound?: P; on: (x: number, y: number, z: number) => P }
  const BASE = { el: -1, e: 1, shut: 0, fan: 1, hook: 0.15, thumb: 1, z: 1.2, hid: 0, over: 0, long: 1, out: 1 };
  /* roof: the highest a hand may stand, in rows, so that its blades stay on the screen */
  const posed = (S: Stage, side: number) => (x: number, y: number, a: number, o: any = {}): Pose => ({ ...BASE, ...o, x: S.c[0] + side * x * S.half, y: Math.max(S.c[1] + y * S.half, (o.roof || 0) * S.u), a: side > 0 ? a : PI - a, el: side * (o.el ?? -1), e: side * (o.e ?? 1) });
  const INSIDE = { shut: 1, hid: 1, z: 0.8, out: 0.25 };
  const shoulder = (S: Stage, side: number): P => S.on(side * 0.96, -0.04, 0.1);
  function outline(on: Stage['on']): P[] {
    const q: P[] = [], c = 0.555, r = 0.52, D = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.707, 0.707, 0], [0.707, 0, 0.707], [0, 0.707, 0.707], [0.924, 0.383, 0], [0.383, 0.924, 0], [0.577, 0.577, 0.577]];
    for (let m = 0; m < 8; m++) { const s = [m & 1 ? 1 : -1, m & 2 ? 1 : -1, m & 4 ? 1 : -1]; for (const d of D) q.push(on(s[0] * (c + d[0] * r), s[1] * (c + d[1] * r), s[2] * (c + d[2] * r))); }
    q.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (l: P[]) => { const h: P[] = []; for (const p of l) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    return half(q).concat(half(q.reverse()));
  }

  /* what each arm did last, so that a move that is cut short goes on from there: the pose it had when the move (tag) began, kept relative to the cube */
  interface Mem { tag: string; seen: number; t0: number; p: Pose | null; start: Pose | null }
  const mem: { [side: string]: Mem } = {};
  function begun(S: Stage, side: number, tag: string, t: number, rest: Pose): Pose {
    let m = mem[side]; if (!m || S.t - m.seen > 0.25 || S.t < m.seen) m = mem[side] = { tag: '', p: null, seen: S.t, t0: t, start: null };
    if (m.tag !== tag) { m.tag = tag; m.t0 = t; m.start = m.p; }
    return m.start ? { ...m.start, x: m.start.x + S.c[0], y: m.start.y + S.c[1], a: near(m.start.a, rest.a) } : rest;
  }
  const since = (side: number, t: number) => t - mem[side].t0;
  /* an arm nobody asked for in this frame goes home by itself. call it last */
  function rest(S: Stage) {
    open(S);
    for (const side of [-1, 1]) {
      const m = mem[side]; if (!m || m.seen === S.t || !m.p && m.tag !== 'rest') continue;
      const q = posed(S, side), from = begun(S, side, 'rest', S.t, q(0.05, 0, 0)); if (!m.start || since(side, S.t) > 0.3) { m.p = null; m.tag = ''; continue; }
      put(S, side, [key(-99, 0, 'lin', { ...from }), key(0, 0.12, 'ease', q(1.3, -0.3, -0.6, { shut: 0.9 })), key(0.12, 0.13, 'in', q(0.05, 0, 0, INSIDE))], since(side, S.t));
    }
    close(S);
  }
  const open = (S: Stage) => { begin(S.g); behind(S.hull); }, close = (S: Stage, moat = 2) => flush(S.g, INKS.real, Math.max(1, Math.round(S.u)), Math.round(moat * S.u));
  function put(S: Stage, side: number, keys: Key[], t: number) {
    const q = S.calm ? keys.map((k) => ({ ...k, dur: Math.max(k.dur, 0.14), ease: 'ease' as Ease, cut: 0 })) : keys;
    const { p } = arm(shoulder(S, side), q, t, { u: S.u, t: S.t, side, hull: true, calm: S.calm });
    const m = mem[side]; m.seen = S.t; m.p = p.hid > 0.5 ? null : { ...p, pin: undefined, x: p.x - S.c[0], y: p.y - S.c[1] };
  }

  /* ── the duel: five ways to send a sword back ─────────────────────
     t: seconds from the blow (before it: the sword is still coming), lead: how
     long it is in the air, let: when the sword is let go of again. */
  function parry(S: Stage, kind: string, t: number, lead: number, go: number, tag: string) {
    const R = posed(S, 1), Lf = posed(S, -1), IN = (q: typeof R) => q(0.05, 0, 0, INSIDE), t0 = -lead;
    const start = (side: number, q: typeof R) => key(-99, 0, 'lin', begun(S, side, tag, t, IN(q)));
    const w = S.wound || [S.c[0] + 0.75 * S.half, S.c[1] + 0.72 * S.half], aim = (p: Pose): Pose => ({ ...p, a: near(Math.atan2(w[1] - p.y, w[0] - p.x), p.a) });
    const SW = { shut: 1, fan: 0.4 }, UNDER = { ...SW, long: 1.8 }, home = (q: typeof R, a: number) => [key(a, 0.2, 'ease', q(1.32, -0.34, -0.9, { shut: 0.8, el: -1, z: 0.9 })), key(a + 0.2, 0.14, 'in', IN(q))];
    open(S);
    if (kind === 'cube-spin') whirl(S, t, lead, tag);
    else if (kind === 'right-swat') put(S, 1, [start(1, R),                 /* THE CHOP: a sword held over its head, and the whole right side is a crescent */
      key(t0 + 0.01, 0.07, 'snap', R(1.3, -0.3, -0.7, SW)), key(t0 + 0.1, 0.12, 'ease', R(1.66, -0.42, -1.75, { ...SW, el: 1, roof: 116 })), key(-0.12, 0.09, 'ease', R(1.6, -0.5, -2.05, { ...SW, el: 1, roof: 108 })),
      key(-0.035, 0.05, 'snap', aim(R(1.5, 0.02, 2.2, SW)), 1), key(go - 0.05, 0.05, 'ease', aim(R(1.44, -0.06, 2.3, SW))), key(go, 0.05, 'snap', R(1.66, 0.52, 0.3, SW), 1),
      key(go + 0.2, 0.13, 'over', R(1.68, 0.42, 0.06, { fan: 1.25, hook: 0.1 })), ...home(R, go + 0.55)], t);
    else if (kind === 'left-swat') put(S, -1, [start(-1, Lf),          /* THE REAP: drawn back low and far out, then a scythe under the cube and up into the corner */
      key(t0 + 0.01, 0.07, 'snap', Lf(1.4, -0.1, -0.2, SW)), key(t0 + 0.1, 0.12, 'ease', Lf(1.56, 0.12, 0.3, SW)), key(-0.12, 0.09, 'ease', Lf(1.64, 0.0, 0.05, SW)),
      key(-0.035, 0.055, 'snap', aim(Lf(0.14, 1.16, 3.62, UNDER)), 1), key(go - 0.05, 0.05, 'ease', aim(Lf(0.26, 1.18, 3.5, UNDER))), key(go, 0.05, 'snap', Lf(-0.1, 1.12, 4.25, UNDER), 1),
      key(go + 0.2, 0.13, 'over', Lf(0.04, 1.16, 4.0, { fan: 1.2, hook: 0.1, long: 1.8 })), key(go + 0.48, 0.16, 'ease', Lf(1.35, 0.55, 1.0, { shut: 0.8 })), key(go + 0.64, 0.14, 'in', IN(Lf))], t);
    else if (kind === 'double-shove') for (const q of [R, Lf]) {       /* THE SHEARS: both claws up like a threat, then crossed on the sword and thrown open */
      const r = q === R, OPEN = { fan: 1.3, hook: 0.25, roof: 84 };
      put(S, r ? 1 : -1, [start(r ? 1 : -1, q), key(t0 + 0.01, 0.07, 'snap', q(1.35, -0.1, -0.5, SW)), key(t0 + 0.09, 0.14, 'over', q(1.55, -0.62, -1.15, OPEN)), key(-0.1, 0.07, 'ease', q(1.62, -0.72, -0.95, { fan: 1.45, hook: -0.1, roof: 80 })),
        key(-0.035, 0.055, 'snap', aim(r ? q(1.42, 0.02, 2.05, SW) : q(0.14, 1.18, 3.55, UNDER)), 1), key(go - 0.05, 0.05, 'ease', aim(r ? q(1.36, 0.0, 2.2, SW) : q(0.2, 1.2, 3.66, UNDER))),
        key(go, 0.05, 'snap', r ? q(1.72, 0.1, 0.35, { fan: 1.45, hook: -0.15 }) : q(0.34, 1.22, 3.1, { fan: 1.4, hook: -0.15, long: 1.8 }), 1.3), key(go + 0.12, 0.2, 'over', r ? q(1.66, 0.06, 0.2, { fan: 1.3, hook: 0.1 }) : q(0.4, 1.2, 3.0, { fan: 1.2, hook: 0.1, long: 1.8 })),
        ...(r ? home(q, go + 0.55) : [key(go + 0.5, 0.18, 'ease', q(1.35, 0.55, 1.0, { shut: 0.8 })), key(go + 0.66, 0.14, 'in', IN(q))])], t);
    } else {                                                           /* THE CATCH: an open trap, shut on it, a look at what it has, and a flick of the wrist */
      const sq = t > 0 && t < go && !S.calm ? Math.sin(t * 60) * 1.6 * S.u : 0, grab = (x: number, y: number, o: any): Pose => { const p = aim({ ...R(0, 0, 2.4, { thumb: 1.25, z: 1.3, e: -1, ...o }), x: w[0] + x * S.u + sq, y: w[1] + y * S.u - sq }); p.a += 0.5; return p; };
      put(S, 1, [start(1, R), key(t0 + 0.01, 0.07, 'snap', R(1.35, -0.15, -0.3, SW)), key(t0 + 0.1, 0.14, 'over', R(1.66, 0.0, 2.5, { fan: 1.4, hook: -0.1, thumb: 1.2, e: -1 })), key(-0.1, 0.07, 'ease', R(1.74, -0.04, 2.55, { fan: 1.55, hook: -0.25, thumb: 1.2, e: -1 })),
        key(-0.03, 0.05, 'snap', grab(58, -40, { fan: 0.75, hook: 0.9 })), key(go - 0.1, 0.07, 'ease', grab(62, -58, { fan: 0.6, hook: 1.05 })),
        key(go, 0.05, 'snap', R(1.72, 0.36, 0.35, { fan: 1.5, hook: -0.25, thumb: 1.1 }), 1.3), key(go + 0.14, 0.2, 'over', R(1.66, 0.3, 0.1, { fan: 1.1, hook: 0.3 })), ...home(R, go + 0.46)], t);
    }
    close(S);
  }
  /* an arm and the track of its sword on a ring round the cube. ring(r, d): the place r half widths out, d radians behind it, and how near it is */
  function spin(S: Stage, ring: (r: number, d: number) => P, r: number, len: number, front: boolean, hull: boolean, p0: any) {
    const b = ring(1, 0), mine = (p: P) => (p[2] > -0.05) === front, cut = hull && !front;
    if (len > 0.1) for (const [lo, hi, m] of [[1.45, 2.56, DUSK], [1.75, 2.5, DEEP], [2.06, 2.44, VOID], [2.3, 2.44, BONE]] as [number, number, number][]) {
      let A: P[] = [], B: P[] = []; const end = () => { if (A.length > 1) fill(A.concat(B), part(m, cut)); A = []; B = []; };
      for (let i = 0; i <= 30; i++) { const k = i / 30, p = ring(hi, len * (1 - k)); if (front ? p[2] < -0.14 : p[2] > 0.05) { end(); continue; } A.push(p); B.unshift(ring(mix(hi, lo, Math.pow(k, 0.7)) * (m > 3 && i % 2 ? 0.96 - 0.12 * rnd(i + Math.floor(S.t * 30)) : 1), len * (1 - k))); }
      end();
    }
    if (!mine(b)) return null;
    const h = ring(r, 0), tip = ring(r + 0.75, 0), s = ring(0.84, 0), right = h[0] > S.c[0];
    const p: Pose = { ...BASE, ...p0, x: h[0], y: h[1], a: Math.atan2(tip[1] - h[1], tip[0] - h[0]), el: right ? -0.5 : 0.5, e: right ? 1 : -1, z: p0.z * clamp(Math.hypot(tip[0] - h[0], tip[1] - h[1]) / (0.72 * S.half), 0.4, 1), hid: cut ? 1 : 0 };
    return arm(s, [key(-99, 0, 'lin', p)], 0, { u: S.u, t: S.t, side: right ? 1 : -1, hull: hull && !(front && Math.abs(b[0] - S.c[0]) < 0.8 * S.half), calm: S.calm, still: true, bare: front && len > 0.1 && Math.abs(b[0] - S.c[0]) < 0.9 * S.half });
  }
  /* THE WHIRL: two swords straight out of its sides, once and a half round it. The far one passes behind the glass. */
  function whirl(S: Stage, t: number, lead: number, tag: string) {
    const k = clamp((t + 0.1) / 0.5), turn = k <= 0 ? -0.5 * EASE.ease(clamp((t + lead - 0.08) / 0.22)) : mix(-0.5, (S.calm ? 0 : 3) * PI, EASE.snap(k)), out = EASE.snap(clamp((t + lead) / 0.1)) * (1 - EASE.in(clamp((t - 0.72) / 0.28))), open = EASE.over(clamp((t - 0.5) / 0.14));
    for (const side of [1, -1]) mem[side] = { tag, start: null, t0: t, seen: S.t, p: null };
    if (out > 0.02) for (const front of [false, true]) for (const side of [1, -1]) {
      const b = turn + side * PI / 2, ring = (r: number, d: number): P => [S.c[0] + Math.sin(b - d) * r * S.half, S.c[1] + (0.1 + Math.cos(b - d) * r * 0.24) * S.half, Math.cos(b - d)];
      spin(S, ring, mix(0.5, 1.62, out), k > 0 && k < 1 && !S.calm ? 2.3 * Math.sin(k * PI) + 0.15 : 0, front, true, { shut: 1 - open, fan: 1.3 * open, hook: 0.1, z: 1.2 * mix(0.7, 1, out), out });
    }
  }

  /* ── and two ways to use them ─────────────────────────────────────
     st: wind, strike, stuck, back; t its clock in seconds, span how long the wind-up is, lock when it stops following. to: where it lands */
  function claw(S: Stage, side: number, st: string, t: number, span: number, lock: number, blow: number, to: P, tag: string, again: boolean) {
    const q = posed(S, side), u = S.u, s = shoulder(S, side), IN = q(0.05, 0, 0, INSIDE), low = to[1] < S.c[1] - S.half * 0.5, start = key(-99, 0, 'lin', begun(S, side, tag + st, t, IN));
    /* it rears up and back, a paw as big as it gets, and is still */
    const hang = (x: number, y: number, a: number, o: any): Pose => { const p = q(x, low ? 0.1 - y * 0.8 : y, low ? -a : a, o); if (low) { p.el = -p.el; p.e = -p.e; } return p; };
    /* on the cube's own face it reaches in from beside the cube, so that the elbow and the rag stay in the open */
    const face = Math.max(Math.abs(to[0] - S.c[0]), Math.abs(to[1] - S.c[1])) < S.half * 1.05, from: P = [s[0] + (face ? side * 62 * u : 0), s[1] - (low ? -50 : 60) * u];
    const d = Math.atan2(to[1] - from[1], to[0] - from[0]), e = side * (low ? -1 : 1), pin = [[-6, 38], [31, 27], [43, -2], [29, -31]].map(([x, y]) => at(to, d, x * u, y * u * e)), land: Pose = { ...BASE, ...q(0, 0, 0, { fan: 1.2, hook: 0.5, z: 1.4 }), ...{ x: at(to, d, -40 * u)[0], y: at(to, d, -40 * u)[1] }, a: near(d, side > 0 ? 0.4 : PI - 0.4), e, el: low ? side : -side, pin, over: face ? 1 : 0, long: face ? Math.max(1, Math.hypot(to[0] - from[0], to[1] - from[1]) / u / 100 - 0.4) : 1 };
    const late = since(side, t) < t - 0.05 ? mem[side].t0 : 0, up = hang(1.66, -0.5, -1.15, { fan: 1.3, hook: 0.2, z: 1.3, el: 1, roof: 104 }), cocked = hang(1.5, -0.62, -1.75, { fan: 1.25, hook: 0.7, z: 1.45, el: 1, roof: 108 });
    open(S);
    if (st === 'wind') put(S, side, [start].concat(again ? [key(0, 0.06, 'snap', hang(1.7, -0.2, -0.5, { fan: 1.5, hook: -0.3, z: 1.3 }))] : [key(late + 0.01, 0.07, 'snap', q(1.42, -0.16, -0.25, { shut: 1 })), key(late + 0.1, 0.1, 'ease', q(1.5, -0.6, -1.1, { shut: 1 }))]).concat([key(Math.max(span * 0.28, late + 0.16), 0.14, 'over', up), key(Math.max(span * lock, late + 0.2), 0.09, 'snap', cocked)]), t);
    else if (st === 'strike') put(S, side, [start, key(blow * 0.25, blow * 0.55, 'snap', land, 1.3)], t);
    else if (st === 'stuck') {                                         /* the points stay in the glass; everything behind them hauls */
      const pull = S.calm ? 0 : Math.pow(Math.abs(Math.sin(t * 9)), 3) * 13 * u, settle = 5 * u * Math.exp(-t * 14), b = at([land.x, land.y], d, -pull + settle);
      put(S, side, [start, key(0, 0.02, 'snap', { ...land, x: b[0], y: b[1], a: land.a + (S.calm ? 0 : Math.sin(t * 18) * 0.07) })], t);
    } else { const b = at([land.x, land.y], d, -46 * u); put(S, side, [start, key(0, 0.06, 'snap', { ...land, pin: undefined, x: b[0], y: b[1] - 10 * u, a: land.a - side * 0.5, fan: 1.5, hook: -0.3 }), key(0.09, 0.09, 'ease', q(1.3, -0.3, -0.6, { shut: 0.9, z: 0.9 })), key(0.18, 0.11, 'in', IN)], t); }
    close(S);
  }
  function clap(S: Stage, st: string, t: number, span: number, lock: number, blow: number, to: P, tag: string) {
    open(S);
    for (const side of [-1, 1]) {
      const q = posed(S, side), IN = q(0.05, 0, 0, INSIDE), start = key(-99, 0, 'lin', begun(S, side, tag + st, t, IN)), dy = (to[1] - S.c[1]) / S.half, dx = side * (to[0] - S.c[0]) / S.half;
      const wide = (x: number) => Math.min(x, ((side > 0 ? S.g.canvas.width - to[0] : to[0]) - 74 * S.u) / S.half);      /* no further out than the screen */
      const jaw = (x: number, y: number, a: number, o: any) => q(dx + x, dy + y, a, { e: -1, el: 1, ...o });
      /* a trap: two rows of knives that shut through each other, flat, on the thing between them */
      const shutAt = (gap: number, a: number): Pose => jaw(gap, side * 0.05, -PI - a * side, { fan: 0.46, hook: 0.02, z: 1.3, over: 1 });
      if (st === 'wind') put(S, side, [start, key(0.01, 0.07, 'snap', q(1.42, 0.06, 0, { shut: 1 })), key(span * 0.24, 0.16, 'over', jaw(wide(1.5), 0.1, -1.1, { fan: 1.3, hook: 0.1 })), key(span * lock, 0.1, 'snap', jaw(wide(1.75), -0.02, wide(1.75) < 1.3 ? -1.1 : -0.6, { fan: 1.5, hook: -0.2, z: 1.3 }))], t);
      else if (st === 'strike') put(S, side, [start, key(blow * 0.25, blow * 0.55, 'snap', shutAt(0.8, 0), 1.4)], t);
      else if (st === 'stuck') { const w = S.calm ? 0 : Math.pow(Math.abs(Math.sin(t * 9)), 2); put(S, side, [start, key(0, 0.02, 'snap', shutAt(0.8 + w * 0.1, w * 0.1))], t); }
      else put(S, side, [start, key(0, 0.07, 'snap', q(1.5, 0.1, -1.0, { fan: 1.5, hook: -0.3, e: -1, el: 1 })), key(0.1, 0.08, 'ease', q(1.3, 0.1, 0.1, { shut: 0.9 })), key(0.18, 0.11, 'in', IN)], t);
    }
    close(S, 6);
  }

  /* ── the show ─────────────────────────────────────────────────────
     What the two hands act while the cube loses its mind (crack-cine.ts has the
     clock B, the eyes and the glass). Half widths are 100 canvas rows here, and
     anything on the glass itself is given from the middle of the screen (scr).
     far: behind the cube, near: in front of it, over: in front of the broken glass. */
  interface Blow { t: number; side: number; x: number; y: number; rake: boolean }
  interface Show { B: { [beat: string]: number }; blows: Blow[]; scr: (x: number, y: number) => P; cut: (b: Blow, i: number, k: number) => P; lip: (side: number, y: number) => P; spin: (side: number, r: number, d: number) => P; gape: number }
  function acting(S: Stage, A: Show, side: number, t: number): Key[] {
    const B = A.B, q = posed(S, side), first = side < 0, L: Key[] = [key(-99, 0, 'lin', q(0.05, 0, 0, INSIDE))], on = (at0: number, dur: number, ease: Ease, p: Pose, cut = 0) => L.push(key(at0, dur, ease, p, cut)), Z = 1.35;
    /* two swords out of its sides, and then they come apart: it did not know they could do that */
    on(B.ARMS, 0.05, 'snap', q(1.9, -0.05, 0, { shut: 1, z: Z }), 1); on(B.ARMS + 0.1, 0.08, 'over', q(1.62, -0.14, -0.1, { shut: 1, z: Z }));
    on(B.ARMS + 0.18, 0.05, 'snap', q(1.6, -0.12, -0.12, { shut: 0.3, fan: 0.5, z: Z })); on(B.ARMS + 0.26, 0.07, 'over', q(1.62, -0.1, -0.05, { fan: 1.3, z: Z }));
    /* its own hands! as far away from it as they go */
    on(B.EYES + 0.12, 0.05, 'snap', q(1.52, -0.6, -1.0, { fan: 1.6, hook: -0.4, z: Z, el: 1 })); on(B.EYES + 0.2, 0.2, 'ease', q(1.78, -0.52, -0.7, { fan: 1.7, hook: -0.45, z: Z, el: 1 }));
    /* one is held up and turned over, palm and back, while the other hangs; then the other */
    const held = (e: number, a: number) => q(1.62, -0.22, a, { fan: 0.95, hook: 0.2, e, z: 1.5, el: 1 }), hangs = q(1.42, 0.72, 1.2, { fan: 0.5, hook: 0.45, z: 1.25 }), look = B.LOOK + (first ? 0 : 0.42);
    if (!first) on(B.LOOK, 0.16, 'ease', hangs);
    on(look, 0.12, 'over', held(1, -1.45)); on(look + 0.17, 0.16, 'ease', held(-1, -1.75));
    if (first) on(B.LOOK + 0.42, 0.16, 'ease', hangs);
    /* oh, it loves them. waving, then both pressed to its cheeks */
    const wave = Math.sin(t * 27 + side * 0.8);
    on(B.LOVE, 0.07, 'snap', q(1.5, -0.42, -1.3 + 0.3 * wave, { fan: 1.15 + 0.15 * wave, hook: 0.05, z: Z, el: 1 }));
    on(B.LOVE + 0.36, 0.08, 'over', q(1.16, 0.42, -1.95 + 0.06 * wave, { fan: 0.7, hook: 0.55, e: -1, z: 1.25, el: -1 }));
    /* it has seen you. the hands come off its face, slowly, and close */
    on(B.YOU + 0.04, 0.26, 'ease', q(1.5, 0.74, 1.1, { fan: 0.45, hook: 0.2, z: Z })); on(B.RAGE - 0.14, 0.07, 'snap', q(1.3, 0.6, 1.9, { fan: 0.4, hook: 1.25, z: 1.3 }));
    on(B.RAGE, 0.05, 'snap', q(1.78, -0.6, -0.8, { fan: 1.6, hook: 0.45, z: 1.55, el: 1 }), 1); on(B.RAGE + 0.33, 0.05, 'snap', q(1.9, -0.3, -0.3, { fan: 1.5, hook: 0.7, z: 1.6 }), 1);
    /* dizzy: wet string */
    const reel = Math.sin((t - B.DIZZY) * 15 + side);
    on(B.DIZZY, 0.1, 'ease', q(1.45 + 0.1 * reel, 0.82, 1.5 + 0.5 * reel, { fan: 0.35, hook: 0.1 - 0.3 * reel, z: 1.3, long: 1.05 }));
    /* then it hits the glass from the inside */
    const rear = { fan: 1.4, hook: 0.35, z: 1.6, el: 1 };
    let free = B.SLAM - 0.3;
    for (const b of A.blows) if (b.side === side) {
      on(Math.max(free, b.t - 0.28), 0.13, 'over', q(1.8, -0.62, -0.9, b.rake ? { ...rear, hook: 0.9, fan: 1 } : rear));
      if (b.rake) {                                        /* the points run in the cuts they make */
        const k = clamp((t - b.t) / 0.13), pin = [0, 1, 2, 3].map((i) => A.cut(b, side > 0 ? i : 3 - i, k)), m = A.cut(b, 1, k), a = Math.atan2(pin[2][1] - A.cut(b, 1, 0)[1], pin[2][0] - A.cut(b, 1, 0)[0]), d = k > 0.1 ? a : side > 0 ? 2.5 : PI - 2.5, h = at(m, d + PI, 96 * S.u);
        on(b.t - 0.04, 0.04, 'snap', { ...q(0, 0, 0, { fan: 1.2, hook: 0.6, z: 1.7 }), x: h[0], y: h[1], a: near(d, side > 0 ? 2.5 : PI - 2.5), pin }, 1);
        free = b.t + 0.2;
      } else { const c = A.scr(b.x + side * 10, b.y - 46 + 56); on(b.t - 0.045, 0.045, 'snap', { ...q(0, 0, -PI / 2 - 0.1, { fan: 1.5, hook: -0.1, z: 2.25, thumb: 1.2, el: 1 }), x: c[0], y: c[1] }, 1); free = b.t + 0.16; }
    }
    /* and it takes hold of the crack. the points stay in the lip; the arms haul */
    on(B.GRIP - 0.34, 0.14, 'over', q(1.7, -0.72, -1.0, { ...rear, fan: 1.5 }));
    const dy = 72 - side * 30, pull = A.gape + (t > B.STRAIN ? 4 + 3 * Math.sin(t * 61 + side) : 0), w = A.scr(side * (118 + pull), dy - side * 26), pin = [-62, -30, 6, 40].map((y) => A.lip(side, dy + y));
    on(B.GRIP - 0.05, 0.05, 'snap', { ...q(0, 0, PI - side * 0.25, { fan: 1.1, hook: 0.5, z: 1.75 }), x: w[0], y: w[1], pin }, 1);
    return L.sort((a, b) => a.at - b.at);
  }
  function show(S: Stage, A: Show, t: number, pass: 'far' | 'near' | 'over') {
    const B = A.B, o: { [side: string]: Drawn } = {}; open(S);
    for (const side of [-1, 1]) {
      if (t >= B.WHIRL && t < B.DIZZY) {
        if (pass === 'over') continue;
        const k = clamp((t - B.WHIRL) / (B.DIZZY - B.WHIRL)), d = spin(S, (r, b) => A.spin(side, r, b), 1.75, Math.min(2.4, (t - B.WHIRL) * 22) * clamp((1 - k) * 5), pass === 'near', pass === 'near', { shut: 1, z: 1.35 });
        if (d) o[side] = d; continue;
      }
      if ((t >= B.SLAM - 0.05 ? 'over' : 'near') !== pass) continue;
      const wild = t > B.RAGE && t < B.WHIRL ? 4 : t > B.STRAIN ? 3 : t > B.EYES + 0.12 && t < B.LOOK ? 2.5 : 1;
      o[side] = arm(shoulder(S, side), acting(S, A, side, t), t, { u: S.u, t, side, hull: !A.blows.some((b) => b.rake && b.side === side && t > b.t - 0.05 && t < b.t + 0.2), size: 1.14, shake: wild });
    }
    flush(S.g, INKS[pass === 'far' ? 'far' : 'key'], Math.max(1, Math.round(S.u * 1.6)), pass === 'over' ? Math.round((t > B.GRIP - 0.06 ? 9 : 3) * S.u) : 0);
    return o;
  }

  const SIDES: { [kind: string]: number[] } = { 'right-swat': [1], 'claw-flick': [1], 'left-swat': [-1], 'double-shove': [-1, 1], 'cube-spin': [-1, 1] };
  NEU.voidArms = { parry, claw, clap, rest, spark, show, outline, arm: (g: any, s: P, p: any, o: Draw) => { begin(g); arm(s, [key(-99, 0, 'lin', { ...BASE, ...p })], 0, o); flush(g, INKS.real, 1); }, sides: (kind: string) => SIDES[kind] || [] };
})();
