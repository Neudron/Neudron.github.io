/* The church's sound. Synthesis only: each sound is recorded into a short op list, rendered to samples off the
   main thread (Blob Worker, with a <=1.5 ms/frame sliced fallback), levelled against its music, and cached as an
   AudioBuffer so playback never hitches. js/mage/audio.ts shares the same player.
   All sounds: scripts/dungeon/sounds.html. */

type Wave = 'sin' | 'tri' | 'saw' | 'sq';
/** seconds and Hz; `to` sweeps the pitch or the filter, `a` is the attack, `tau` the decay (none: held) */
interface Env { at?: number; dur: number; a?: number; tau?: number; gain?: number; to?: number }
export interface Synth {
  rnd(): number;
  tone(f: number, e: Env & { wave?: Wave }): void;
  /** filtered noise */
  hiss(kind: 'lp' | 'hp' | 'bp', f: number, e: Env & { q?: number }): void;
}
/** `db` is over (or under) the music it plays against; a bed loops */
export interface Def { len: number; db: number; bed?: boolean; tell?: boolean; duck?: [depth: number, secs: number]; make(s: Synth): void }
export interface Table<K extends string = string> { music: number; defs: Record<K, Def> }
export interface PlayOpts { gain?: number; pan?: number; semi?: number; at?: number }

type Op =
  | { op: 'tone'; wave: Wave; f: number; at: number; dur: number; a: number; tau: number; gain: number; to: number }
  | { op: 'hiss'; kind: 'lp' | 'hp' | 'bp'; f: number; q: number; seed: number; at: number; dur: number; a: number; tau: number; gain: number; to: number };
interface OpState { amp: number; hz: number; p: number; seed: number; x1: number; x2: number; y1: number; y2: number; b0: number; b1: number; b2: number; a1: number; a2: number }
interface Job { table: Table; name: string; def: Def; ops: Op[]; rate: number; prio: number }

/* K-weighted RMS of each track at 100%, through music.js's own bus and compressor (scripts/dungeon/loudness.mjs) */
const MUSIC_DUNGEON = -48.9;
const WARN = 3, BED = -14;
/** a lone sound never goes past this, so it and the music together stay under full scale */
export const PEAK = 0.5;
/** max main-thread slice budget (ms/frame) when the Blob Worker fallback runs */
const SLICE_MS = 1.5;

function makeState(o: Op): OpState {
  return { amp: o.gain, hz: o.f, p: 0, seed: o.op === 'hiss' ? o.seed : 0, x1: 0, x2: 0, y1: 0, y2: 0, b0: 0, b1: 0, b2: 0, a1: 0, a2: 0 };
}

function recordOps(d: Def, name: string): Op[] {
  let seed = 9; for (let i = 0; i < name.length; i++) seed = (Math.imul(seed, 31) + name.charCodeAt(i)) | 0;
  const ops: Op[] = [];
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  d.make({
    rnd,
    tone(f, e) {
      ops.push({ op: 'tone', wave: e.wave || 'sin', f, at: e.at || 0, dur: e.dur, a: e.a ?? 0.003, tau: e.tau || 0, gain: e.gain ?? 1, to: e.to || 0 });
    },
    hiss(kind, f, e) {
      seed = (seed + 0x6d2b79f5) | 0;
      ops.push({ op: 'hiss', kind, f, q: e.q ?? 0.707, seed, at: e.at || 0, dur: e.dur, a: e.a ?? 0.003, tau: e.tau || 0, gain: e.gain ?? 1, to: e.to || 0 });
    },
  });
  return ops;
}

