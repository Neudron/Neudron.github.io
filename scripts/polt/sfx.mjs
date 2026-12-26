// The Polterghast's sounds, all synthesised here (nothing sampled): stone, chain, breath, choir; no bells.
//   node scripts/polt/sfx.mjs [name ...]     writes audio/act4/polt/<name>.ogg and prints each peak (at most -9 dBFS)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

const SR = 44100, TAU = Math.PI * 2, OUT = path.resolve(import.meta.dirname, '../../audio/act4/polt');
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, noise = () => rnd() * 2 - 1;

/** a mix of `sec` seconds; every voice adds itself into it */
const buf = (sec) => new Float32Array(Math.ceil(sec * SR));
/** attack, then exponential decay to silence at the end */
const env = (u, len, att) => { const t = u * len; return t < att ? t / att : Math.pow(1 - (t - att) / (len - att), 2.2); };
/** state variable filter: returns low, band, high */
function svf(q) { let lo = 0, bd = 0; return (x, f) => { const k = 2 * Math.sin(Math.PI * Math.min(f, SR / 6) / SR); lo += k * bd; const hi = x - lo - bd / q; bd += k * hi; return [lo, bd / q, hi]; }; }
const at = (v, u) => typeof v === 'number' ? v : v[0] * Math.pow(v[1] / v[0], u);
function voice(mix, start, len, gain, att, fn) {
  const i0 = Math.round(start * SR), n = Math.round(len * SR);
  for (let i = 0; i < n && i0 + i < mix.length; i++) { const u = i / n; mix[i0 + i] += fn(u, i / SR) * env(u, len, att) * gain; }
}
/** filtered noise: stone, breath, water. type 0 low, 1 band, 2 high; f may sweep [from, to] */
function rush(mix, { at: s = 0, len, gain, att = 0.005, f, q = 0.8, type = 0, grain = 0 }) {
  const fl = svf(q); let g = 1;
  voice(mix, s, len, gain, att, (u, t) => { if (grain && (t * SR | 0) % 160 === 0) g = rnd() < grain ? 0.15 : 1; return fl(noise() * g, at(f, u))[type]; });
}
/** a sine that may fall or rise: the body of a thud or a groan */
function tone(mix, { at: s = 0, len, gain, att = 0.004, f, shape = 'sine', vib = 0 }) {
  let p = 0;
  voice(mix, s, len, gain, att, (u, t) => { p += at(f, u) * (1 + vib * Math.sin(t * 31)) / SR; const x = p % 1; return shape === 'saw' ? 2 * x - 1 : shape === 'tri' ? 4 * Math.abs(x - 0.5) - 1 : Math.sin(TAU * p); });
}
/** iron on iron: a few short, dull, detuned clinks; decays in a few hundredths so it never rings */
function chain(mix, { at: s = 0, n = 5, span = 0.18, gain, base = 900 }) {
  for (let k = 0; k < n; k++) {
    const t = s + span * k / n + rnd() * 0.012, f = base * (0.7 + rnd() * 0.9);
    for (const [m, g] of [[1, 1], [1.47, 0.7], [2.09, 0.45]]) tone(mix, { at: t, len: 0.035 + rnd() * 0.03, gain: gain * g * 0.5, att: 0.001, f: f * m, shape: 'tri' });
    rush(mix, { at: t, len: 0.02, gain: gain * 0.8, f: f * 2.2, q: 2, type: 1 });
  }
}
/** voices on an open vowel: three detuned saws through two formants */
function choir(mix, { at: s = 0, len, gain, att = 0.08, f, vowel = [520, 920] }) {
  for (const det of [0.992, 1, 1.011]) {
    let p = rnd(); const a = svf(7), b = svf(9);
    voice(mix, s, len, gain / 3, att, (u, t) => { p += at(f, u) * det * (1 + 0.006 * Math.sin(t * 29 + det * 90)) / SR; const x = 2 * (p % 1) - 1 + noise() * 0.25; return a(x, vowel[0])[1] * 3 + b(x, vowel[1])[1] * 2; });
  }
}
const thud = (m, o = {}) => { tone(m, { at: o.at, len: o.len || 0.28, gain: o.gain || 1, f: [o.f || 110, (o.f || 110) * 0.38] }); rush(m, { at: o.at, len: 0.12, gain: (o.gain || 1) * 0.9, f: [900, 120], q: 0.7 }); };
const rubble = (m, s, len, gain) => { for (let i = 0; i < 14; i++) { const t = s + rnd() * len; rush(m, { at: t, len: 0.03 + rnd() * 0.05, gain: gain * (1 - (t - s) / len * 0.7), f: 300 + rnd() * 1400, q: 1.6, type: 1 }); } };

