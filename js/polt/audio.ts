/* Sound from the fight's events: one short cue per warning and per strike. scripts/polt/sfx.mjs cuts them from Infernum's
   and Calamity's sounds and synthesises the rest. Lane G3. */
import type { Ev } from '../exo/types.ts';

const BASE = 'audio/act4/polt/';
export const CUES = ['claw/wind', 'claw/sweep', 'stick', 'soul/loose', 'carousel/wheel', 'carousel/aim', 'carousel/lunge', 'carousel/breathe', 'carousel/burst',
  'geyser/sink', 'geyser/lock', 'geyser/burst', 'geyser/wake', 'choir/split', 'choir/wind', 'choir/lunge', 'choir/found', 'choir/pop', 'choir/shift',
  'flower/bloom', 'flower/turn', 'flower/breath', 'flower/open', 'rings/in', 'rings/out', 'rings/spent', 'soul', 'fall', 'rise', 'roar', 'flood', 'crumble',
  'hit', 'cut', 'bat', 'pop', 'hurt', 'boom', 'drop', 'death',
  'bull/lunge', 'claw/swing', 'vortex/shoot', 'phase/2', 'phase/3', 'desp/close', 'desp/beam', 'desp/burst'];
/** the music steps back under these: [how far, for how long] */
const DUCK: Record<string, [number, number]> = { cut: [0.6, 0.4], boom: [0.5, 0.5], fall: [0.4, 0.8], drop: [0.4, 0.8], death: [0.15, 4], 'phase/2': [0.4, 1.2], 'phase/3': [0.3, 1.8], flood: [0.3, 1.2], sluice: [0.3, 1.2], roar: [0.5, 0.9] };

let ctx: AudioContext | null = null, out: GainNode | null = null;
/** his dying breath: 15 s long, so never crowded out, and faded rather than cut when the fight closes */
let dirge: GainNode | null = null;
const bufs = new Map<string, AudioBuffer>(), lastAt = new Map<string, number>();
let voices: AudioBufferSourceNode[] = [];

/** the file of a cue; a name nobody mapped takes its family's first */
export function cueFile(name: string): string | null {
  const n = CUES.includes(name) ? name : CUES.find((c) => c.startsWith(name.split('/')[0] + '/'));
  return n ? n.replace('/', '-') + '.ogg' : null;
}
let _m4a: boolean | null = null;
function audioUrl(u: string): string {
  const n = typeof window !== 'undefined' ? (window as any).NEU : null;
  if (n && typeof n.audioUrl === 'function') return n.audioUrl(u);
  if (_m4a === null) { try { const a = document.createElement('audio'); _m4a = !!a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"') === '' && a.canPlayType('audio/mp4; codecs="mp4a.40.2"') !== ''; } catch { _m4a = false; } }
  return _m4a && /\.ogg(?=$|[?#])/i.test(u) ? u.replace(/\.ogg(?=$|[?#])/i, '.m4a') : u;
}
function open(): AudioContext | null {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  const AC = typeof window !== 'undefined' ? (window.AudioContext || (window as any).webkitAudioContext) : null;
  if (!AC || typeof fetch === 'undefined') return null;
  const c = ctx = new AC();
  out = c.createGain(); out.gain.value = 1.8;
  if (c.createDynamicsCompressor) {
    /* the fight's own limiter: cues pile up, and the node adds its own make-up gain, so trim after it */
    const lim = c.createDynamicsCompressor(), trim = c.createGain(); trim.gain.value = 0.68;
    lim.threshold.value = -12; lim.knee.value = 6; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15;
    out.connect(lim); lim.connect(trim); trim.connect(c.destination);
  } else out.connect(c.destination);
  for (const name of CUES) fetch(audioUrl(BASE + cueFile(name))).then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => (a && ctx === c ? c.decodeAudioData(a) : null)).then((b) => { if (b && ctx === c) bufs.set(name, b); }).catch(() => {});
  return c;
}
function duck(NEU: any, name: string): void {
  const d = DUCK[name], g = NEU?.music?._d?.(); if (!d || !g?.gain) return;
  const now = NEU.music.ctx?.currentTime ?? 0, rest = NEU.music.ducked ? 0.34 : 1;
  try { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(Math.min(d[0], rest), now); g.gain.setValueAtTime(Math.min(d[0], rest), now + d[1] / 2); g.gain.linearRampToValueAtTime(rest, now + d[1]); } catch { /* a stub param */ }
}
function play(NEU: any, name: string, x: number, gain = 1): void {
  duck(NEU, name);
  const c = open(), st = NEU?.settings;
  const vol = !st ? 1 : st.muted ? 0 : typeof st.gain === 'function' ? Math.max(0, Math.min(1, st.gain('sfx'))) : 1;
  if (!c || !out || vol <= 0) return;
  const key = CUES.includes(name) ? name : CUES.find((n) => n.startsWith(name.split('/')[0] + '/')) || name, b = bufs.get(key);
  if (!b || c.currentTime - (lastAt.get(key) ?? -99) < (key === 'death' ? 14 : 0.07)) return;   /* two lanes at once are one sound */
  lastAt.set(key, c.currentTime);
  const src = c.createBufferSource(), g = c.createGain(); src.buffer = b; src.playbackRate.value = 0.97 + Math.random() * 0.06; g.gain.value = gain * vol;
  if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.6, Math.min(0.6, (x - 320) / 320)); src.connect(g).connect(p).connect(out); } else src.connect(g).connect(out);
  if (key === 'death') dirge = g; else voices.push(src);
  if (voices.length > 14) { try { voices.shift()!.stop(); } catch { /* ended */ } }
  src.onended = () => { if (dirge === g) dirge = null; const i = voices.indexOf(src); if (i >= 0) voices.splice(i, 1); g.disconnect(); };
  src.start();
}
export function poltSound(NEU: any, e: Ev): void {
  if (e.k === 'sfx') play(NEU, e.s === 'claw/sweep' && NEU?.dgnPolt?.sim?.act === 'bull' ? 'bull/lunge' : e.s, e.x, Math.min(1.2, e.n || 1));   /* his charge roars, his claws whirl */
  else if (e.k === 'cue' && e.s === 'sluice') duck(NEU, 'sluice');
  else if (e.k === 'impact') {
    if (e.s === 'hurt') NEU?.music?.muffle?.(0.25);
    /* the fall is heard twice: the chains letting go here, the landing as the sfx 'fall'; a 3 is the last blow of the climb */
    play(NEU, e.s === 'fall' ? (e.n >= 3 ? 'death' : 'drop') : e.s, e.x, e.s === 'hit' ? Math.min(1, 0.45 + e.n * 0.5) : 1);
  } else if (e.k === 'title') open();
}
export function closePoltAudio(): void {
  for (const v of voices) { try { v.stop(); } catch { /* ended */ } }
  voices = []; bufs.clear(); lastAt.clear();
  const c = ctx, g = dirge; ctx = out = dirge = null;
  if (!c) return;
  if (!g) { c.close().catch(() => {}); return; }
  g.gain.setTargetAtTime(0, c.currentTime, 0.8);
  setTimeout(() => c.close().catch(() => {}), 3000);
}