function runOp(out: Float32Array, rate: number, o: Op, iStart: number, iEnd: number, st: OpState): number {
  const i0 = Math.round(o.at * rate), n = Math.round(o.dur * rate), limit = Math.min(n, out.length - i0);
  if (iStart >= limit) return limit;
  const end = Math.min(limit, iEnd);
  const a = Math.max(1, o.a * rate), rel = Math.min(n / 2, rate * 0.008);
  const fade = o.tau ? Math.exp(-1 / (o.tau * rate)) : 1, step = o.to ? Math.pow(o.to / o.f, 1 / n) : 1;
  let amp = st.amp, hz = st.hz;
  if (o.op === 'tone') {
    const w = o.wave; let p = st.p;
    for (let i = iStart; i < end; i++, hz *= step) {
      p = (p + hz / rate) % 1;
      const v = w === 'sin' ? Math.sin(p * 6.283185307) : w === 'saw' ? 2 * p - 1 : w === 'sq' ? (p < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(p - 0.5);
      out[i0 + i] += v * amp * Math.min(1, i / a, (n - i) / rel);
      if (i >= a) { amp *= fade; if (amp < 1e-4) { st.amp = amp; st.hz = hz; st.p = p; return limit; } }
    }
    st.amp = amp; st.hz = hz; st.p = p;
  } else {
    const q = o.q, kind = o.kind;
    let seed = st.seed, x1 = st.x1, x2 = st.x2, y1 = st.y1, y2 = st.y2;
    let b0 = st.b0, b1 = st.b1, b2 = st.b2, a1 = st.a1, a2 = st.a2;
    for (let i = iStart; i < end; i++, hz *= step) {
      if ((i & 63) === 0) {
        const w = 6.283185307 * Math.min(hz, rate * 0.45) / rate, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al;
        b0 = (kind === 'lp' ? (1 - c) / 2 : kind === 'hp' ? (1 + c) / 2 : al) / a0;
        b1 = (kind === 'lp' ? 1 - c : kind === 'hp' ? -(1 + c) : 0) / a0;
        b2 = kind === 'bp' ? -b0 : b0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
      }
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      const x = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      out[i0 + i] += y * amp * Math.min(1, i / a, (n - i) / rel);
      if (i >= a) {
        amp *= fade;
        if (amp < 1e-4) {
          st.amp = amp; st.hz = hz; st.seed = seed; st.x1 = x1; st.x2 = x2; st.y1 = y1; st.y2 = y2;
          st.b0 = b0; st.b1 = b1; st.b2 = b2; st.a1 = a1; st.a2 = a2;
          return limit;
        }
      }
    }
    st.amp = amp; st.hz = hz; st.seed = seed; st.x1 = x1; st.x2 = x2; st.y1 = y1; st.y2 = y2;
    st.b0 = b0; st.b1 = b1; st.b2 = b2; st.a1 = a1; st.a2 = a2;
  }
  return end;
}

/** K-weighted level in dB (BS.1770 filters): the whole run, or with `win` its loudest 100 ms */
export function loudness(x: ArrayLike<number>, rate: number, win: boolean): number {
  const sq = new Float64Array(x.length + 1);
  let u1 = 0, u2 = 0, v1 = 0, v2 = 0, w1 = 0, w2 = 0;
  for (let i = 0; i < x.length; i++) {
    const u = x[i], v = 1.53512485958697 * u - 2.69169618940638 * u1 + 1.19839281085285 * u2 + 1.69065929318241 * v1 - 0.73248077421585 * v2;
    const w = v - 2 * v1 + v2 + 1.99004745483398 * w1 - 0.99007225036621 * w2;
    u2 = u1; u1 = u; v2 = v1; v1 = v; w2 = w1; w1 = w;
    sq[i + 1] = sq[i] + w * w;
  }
  const n = win ? Math.round(rate * 0.1) : x.length;
  let best = 0;
  for (let i = n; i <= x.length; i += 480) best = Math.max(best, sq[i] - sq[i - n]);
  if (!win || x.length < n) best = sq[x.length];
  return 10 * Math.log10(best / n + 1e-20);
}

/** a sound's samples, scaled to music + db (synchronous; used by scripts/dungeon/loudness.mjs) */
export function render(table: Table, name: string, rate: number): Float32Array<ArrayBuffer> {
  const d = table.defs[name], n = Math.round(d.len * rate), lap = d.bed ? rate : 0, raw = new Float32Array(n + lap);
  const ops = recordOps(d, name);
  for (let k = 0; k < ops.length; k++) {
    const o = ops[k], st = makeState(o), lim = Math.min(Math.round(o.dur * rate), raw.length - Math.round(o.at * rate));
    if (lim > 0) runOp(raw, rate, o, 0, lim, st);
  }
  const out = raw.slice(0, n);
  for (let i = 0; i < lap; i++) out[i] = raw[i] * (i / lap) + raw[n + i] * (1 - i / lap);   /* the loop's seam */
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const g = Math.min(Math.pow(10, (table.music + d.db - loudness(out, rate, !d.bed)) / 20), PEAK / (peak || 1));
  for (let i = 0; i < n; i++) out[i] *= g;
  return out;
}

/* ── off-thread pre-builder (Blob Worker + <=1.5 ms sliced fallback) ─────────────────── */
/** chunk size for copyToChannel so even a 1.5 MB bed never blocks a frame */
const COPY_CHUNK = 32768;

const WORKER_SRC = `
function runOp(out, rate, o) {
  var i0 = Math.round(o.at * rate), n = Math.round(o.dur * rate), limit = Math.min(n, out.length - i0);
  if (limit <= 0) return;
  var a = Math.max(1, o.a * rate), rel = Math.min(n / 2, rate * 0.008);
  var fade = o.tau ? Math.exp(-1 / (o.tau * rate)) : 1, step = o.to ? Math.pow(o.to / o.f, 1 / n) : 1;
  var amp = o.gain, hz = o.f;
  if (o.op === 'tone') {
    var w = o.wave, p = 0;
    for (var i = 0; i < limit; i++, hz *= step) {
      p = (p + hz / rate) % 1;
      var v = w === 'sin' ? Math.sin(p * 6.283185307) : w === 'saw' ? 2 * p - 1 : w === 'sq' ? (p < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(p - 0.5);
      out[i0 + i] += v * amp * Math.min(1, i / a, (n - i) / rel);
      if (i >= a) { amp *= fade; if (amp < 1e-4) break; }
    }
  } else {
    var q = o.q, kind = o.kind, seed = o.seed;
    var x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    for (var i = 0; i < limit; i++, hz *= step) {
      if ((i & 63) === 0) {
        var ww = 6.283185307 * Math.min(hz, rate * 0.45) / rate, al = Math.sin(ww) / (2 * q), c = Math.cos(ww), a0 = 1 + al;
        b0 = (kind === 'lp' ? (1 - c) / 2 : kind === 'hp' ? (1 + c) / 2 : al) / a0;
        b1 = (kind === 'lp' ? 1 - c : kind === 'hp' ? -(1 + c) : 0) / a0;
        b2 = kind === 'bp' ? -b0 : b0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
      }
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      var x = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
      var y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      out[i0 + i] += y * amp * Math.min(1, i / a, (n - i) / rel);
      if (i >= a) { amp *= fade; if (amp < 1e-4) break; }
    }
  }
}
function loudness(x, rate, win) {
  var sq = new Float64Array(x.length + 1);
  var u1 = 0, u2 = 0, v1 = 0, v2 = 0, w1 = 0, w2 = 0;
  for (var i = 0; i < x.length; i++) {
    var u = x[i], v = 1.53512485958697 * u - 2.69169618940638 * u1 + 1.19839281085285 * u2 + 1.69065929318241 * v1 - 0.73248077421585 * v2;
    var w = v - 2 * v1 + v2 + 1.99004745483398 * w1 - 0.99007225036621 * w2;
    u2 = u1; u1 = u; v2 = v1; v1 = v; w2 = w1; w1 = w;
    sq[i + 1] = sq[i] + w * w;
  }
  var n = win ? Math.round(rate * 0.1) : x.length, best = 0;
  for (var i = n; i <= x.length; i += 480) { var d = sq[i] - sq[i - n]; if (d > best) best = d; }
  if (!win || x.length < n) best = sq[x.length];
  return 10 * Math.log10(best / n + 1e-20);
}
self.onmessage = function (e) {
  var m = e.data, n = Math.round(m.len * m.rate), lap = m.bed ? m.rate : 0, raw = new Float32Array(n + lap);
  for (var k = 0; k < m.ops.length; k++) runOp(raw, m.rate, m.ops[k]);
  var out = raw.slice(0, n);
  for (var i = 0; i < lap; i++) out[i] = raw[i] * (i / lap) + raw[n + i] * (1 - i / lap);
  var peak = 0; for (var i = 0; i < n; i++) { var a = Math.abs(out[i]); if (a > peak) peak = a; }
  var g = Math.min(Math.pow(10, (m.music + m.db - loudness(out, m.rate, !m.bed)) / 20), m.peak / (peak || 1));
  for (var i = 0; i < n; i++) out[i] *= g;
  self.postMessage({ id: m.id, buf: out.buffer }, [out.buffer]);
};`;

/* ── the player ─────────────────────────────────────────────────── */
let ctx: AudioContext | null = null, bus: AudioNode | null = null;
const bufs = new Map<Def, AudioBuffer>(), lastAt = new Map<Def, number>();
const voices = new Set<AudioBufferSourceNode>();
const queued = new Set<Def>();
const queue: Job[] = [];
const tables: { table: Table; first: string[] }[] = [];
const warmedTables = new Set<Table>();

let worker: Worker | null = null, workerFailed = false, workerUrl: string | null = null;
let inFlight: Job | null = null, inFlightId = 0, nextId = 1;
let pendingBed: { NEU: any; name: Bed } | null = null;

interface SliceState {
  job: Job; n: number; lap: number; raw: Float32Array<ArrayBuffer>; out: Float32Array<ArrayBuffer>;
  phase: 'ops' | 'seam' | 'peak' | 'kw' | 'win' | 'scale';
  opIdx: number; opPos: number; opSt: OpState | null;
  idx: number; peak: number; gain: number;
  sq: Float64Array; u1: number; u2: number; v1: number; v2: number; w1: number; w2: number;
}
let slice: SliceState | null = null, sliceTimer = 0;

/** the limiter for a pile of sounds; it adds make-up gain of its own, the trim takes it back */
export function limiter(c: BaseAudioContext): AudioNode {
  const lim = c.createDynamicsCompressor(), trim = c.createGain();
  lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15;
  trim.gain.value = Math.pow(10, -0.6 * 5.7 / 20);
  lim.connect(trim); trim.connect(c.destination);
  return lim;
}
function open(): AudioContext | null {
  if (!ctx) {
    if (typeof window === 'undefined' || !window.AudioContext) return null;
    ctx = new window.AudioContext(); bus = limiter(ctx);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
/** 0..1. A tell also follows the music slider when that is the louder one; with effects off it is left to its picture. */
export function volume(NEU: any, tell?: boolean): number {
  const st = NEU?.settings; if (!st?.gain) return st?.muted ? 0 : 1;
  const sfx = st.gain('sfx');
  return sfx > 0 && tell ? Math.max(sfx, st.gain('music')) : sfx;
}
function duck(NEU: any, depth: number, secs: number): void {
  const g = NEU?.music?._d?.()?.gain; if (!g) return;
  const now = NEU.music._d().context.currentTime, rest = NEU.music.ducked ? 0.34 : 1, low = Math.min(depth, rest);
  g.cancelScheduledValues(now); g.setValueAtTime(low, now); g.setValueAtTime(low, now + secs * 0.75); g.linearRampToValueAtTime(rest, now + secs);
}

/* ── background build queue ─────────────────────────────────────── */
function ensureWorker(): Worker | null {
  if (worker || workerFailed) return worker;
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    workerFailed = true; return null;
  }
  try {
    const blob = new Blob([WORKER_SRC], { type: 'text/javascript' });
    workerUrl = URL.createObjectURL(blob);
    worker = new Worker(workerUrl);
    worker.onmessage = (e: MessageEvent<{ id: number; buf: ArrayBuffer }>) => {
      if (!inFlight || e.data.id !== inFlightId) return;
      const job = inFlight; inFlight = null;
      finishJob(job, new Float32Array(e.data.buf));
      setTimeout(pump, 0);
    };
    worker.onerror = () => {
      workerFailed = true;
      if (worker) { try { worker.terminate(); } catch { /* ignore */ } worker = null; }
      if (workerUrl) { try { URL.revokeObjectURL(workerUrl); } catch { /* ignore */ } workerUrl = null; }
      if (inFlight) { queue.unshift(inFlight); inFlight = null; }
      pump();
    };
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

function storeBuffer(job: Job, b: AudioBuffer): void {
  queued.delete(job.def);
  if (!ctx || bufs.has(job.def)) return;
  bufs.set(job.def, b);
  if (pendingBed && job.table === DUNGEON && job.name === pendingBed.name) {
    const { NEU, name } = pendingBed;
    pendingBed = null;
    startBed(NEU, name, b);
  }
}

function finishJob(job: Job, samples: Float32Array<ArrayBuffer>): void {
  if (!ctx || bufs.has(job.def)) { queued.delete(job.def); return; }
  const b = ctx.createBuffer(1, samples.length, job.rate);
  if (samples.length <= COPY_CHUNK) {
    b.copyToChannel(samples, 0);
    storeBuffer(job, b);
    return;
  }
  let off = 0;
  const copy = () => {
    const end = Math.min(samples.length, off + COPY_CHUNK);
    b.copyToChannel(samples.subarray(off, end), 0, off);
    off = end;
    if (off < samples.length) {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(copy);
      else window.setTimeout(copy, 0);
    } else storeBuffer(job, b);
  };
  copy();
}

function scheduleSlice(): void {
  if (sliceTimer) return;
  const run = () => { sliceTimer = 0; stepSlice(); };
  if (typeof requestAnimationFrame === 'function') sliceTimer = requestAnimationFrame(run);
  else sliceTimer = window.setTimeout(run, 16);
}

function stepSlice(): void {
  if (!slice) {
    const next = queue.shift();
    if (!next) return;
    if (bufs.has(next.def)) { queued.delete(next.def); scheduleSlice(); return; }
    const n = Math.round(next.def.len * next.rate), lap = next.def.bed ? next.rate : 0;
    slice = {
      job: next, n, lap, raw: new Float32Array(n + lap), out: new Float32Array(n),
      phase: 'ops', opIdx: 0, opPos: 0, opSt: null,
      idx: 0, peak: 0, gain: 1,
      sq: new Float64Array(n + 1), u1: 0, u2: 0, v1: 0, v2: 0, w1: 0, w2: 0,
    };
  }
  const s = slice, d = s.job.def, rate = s.job.rate, deadline = performance.now() + SLICE_MS;
  while (performance.now() < deadline) {
    if (s.phase === 'ops') {
      if (s.opIdx >= s.job.ops.length) { s.phase = 'seam'; s.idx = 0; continue; }
      const o = s.job.ops[s.opIdx];
      if (!s.opSt) { s.opSt = makeState(o); s.opPos = 0; }
      const lim = Math.min(Math.round(o.dur * rate), s.raw.length - Math.round(o.at * rate));
      if (lim <= 0 || s.opPos >= lim) { s.opIdx++; s.opSt = null; continue; }
      s.opPos = runOp(s.raw, rate, o, s.opPos, s.opPos + 4096, s.opSt);
      if (s.opPos >= lim) { s.opIdx++; s.opSt = null; }
    } else if (s.phase === 'seam') {
      const end = Math.min(s.n, s.idx + 16384);
      if (s.lap > 0) {
        for (let i = s.idx; i < end; i++) s.out[i] = i < s.lap ? s.raw[i] * (i / s.lap) + s.raw[s.n + i] * (1 - i / s.lap) : s.raw[i];
      } else {
        s.out.set(s.raw.subarray(s.idx, end), s.idx);
      }
      s.idx = end;
      if (s.idx >= s.n) { s.phase = 'peak'; s.idx = 0; }
    } else if (s.phase === 'peak') {
      const end = Math.min(s.n, s.idx + 16384);
      let pk = s.peak;
      for (let i = s.idx; i < end; i++) { const a = Math.abs(s.out[i]); if (a > pk) pk = a; }
      s.peak = pk; s.idx = end;
      if (s.idx >= s.n) { s.phase = 'kw'; s.idx = 0; }
    } else if (s.phase === 'kw') {
      const end = Math.min(s.n, s.idx + 8192);
      let { u1, u2, v1, v2, w1, w2 } = s; const sq = s.sq, out = s.out;
      for (let i = s.idx; i < end; i++) {
        const u = out[i], v = 1.53512485958697 * u - 2.69169618940638 * u1 + 1.19839281085285 * u2 + 1.69065929318241 * v1 - 0.73248077421585 * v2;
        const w = v - 2 * v1 + v2 + 1.99004745483398 * w1 - 0.99007225036621 * w2;
        u2 = u1; u1 = u; v2 = v1; v1 = v; w2 = w1; w1 = w;
        sq[i + 1] = sq[i] + w * w;
      }
      s.u1 = u1; s.u2 = u2; s.v1 = v1; s.v2 = v2; s.w1 = w1; s.w2 = w2; s.idx = end;
      if (s.idx >= s.n) s.phase = 'win';
    } else if (s.phase === 'win') {
      const win = !d.bed, nw = win ? Math.round(rate * 0.1) : s.n;
      let best = 0;
      if (!win || s.n < nw) best = s.sq[s.n];
      else for (let i = nw; i <= s.n; i += 480) { const diff = s.sq[i] - s.sq[i - nw]; if (diff > best) best = diff; }
      const db = 10 * Math.log10(best / nw + 1e-20);
      s.gain = Math.min(Math.pow(10, (s.job.table.music + d.db - db) / 20), PEAK / (s.peak || 1));
      s.phase = 'scale'; s.idx = 0;
    } else {
      const end = Math.min(s.n, s.idx + 16384), g = s.gain, out = s.out;
      for (let i = s.idx; i < end; i++) out[i] *= g;
      s.idx = end;
      if (s.idx >= s.n) {
        const done = s.job; slice = null;
        finishJob(done, out);
        if (queue.length) scheduleSlice();
        return;
      }
    }
  }
  scheduleSlice();
}

function pump(): void {
  if (!ctx) return;
  const w = ensureWorker();
  if (w) {
    if (inFlight) return;
    while (queue.length) {
      const job = queue.shift()!;
      if (bufs.has(job.def)) { queued.delete(job.def); continue; }
      inFlight = job;
      const id = nextId++; inFlightId = id;
      w.postMessage({ id, ops: job.ops, len: job.def.len, rate: job.rate, bed: !!job.def.bed, music: job.table.music, db: job.def.db, peak: PEAK });
      return;
    }
    return;
  }
  if (!slice && queue.length) scheduleSlice();
}

function insertJob(job: Job): void {
  let at = queue.length;
  for (let i = 0; i < queue.length; i++) if (queue[i].prio > job.prio) { at = i; break; }
  queue.splice(at, 0, job);
}

function enqueue(c: AudioContext, table: Table, name: string, prio: number): void {
  const def = table.defs[name]; if (!def || bufs.has(def)) return;
  if (queued.has(def)) {
    const idx = queue.findIndex((j) => j.def === def);
    if (idx >= 0 && prio < queue[idx].prio) { const [j] = queue.splice(idx, 1); j.prio = prio; insertJob(j); }
    return;
  }
  queued.add(def);
  insertJob({ table, name, def, ops: recordOps(def, name), rate: c.sampleRate, prio });
}

function promote(table: Table, name: string, prio = 1): void {
  const def = table.defs[name]; if (!def || bufs.has(def)) return;
  if (inFlight && inFlight.def === def) return;
  const idx = queue.findIndex((j) => j.def === def);
  if (idx >= 0 && prio < queue[idx].prio) { const [j] = queue.splice(idx, 1); j.prio = prio; insertJob(j); }
  else if (ctx && !queued.has(def)) enqueue(ctx, table, name, prio);
  pump();
}

/** register a table (e.g. MAGE) so its tells warm alongside the dungeon without circular imports */
export function registerTable(table: Table, first: string[] = []): void {
  if (!tables.some((t) => t.table === table)) tables.push({ table, first });
  if (ctx) warmTable(ctx, table, first);
}

const BED_NEXT: Record<string, string[]> = {
  'bed/wind': ['bed/wood'],
  'bed/wood': ['bed/wind', 'bed/organ', 'bed/paper'],
  'bed/organ': ['bed/wood', 'bed/glass'],
  'bed/glass': ['bed/organ', 'bed/paper', 'bed/wax'],
  'bed/paper': ['bed/wood', 'bed/glass', 'bed/wax', 'bed/water'],
  'bed/wax': ['bed/glass', 'bed/paper', 'bed/water'],
  'bed/water': ['bed/paper', 'bed/wax', 'bed/chain'],
  'bed/chain': ['bed/water', 'bed/hum'],
  'bed/hum': ['bed/chain'],
};

function bedOrder(start: string | null): string[] {
  const out: string[] = [], seen = new Set<string>();
  const q = start ? [start] : Object.keys(BED_NEXT);
  while (q.length) {
    const b = q.shift()!;
    if (seen.has(b) || !BED_NEXT[b]) continue;
    seen.add(b); out.push(b);
    for (const nb of BED_NEXT[b]) if (!seen.has(nb)) q.push(nb);
  }
  for (const b of Object.keys(BED_NEXT)) if (!seen.has(b)) out.push(b);
  return out;
}

/** queue all sounds of a table for background build: tells/warnings first, active bed next, neighbor beds, then the rest */
function warmTable(c: AudioContext, table: Table, first: string[] = [], activeBed: string | null = null): void {
  if (!warmedTables.has(table)) {
    warmedTables.add(table);
    for (const name of first) enqueue(c, table, name, 0);
    const names = Object.keys(table.defs);
    for (const name of names) if (name.startsWith('warn/') || table.defs[name].tell) enqueue(c, table, name, 0);
    if (table === DUNGEON) {
      const beds = bedOrder(activeBed);
      for (let i = 0; i < beds.length; i++) enqueue(c, table, beds[i], i === 0 && activeBed ? 1 : 2);
      for (const name of names) if (!name.startsWith('bed/')) enqueue(c, table, name, 3);
    } else {
      for (const name of names) enqueue(c, table, name, 3);
    }
    for (const t of tables) if (!warmedTables.has(t.table)) warmTable(c, t.table, t.first);
  } else if (activeBed && table === DUNGEON) {
    const beds = bedOrder(activeBed);
    for (let i = 0; i < beds.length; i++) promote(table, beds[i], i === 0 ? 1 : 2);
  }
  pump();
}

export function warmAll(table: Table, first: string[] = []): void {
  const c = open();
  if (c) warmTable(c, table, first);
}

export function audioReady(table: Table, name: string): boolean {
  const d = table.defs[name];
  return !!d && bufs.has(d);
}

export function playFrom(NEU: any, table: Table, name: string, o: PlayOpts = {}): void {
  const d = table.defs[name]; if (!d) return;
  const vol = volume(NEU, d.tell), c = vol > 0 ? open() : null;
  if (!c) return;
  warmTable(c, table, d.tell ? [name] : []);
  const b = bufs.get(d);
  if (!b) { promote(table, name, d.tell || name.startsWith('warn/') ? 0 : 1); return; }
  if (d.duck) duck(NEU, d.duck[0], d.duck[1]);
  if (!o.at) { if (c.currentTime - (lastAt.get(d) ?? -9) < 0.04) return; lastAt.set(d, c.currentTime); }   /* two at once are one sound */
  const src = c.createBufferSource(), g = c.createGain();
  src.buffer = b; src.playbackRate.value = Math.pow(2, (o.semi || 0) / 12); g.gain.value = (o.gain ?? 1) * vol;
  if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.6, Math.min(0.6, o.pan)); src.connect(g).connect(p).connect(bus!); } else src.connect(g).connect(bus!);
  voices.add(src); src.onended = () => { voices.delete(src); g.disconnect(); };
  src.start(c.currentTime + (o.at || 0));
}
/** cut every one-shot, the queued ones too */
export function hushSounds(): void {
  for (const v of voices) { try { v.stop(); } catch { /* ended */ } }
  voices.clear(); lastAt.clear();
}

/* ── the sounds ─────────────────────────────────────────────────── */
/* a cast bell's partials over its note, their strengths and ring (measured ratios, a tenth of a real bell's ring) */
const PART = [0.5, 1, 1.183, 1.506, 2, 2.514, 2.662, 3.011], AMP = [1, 0.8, 0.7, 0.3, 0.6, 0.2, 0.2, 0.15], RING = [5.2, 1.6, 1.6, 0.6, 0.3, 0.14, 0.36, 0.5];
function bell(f: number, len: number, db: number, duckIt?: [number, number]): Def {
  return { len, db, duck: duckIt, make(s) {
    /* RING is the time to -60 dB; the longest partial lasts the whole sound */
    for (let i = 0; i < PART.length; i++) s.tone(f * PART[i], { dur: len, tau: RING[i] * (len / RING[0]) / 6.9, gain: AMP[i] });
    s.hiss('bp', f * 5, { dur: 0.05, tau: 0.008, gain: 1.5, q: 1 });   /* the clapper */
  } };
}
const knock = (s: Synth, at: number, f: number, gain = 1) => { s.tone(f, { at, to: f * 0.6, dur: 0.12, tau: 0.03, gain }); s.hiss('lp', f * 8, { at, dur: 0.06, tau: 0.012, gain }); };
/** iron links: little inharmonic pings */
const links = (s: Synth, at: number, dur: number, n: number, gain = 1) => {
  for (let i = 0; i < n; i++) {
    const t = at + dur * (i + s.rnd() * 0.8) / n, f = 900 + s.rnd() * 900, g = gain * (0.4 + s.rnd() * 0.6);
    s.tone(f, { at: t, dur: 0.07, tau: 0.014, gain: g }); s.tone(f * 2.76, { at: t, dur: 0.04, tau: 0.008, gain: g * 0.5 });
  }
};
const creak = (s: Synth, at: number, f: number, gain = 1) => { let t = at; for (let i = 0; i < 16; i++, t += 0.045 - i * 0.0018) s.hiss('bp', f * (1 + i * 0.012), { at: t, dur: 0.03, tau: 0.007, gain: gain * (0.5 + s.rnd()), q: 14 }); };
const drip = (s: Synth, at: number, f: number, gain = 1) => s.tone(f, { at, to: f * 1.9, dur: 0.07, tau: 0.02, gain });
/* a warning: the foe's own note, swelling to the moment it strikes (len = its warning in the frames of SPEC-FOES) */
function warn(frames: number, make: (s: Synth, t: number) => void): Def { const len = frames / 60; return { len, db: WARN, make: (s) => make(s, len) }; }
function bed(len: number, make: (s: Synth, t: number) => void): Def { return { len, db: BED, bed: true, make: (s) => make(s, len + 1) }; }

export const DUNGEON = {
  music: MUSIC_DUNGEON,
  defs: {
    'bell/belfry': bell(293.66, 2.6, 4),
    'bell/low': bell(293.66, 1.8, 4),
    'bell/mid': bell(349.23, 1.8, 4),
    'bell/high': bell(440, 1.8, 4),
    'bell/nave': bell(146.83, 4, 5),
    'bell/great': bell(73.42, 7, 13, [0.5, 3]),
    'organ/breath': { len: 0.9, db: 0, make(s) { s.hiss('bp', 420, { to: 300, dur: 0.9, a: 0.25, tau: 0.3, q: 3 }); for (const f of [146.83, 220, 293.66]) s.tone(f, { dur: 0.9, a: 0.3, tau: 0.25, gain: 0.05, wave: 'tri' }); } },
    'plug/collapse': { len: 1.8, db: 5, duck: [0.6, 1.5], make(s) {
      s.hiss('lp', 160, { to: 70, dur: 1.8, a: 0.3, tau: 0.8, gain: 2 });   /* 24 f of shaking */
      s.hiss('hp', 2500, { dur: 0.45, a: 0.2, tau: 0.3, gain: 0.08 });
      for (let i = 0; i < 9; i++) knock(s, 0.4 + i * 0.075 + s.rnd() * 0.03, 70 + s.rnd() * 90);
    } },
    'water/splash': { len: 0.6, db: 0, make(s) { s.hiss('lp', 2600, { to: 300, dur: 0.6, tau: 0.13 }); for (let i = 0; i < 6; i++) drip(s, 0.08 + i * 0.07, 500 + s.rnd() * 700, 0.3); } },
    'water/drain': { len: 2, db: 0, make(s) { s.hiss('lp', 900, { to: 250, dur: 2, a: 0.3, tau: 1, gain: 1 }); for (let i = 0; i < 30; i++) drip(s, 0.1 + s.rnd() * 1.7, 250 + s.rnd() * 500, 0.25); } },
    chain: { len: 0.6, db: 0, make(s) { links(s, 0, 0.5, 14); } },
    cage: { len: 0.7, db: 0, make(s) { creak(s, 0, 620, 1.5); links(s, 0.05, 0.4, 5, 0.3); knock(s, 0.5, 130, 0.6); } },
    'gate/ratchet': { len: 0.11, db: 1, make(s) { knock(s, 0, 190, 0.8); s.tone(1700, { dur: 0.05, tau: 0.01, gain: 0.3 }); knock(s, 0.045, 140, 0.5); } },
    'stand/light': { len: 0.8, db: 0, make(s) { s.hiss('bp', 300, { to: 1800, dur: 0.3, a: 0.12, tau: 0.08, q: 1.2 }); for (let i = 0; i < 14; i++) s.hiss('hp', 3000, { at: 0.12 + s.rnd() * 0.6, dur: 0.012, tau: 0.003, gain: 0.3 }); s.tone(587.33, { at: 0.05, dur: 0.6, tau: 0.15, gain: 0.12 }); } },

    /* one per warning, each foe its own pitch */
    'warn/skull': warn(24, (s) => { knock(s, 0, 620, 0.7); knock(s, 0.12, 700, 0.8); s.tone(880, { at: 0.14, to: 1100, dur: 0.26, a: 0.15, gain: 0.4, wave: 'tri' }); }),
    'warn/bones': warn(22, (s, t) => { for (let i = 0; i < 4; i++) knock(s, i * 0.06, 330 + i * 40, 0.5 + i * 0.15); s.tone(2640, { at: t - 0.1, dur: 0.1, tau: 0.03, gain: 0.3 }); }),
    'warn/cantor': warn(32, (s, t) => { for (const f of [587.33, 591, 880]) s.tone(f, { to: f * 1.06, dur: t, a: t * 0.8, gain: f > 700 ? 0.3 : 0.6, wave: 'tri' }); }),
    'warn/necro': warn(36, (s, t) => { s.tone(1174.66, { dur: t, a: t * 0.7, gain: 0.5 }); s.tone(1196, { dur: t, a: t * 0.7, gain: 0.5 }); for (let i = 0; i < 6; i++) s.tone(2349, { at: i * t / 6, dur: 0.04, tau: 0.012, gain: 0.25 }); }),
    'warn/shade': warn(28, (s, t) => { s.hiss('bp', 196, { to: 390, dur: t, a: t * 0.85, q: 4, gain: 2 }); s.tone(196, { to: 185, dur: t, a: t * 0.6, gain: 0.4, wave: 'tri' }); }),
    'warn/censer': warn(30, (s, t) => { s.hiss('bp', 262, { to: 800, dur: t, a: t * 0.6, q: 5, gain: 2 }); links(s, 0, t, 5, 0.3); }),
    'warn/sexton-hammer': warn(28, (s) => { for (let i = 0; i < 4; i++) s.hiss('bp', 500 + i * 160, { at: i * 0.11, dur: 0.11, a: 0.05, q: 4, gain: 1 + i * 0.3 }); s.tone(146.83, { to: 220, dur: 0.46, a: 0.3, gain: 0.5, wave: 'saw' }); }),
    'warn/sexton-shoulder': warn(30, (s, t) => { s.tone(110, { to: 82, dur: t, a: 0.1, gain: 0.7, wave: 'saw' }); s.hiss('lp', 700, { dur: t, a: t * 0.8, gain: 0.8 }); knock(s, 0, 110); knock(s, 0.22, 110); }),
    'warn/sexton-toll': warn(34, (s, t) => { s.tone(440, { dur: t, a: t * 0.9, gain: 0.5, wave: 'tri' }); s.tone(466.16, { dur: t, a: t * 0.9, gain: 0.35, wave: 'tri' }); links(s, 0, 0.2, 3, 0.4); }),
    'sexton/hammer': { len: 0.7, db: 2, make(s) { for (let i = 0; i < 6; i++) s.hiss('bp', 340, { to: 700, at: i * 0.11, dur: 0.1, a: 0.05, q: 4, gain: 1 }); } },
    'sexton/toll': { len: 1.5, db: 5, duck: [0.65, 1], make(s) { knock(s, 0, 90, 1.5); for (let i = 0; i < 4; i++) s.tone(146.83 * PART[i + 1], { dur: 1.5, tau: 0.35, gain: AMP[i + 1] }); s.hiss('bp', 300, { to: 900, dur: 0.9, tau: 0.3, q: 2, gain: 0.8 }); } },

    /* room beds: loops under the `dungeon` track. The ossuary has none. */
    'bed/wind': bed(8, (s, t) => { s.hiss('bp', 380, { dur: t, q: 1.5 }); for (let i = 0; i < 4; i++) s.hiss('bp', 500 + s.rnd() * 300, { at: i * 2, to: 350, dur: 2.6, a: 1.2, tau: 1.2, q: 6, gain: 1.6 }); }),
    'bed/wood': bed(8, (s, t) => { s.hiss('lp', 250, { dur: t }); creak(s, 0.7, 420, 1.2); creak(s, 3.4, 300, 0.9); creak(s, 6.1, 510); }),
    'bed/organ': bed(8, (s) => { for (let i = 0; i < 3; i++) { s.hiss('bp', 320, { at: i * 3, dur: 3, a: 1.4, tau: 1.6, q: 3 }); s.tone(146.83, { at: i * 3, dur: 3, a: 1.5, tau: 1.2, gain: 0.04, wave: 'tri' }); } }),
    'bed/glass': bed(8, (s, t) => { s.hiss('lp', 700, { dur: t, gain: 0.5 }); for (const at of [0.6, 1.9, 2.2, 4.4, 5.8, 7.1]) s.tone(2000 + s.rnd() * 1500, { at, dur: 0.2, tau: 0.03, gain: 0.12 }); }),
    'bed/paper': bed(8, (s, t) => { s.hiss('lp', 300, { dur: t, gain: 0.5 }); for (const at of [1.2, 4.1, 6.3]) for (let i = 0; i < 9; i++) s.hiss('hp', 3500, { at: at + i * 0.035, dur: 0.05, a: 0.015, tau: 0.015, gain: 0.15 * s.rnd() }); }),
    'bed/wax': bed(8, (s, t) => { s.hiss('lp', 320, { dur: t }); for (let i = 0; i < 90; i++) s.hiss('hp', 2500, { at: s.rnd() * 9, dur: 0.01, tau: 0.002, gain: 0.5 * s.rnd() }); }),
    'bed/water': bed(8, (s, t) => { s.hiss('lp', 450, { dur: t, gain: 0.6 }); for (const at of [0.4, 1.5, 2.1, 3.6, 4.9, 6.2, 7.4]) drip(s, at, 600 + s.rnd() * 900, 0.35 + s.rnd() * 0.3); }),
    'bed/chain': bed(8, (s, t) => { s.hiss('lp', 220, { dur: t }); links(s, 1.1, 0.8, 6, 0.12); links(s, 5, 1.2, 8, 0.09); creak(s, 3.2, 700, 0.5); }),
    /* whole cycles in 8 s, so the loop has no click; the upper D is what a laptop can play */
    'bed/hum': bed(8, (s, t) => { for (const [f, g] of [[73.375, 1], [73.5, 0.7], [146.875, 0.4], [220.25, 0.08]]) s.tone(f, { dur: t, gain: g }); }),
  },
} satisfies Table;

export type DungeonSound = keyof typeof DUNGEON.defs;
export type Bed = Extract<DungeonSound, `bed/${string}`>;
/** which bed a zone takes; the hole between floors takes the wind */
export const BED_OF: Record<string, Bed | null> = { d0: 'bed/wind', d1: 'bed/wood', d2: 'bed/organ', d3: 'bed/glass', d4: 'bed/paper', d5: 'bed/wax', d6: 'bed/water', d7: null, d8: 'bed/chain', d9: 'bed/hum', d10: 'bed/hum' };

export function dungeonSound(NEU: any, name: DungeonSound, o?: PlayOpts): void { playFrom(NEU, DUNGEON, name, o); }

/* ── the beds ───────────────────────────────────────────────────── */
let room: { name: Bed; src: AudioBufferSourceNode; g: GainNode } | null = null, follow = 0;
const FADE = 1.5;   /* 90 f */
function startBed(NEU: any, name: Bed, b: AudioBuffer): void {
  if (!ctx || room?.name === name) return;
  const c = ctx, src = c.createBufferSource(), g = c.createGain(), t = c.currentTime;
  src.buffer = b; src.loop = true;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume(NEU), t + FADE);
  src.connect(g).connect(bus!); src.start(t);
  room = { name, src, g };
  follow = window.setInterval(() => { if (c.currentTime > t + FADE) g.gain.value = volume(NEU); }, 250);   /* the sliders */
}
/** call with the room's bed (or null) whenever you like; the same name again is nothing */
export function dungeonBed(NEU: any, name: Bed | null): void {
  if (name === (room?.name ?? null) || (name && name === pendingBed?.name)) return;
  pendingBed = null;
  if (room && ctx) {
    const { src, g } = room, t = ctx.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + FADE);
    src.stop(t + FADE); src.onended = () => g.disconnect();
  }
  room = null; clearInterval(follow);
  const c = name ? open() : null; if (!c || !name) return;
  warmTable(c, DUNGEON, [], name);
  const b = bufs.get(DUNGEON.defs[name]);
  if (b) startBed(NEU, name, b);
  else pendingBed = { NEU, name };
}
export function closeDungeonAudio(): void { dungeonBed(null, null); hushSounds(); }