/** name: [seconds, peak dBFS, paint]. Warnings sit 3 dB under strikes. */
const SOUNDS = {
  'claw-wind': [0.42, -13, (m) => { rush(m, { len: 0.42, gain: 0.5, att: 0.3, f: [260, 900], q: 2.5, type: 1 }); chain(m, { at: 0.02, n: 6, span: 0.3, gain: 0.5, base: 600 }); }],
  'claw-sweep': [0.34, -10, (m) => { rush(m, { len: 0.3, gain: 1, att: 0.06, f: [2600, 320], q: 1.6, type: 1 }); tone(m, { at: 0.03, len: 0.24, gain: 0.4, f: [190, 70], shape: 'saw' }); chain(m, { n: 3, span: 0.08, gain: 0.25 }); }],
  'stick': [0.36, -11, (m) => { thud(m, { f: 150 }); chain(m, { at: 0.015, n: 4, span: 0.12, gain: 0.55, base: 750 }); rubble(m, 0.04, 0.25, 0.35); }],
  'soul-loose': [0.5, -13, (m) => { rush(m, { len: 0.5, gain: 0.55, att: 0.16, f: [700, 2100], q: 3, type: 1 }); choir(m, { len: 0.46, gain: 0.5, f: [300, 250], vowel: [430, 800] }); }],
  'soul': [0.22, -15, (m) => { rush(m, { len: 0.22, gain: 0.8, att: 0.05, f: [900, 1700], q: 3, type: 1 }); }],
  'carousel-wheel': [0.9, -13, (m) => { choir(m, { len: 0.9, gain: 0.8, att: 0.4, f: [147, 156], vowel: [380, 720] }); rush(m, { len: 0.9, gain: 0.3, att: 0.45, f: [300, 800], q: 3, type: 1 }); }],
  'carousel-aim': [0.3, -13, (m) => { rush(m, { len: 0.3, gain: 0.7, att: 0.22, f: [500, 1300], q: 4, type: 1 }); tone(m, { len: 0.28, gain: 0.35, att: 0.18, f: [98, 131], shape: 'tri' }); }],
  'carousel-lunge': [0.38, -10, (m) => { rush(m, { len: 0.36, gain: 1, att: 0.09, f: [3000, 260], q: 1.3, type: 1 }); choir(m, { len: 0.34, gain: 0.45, att: 0.03, f: [220, 150], vowel: [650, 1050] }); }],
  'carousel-breathe': [0.55, -13, (m) => { rush(m, { len: 0.55, gain: 1, att: 0.42, f: [1400, 340], q: 2, type: 1 }); }],
  'carousel-burst': [0.5, -11, (m) => { rush(m, { len: 0.45, gain: 1, att: 0.02, f: [420, 2200], q: 1.2, type: 1 }); thud(m, { f: 95, gain: 0.6 }); }],
  'geyser-sink': [0.45, -13, (m) => { rush(m, { len: 0.45, gain: 1, att: 0.04, f: [1100, 110], q: 1.4 }); tone(m, { len: 0.4, gain: 0.45, f: [150, 45] }); }],
  'geyser-lock': [0.42, -12, (m) => { rush(m, { len: 0.42, gain: 0.8, att: 0.32, f: [120, 620], q: 1.2, grain: 0.4 }); tone(m, { len: 0.42, gain: 0.5, att: 0.3, f: [55, 82] }); rubble(m, 0.05, 0.34, 0.3); }],
  'geyser-burst': [0.55, -9.5, (m) => { thud(m, { f: 125, len: 0.4 }); rush(m, { len: 0.5, gain: 0.9, att: 0.01, f: [3200, 240], q: 0.9 }); rubble(m, 0.03, 0.42, 0.55); }],
  'geyser-wake': [0.7, -15, (m) => { rush(m, { len: 0.7, gain: 0.8, att: 0.2, f: [500, 1900], q: 2.4, type: 1, grain: 0.3 }); }],
  'choir-split': [0.9, -12, (m) => { for (const [f, s] of [[196, 0], [233, 0.07], [294, 0.14], [311, 0.21]]) choir(m, { at: s, len: 0.66, gain: 0.55, att: 0.1, f }); rush(m, { len: 0.5, gain: 0.25, att: 0.1, f: [2000, 600], q: 2, type: 1 }); }],
  'choir-wind': [0.45, -13, (m) => { choir(m, { len: 0.45, gain: 1, att: 0.34, f: [208, 247], vowel: [400, 760] }); }],
  'choir-lunge': [0.34, -11, (m) => { choir(m, { len: 0.3, gain: 0.8, att: 0.02, f: [370, 180], vowel: [730, 1150] }); rush(m, { len: 0.32, gain: 0.7, att: 0.07, f: [2400, 400], q: 1.5, type: 1 }); }],
  'choir-found': [1.0, -9.5, (m) => { for (const f of [147, 220, 294]) choir(m, { len: 0.95, gain: 0.55, att: 0.03, f: [f, f * 0.98], vowel: [700, 1100] }); thud(m, { f: 100 }); chain(m, { at: 0.04, n: 5, span: 0.2, gain: 0.3 }); }],
  'choir-pop': [0.4, -12, (m) => { choir(m, { len: 0.38, gain: 0.8, att: 0.01, f: [330, 150], vowel: [350, 700] }); rush(m, { len: 0.2, gain: 0.8, f: [1800, 300], q: 1 }); }],
  'choir-shift': [0.6, -15, (m) => { rush(m, { len: 0.6, gain: 0.8, att: 0.3, f: [600, 1500], q: 3, type: 1 }); choir(m, { len: 0.6, gain: 0.4, att: 0.25, f: [165, 175] }); }],
  'flower-bloom': [0.9, -13, (m) => { choir(m, { len: 0.9, gain: 0.8, att: 0.5, f: [175, 262], vowel: [500, 880] }); rush(m, { len: 0.9, gain: 0.4, att: 0.6, f: [300, 1400], q: 3, type: 1 }); }],
  'flower-turn': [0.4, -13, (m) => { rush(m, { len: 0.4, gain: 1, att: 0.14, f: [1600, 500], q: 2.6, type: 1 }); chain(m, { n: 4, span: 0.2, gain: 0.2, base: 500 }); }],
  'flower-breath': [0.55, -13, (m) => { rush(m, { len: 0.55, gain: 1, att: 0.45, f: [1700, 420], q: 2.2, type: 1 }); choir(m, { len: 0.55, gain: 0.35, att: 0.4, f: [262, 247], vowel: [320, 640] }); }],
  'flower-open': [0.8, -13, (m) => { rush(m, { len: 0.8, gain: 0.9, att: 0.1, f: [900, 260], q: 2, type: 1 }); choir(m, { len: 0.7, gain: 0.45, f: [196, 131], vowel: [450, 800] }); }],
  'rings-in': [0.6, -13, (m) => { rush(m, { len: 0.6, gain: 1, att: 0.45, f: [380, 1500], q: 2.4, type: 1 }); choir(m, { len: 0.55, gain: 0.35, att: 0.4, f: [175, 208], vowel: [360, 700] }); }],
  'rings-out': [0.6, -13, (m) => { rush(m, { len: 0.6, gain: 1, att: 0.08, f: [1500, 340], q: 2.4, type: 1 }); choir(m, { len: 0.55, gain: 0.35, att: 0.06, f: [208, 165], vowel: [480, 850] }); }],
  'rings-spent': [0.8, -13, (m) => { rush(m, { len: 0.34, gain: 1, att: 0.08, f: [1100, 420], q: 1.8, type: 1 }); rush(m, { at: 0.4, len: 0.4, gain: 0.75, att: 0.1, f: [900, 320], q: 1.8, type: 1 }); tone(m, { len: 0.5, gain: 0.2, att: 0.1, f: [90, 62] }); }],
  'fall': [0.95, -9.5, (m) => { thud(m, { f: 92, len: 0.7 }); thud(m, { at: 0.09, f: 70, gain: 0.5 }); rush(m, { len: 0.8, gain: 0.55, att: 0.02, f: [700, 90], q: 0.7 }); rubble(m, 0.05, 0.6, 0.6); chain(m, { at: 0.08, n: 8, span: 0.4, gain: 0.4, base: 520 }); }],
  'drop': [0.7, -11, (m) => { chain(m, { n: 9, span: 0.26, gain: 0.7, base: 820 }); tone(m, { at: 0.05, len: 0.62, gain: 0.55, att: 0.04, f: [260, 70], shape: 'saw', vib: 0.02 }); rush(m, { at: 0.05, len: 0.6, gain: 0.45, att: 0.3, f: [1800, 300], q: 1.4, type: 1 }); }],
  'rise': [0.7, -13, (m) => { rush(m, { len: 0.7, gain: 0.9, att: 0.45, f: [240, 1500], q: 2.4, type: 1 }); chain(m, { at: 0.2, n: 6, span: 0.35, gain: 0.3, base: 600 }); }],
  'roar': [1.1, -9.5, (m) => { for (const f of [62, 93.5]) tone(m, { len: 1.05, gain: 0.45, att: 0.12, f: [f * 1.25, f * 0.8], shape: 'saw', vib: 0.05 }); choir(m, { len: 1.05, gain: 0.9, att: 0.14, f: [124, 88], vowel: [600, 980] }); rush(m, { len: 1.1, gain: 0.55, att: 0.12, f: [1200, 280], q: 1, grain: 0.5 }); }],
  'flood': [1.6, -10, (m) => { rush(m, { len: 1.6, gain: 1, att: 0.3, f: [350, 1100], q: 0.7 }); rush(m, { at: 0.1, len: 1.4, gain: 0.45, att: 0.4, f: [1800, 900], q: 2, type: 1, grain: 0.45 }); thud(m, { f: 80, len: 0.5, gain: 0.7 }); }],
  'crumble': [0.9, -10, (m) => { thud(m, { f: 100, gain: 0.8 }); rush(m, { len: 0.8, gain: 0.5, att: 0.03, f: [900, 140], q: 0.8, grain: 0.5 }); rubble(m, 0, 0.75, 0.85); }],
  'hit': [0.14, -13, (m) => { rush(m, { len: 0.09, gain: 1, f: [2800, 700], q: 1.4, type: 1 }); tone(m, { len: 0.12, gain: 0.5, f: [170, 80] }); }],
  'cut': [0.6, -9.5, (m) => { chain(m, { n: 4, span: 0.03, gain: 0.9, base: 1000 }); thud(m, { f: 130, gain: 0.7 }); chain(m, { at: 0.1, n: 7, span: 0.36, gain: 0.45, base: 780 }); choir(m, { at: 0.02, len: 0.5, gain: 0.35, att: 0.02, f: [440, 415], vowel: [700, 1150] }); }],
  'bat': [0.34, -10, (m) => { rush(m, { len: 0.1, gain: 1, f: 1900, q: 2.5, type: 1 }); thud(m, { f: 175, len: 0.22, gain: 0.7 }); choir(m, { at: 0.02, len: 0.3, gain: 0.5, att: 0.01, f: [392, 523], vowel: [650, 1100] }); }],
  'pop': [0.18, -12, (m) => { tone(m, { len: 0.14, gain: 0.8, f: [520, 130] }); rush(m, { len: 0.12, gain: 0.7, f: [2400, 800], q: 1.2, type: 1 }); }],
  'hurt': [0.4, -9.5, (m) => { thud(m, { f: 140, len: 0.34 }); tone(m, { len: 0.3, gain: 0.45, f: [233, 98], shape: 'saw' }); rush(m, { len: 0.1, gain: 0.8, f: [3000, 900], q: 1 }); }],
  'boom': [0.8, -9.5, (m) => { thud(m, { f: 105, len: 0.6 }); rush(m, { len: 0.7, gain: 0.8, att: 0.008, f: [2000, 130], q: 0.7 }); choir(m, { at: 0.03, len: 0.6, gain: 0.4, att: 0.03, f: [220, 165] }); rubble(m, 0.06, 0.45, 0.4); }],
  'last': [1.8, -9.5, (m) => { thud(m, { f: 82, len: 1.1 }); chain(m, { n: 6, span: 0.05, gain: 0.7, base: 900 }); for (const f of [98, 147, 196, 233]) choir(m, { at: 0.06, len: 1.7, gain: 0.45, att: 0.05, f: [f, f * 0.97], vowel: [480, 860] }); rush(m, { len: 1.2, gain: 0.5, att: 0.01, f: [2400, 90], q: 0.7 }); }]
};

function wav(data) {
  const b = Buffer.alloc(44 + data.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + data.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(data.length * 2, 40);
  data.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return b;
}
fs.mkdirSync(OUT, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polt-sfx-')), want = process.argv.slice(2);
let total = 0, loud = 0;
for (const [name, [sec, db, paint]] of Object.entries(SOUNDS)) {
  if (want.length && !want.includes(name)) continue;
  seed = [...name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;
  const m = buf(sec); paint(m);
  let dc = 0, px = 0, peak = 0;
  for (let i = 0; i < m.length; i++) { dc = m[i] - px + 0.996 * dc; px = m[i]; m[i] = dc; }                  /* no offset */
  for (let i = 0; i < 220; i++) m[m.length - 1 - i] *= i / 220;                                                /* no click at the cut */
  for (const v of m) peak = Math.max(peak, Math.abs(v));
  const g = Math.pow(10, (db - 0.3) / 20) / peak;
  const src = path.join(dir, name + '.wav'), dst = path.join(OUT, name + '.ogg');
  fs.writeFileSync(src, wav(m.map((v) => v * g)));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-c:a', 'libvorbis', '-q:a', '3', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', dst]);
  const got = +/max_volume: (-?[\d.]+) dB/.exec(spawnSync('ffmpeg', ['-hide_banner', '-i', dst, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1];
  total += fs.statSync(dst).size; if (got > -9) loud++;
  console.log(name.padEnd(18), sec.toFixed(2) + ' s', got.toFixed(1) + ' dB', got > -9 ? 'TOO LOUD' : '');
}
fs.rmSync(dir, { recursive: true, force: true });
console.log((total / 1024).toFixed(0) + ' KB' + (loud ? ', ' + loud + ' too loud' : ''));
process.exitCode = loud ? 1 : 0;
