/* Sound and music from the fight's events. Lane F6 owns this file.
   Sample player: lazy load on fight open, decode once, per-name (3) and total (24) voice caps,
   +-4% pitch jitter, stereo pan from event x (0..1280), distance duck from mech z,
   per-family bus gains into a gentle compressor, settings mute/gain respect,
   music sidechain duck on big hits, 200 ms low-pass on player hurt, full cleanup on close.
   Asset sources & credits live in scripts/exo/audio.mjs. */
import type { Ev, MechId } from './types.ts';
import { W } from './types.ts';
import type { Sim } from './sim.ts';

const BASE = 'audio/act4/exo/';
const MAX_PER_NAME = 3;
const MAX_VOICES = 24;

/** Every mapped event name -> filename inside audio/act4/exo/. */
export const MAP: Record<string, string> = {
  // Thanatos
  'thanatos/roar': 'thanatos-roar.ogg',
  'thanatos/dash': 'thanatos-dash.ogg',
  'thanatos/vent': 'thanatos-vent.ogg',
  'thanatos/laser': 'thanatos-laser.ogg',
  'thanatos/charge': 'thanatos-charge.ogg',
  'thanatos/brake': 'twins-brake.ogg',
  'thanatos/slam': 'thanatos-slam.ogg',
  'thanatos/spit': 'thanatos-spit.ogg',
  'thanatos/whip': 'thanatos-whip.ogg',
  // Mines
  'mine/beep': 'mine-beep.ogg',
  'mine/boom': 'mine-boom.ogg',
  // Ares
  'ares/laser': 'ares-laser.ogg',
  'ares/tesla': 'ares-tesla.ogg',
  'ares/plasma': 'ares-plasma.ogg',
  'ares/plasma-burst': 'twins-plasma.ogg',
  'ares/burst': 'boom.ogg',
  'ares/gauss': 'ares-gauss.ogg',
  'ares/gauss-charge': 'ares-gauss.ogg',
  'ares/katana': 'ares-katana.ogg',
  'ares/unsheathe': 'ares-unsheathe.ogg',
  'ares/laugh': 'ares-laugh.ogg',
  'ares/charge': 'ares-charge.ogg',
  'ares/dash': 'twins-dash.ogg',
  'ares/feint': 'holo-in.ogg',
  'ares/grab': 'thanatos-slam.ogg',
  'ares/hurt': 'hit.ogg',
  'ares/inhale': 'beam-charge.ogg',
  'ares/lock': 'twins-bounce.ogg',
  'ares/lunge': 'thanatos-dash.ogg',
  'ares/missile': 'twins-missile.ogg',
  'ares/overheat': 'thanatos-vent.ogg',
  'ares/portal': 'portal-open.ogg',
  'ares/retreat': 'portal-pass.ogg',
  'ares/reverse': 'twins-brake.ogg',
  'ares/vent': 'thanatos-vent.ogg',
  'ares/whoosh': 'kit-whoosh.ogg',
  // Nuke
  'nuke/fly': 'nuke-fly.ogg',
  'nuke/boom': 'nuke-boom.ogg',
  'nuke/beep': 'mine-beep.ogg',
  'nuke/lock': 'twins-bounce.ogg',
  // Twins
  'twins/laser': 'twins-laser.ogg',
  'twins/plasma': 'twins-plasma.ogg',
  'twins/dash': 'twins-dash.ogg',
  'twins/lens': 'twins-lens.ogg',
  'twins/lens-pop': 'twins-lens.ogg',
  'twins/glint-orange': 'twins-glint-orange.ogg',
  'twins/glint-green': 'twins-glint-green.ogg',
  'twins/gatling': 'twins-gatling.ogg',
  'twins/gatling-start': 'twins-gatling-start.ogg',
  'twins/flame': 'twins-flame.ogg',
  'twins/charge': 'twins-charge.ogg',
  'twins/missile': 'twins-missile.ogg',
  'twins/launch': 'twins-missile.ogg',
  'twins/bounce': 'twins-bounce.ogg',
  'twins/box': 'twins-box.ogg',
  'twins/brake': 'twins-brake.ogg',
  'twins/skid': 'twins-brake.ogg',
  'twins/clash': 'twins-clash.ogg',
  'twins/shatter': 'twins-shatter.ogg',
  // Beams / Duo / Room
  'beam/charge': 'beam-charge.ogg',
  'beam/shadow': 'beam-charge.ogg',
  'beam/start': 'beam-start.ogg',
  'beam/end': 'beam-end.ogg',
  'duo/feed': 'duo-feed.ogg',
  'portal/open': 'portal-open.ogg',
  'portal/pass': 'portal-pass.ogg',
  'pulse/push': 'pulse-push.ogg',
  'holo/in': 'holo-in.ogg',
  'holo/break': 'holo-break.ogg',
  'draedon/talk': 'draedon-talk.ogg',
  'draedon/talk2': 'draedon-talk2.ogg',
  'draedon/talk3': 'draedon-talk3.ogg',
  // Kit
  'kit/tick': 'kit-tick.ogg',
  'kit/snap': 'kit-snap.ogg',
  'kit/whoosh': 'kit-whoosh.ogg',
  // Non-sfx events
  'impact/hit': 'hit.ogg',
  'impact/hit-closed': 'hit-closed.ogg',
  'impact/hurt': 'hurt.ogg',
  'impact/shield': 'shield.ogg',
  'impact/bat': 'bat.ogg',
  'impact/boom': 'boom.ogg',
  'flash': 'flash.ogg',
  'title': 'title.ogg',
  'music/dead': 'dead.ogg',
};

/** Fallback clip when an unknown 'family/name' arrives. */
export const FAMILY_DEFAULT: Record<string, string> = {
  thanatos: 'thanatos-laser.ogg',
  ares: 'ares-laser.ogg',
  twins: 'twins-laser.ogg',
  mine: 'mine-boom.ogg',
  nuke: 'nuke-boom.ogg',
  beam: 'beam-start.ogg',
  duo: 'duo-feed.ogg',
  portal: 'portal-pass.ogg',
  pulse: 'pulse-push.ogg',
  holo: 'holo-in.ogg',
  draedon: 'draedon-talk.ogg',
  kit: 'kit-tick.ogg',
  impact: 'hit.ogg',
  ui: 'title.ogg',
  music: 'dead.ogg',
};

const FAMILY_GAIN: Record<string, number> = {
  thanatos: 0.72,
  ares: 0.72,
  twins: 0.68,
  mine: 0.64,
  nuke: 0.90,
  beam: 0.78,
  duo: 0.72,
  portal: 0.66,
  pulse: 0.70,
  holo: 0.62,
  draedon: 0.68,
  kit: 0.56,
  impact: 0.88,
  ui: 0.55,
  music: 0.85,
};

/** Events that keep exact pitch so gameplay cues remain unmistakable. */
const FIXED_PITCH = new Set(['twins/glint-orange', 'twins/glint-green', 'title', 'music/dead', 'kit/tick']);
/** Events that trigger a short sidechain duck pulse on the music bed. */
const DUCK_EVENTS: Record<string, [number, number]> = {
  'impact/bat': [0.34, 0.40],
  'impact/boom': [0.42, 0.34],
  'nuke/boom': [0.30, 0.48],
  'beam/start': [0.46, 0.36],
  'duo/feed': [0.52, 0.30],
};

interface Voice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode | null;
  name: string;
  dead: boolean;
}

const warned = new Set<string>();
const buffers = new Map<string, AudioBuffer>();
const inflight = new Map<string, Promise<AudioBuffer | null>>();
let voices: Voice[] = [];
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let comp: DynamicsCompressorNode | null = null;
const famGains = new Map<string, GainNode>();
let isOpen = false;
let musicSeeded = false;
let lastTrack = '';
let talkIdx = 0;

function familyOf(name: string): string {
  const i = name.indexOf('/');
  return i > 0 ? name.slice(0, i) : (name === 'title' ? 'ui' : 'impact');
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function resolveName(name: string): { file: string; family: string; fallback: boolean } | null {
  const fam = familyOf(name);
  const direct = MAP[name];
  if (direct) return { file: direct, family: fam, fallback: false };
  const fb = FAMILY_DEFAULT[fam];
  if (fb) return { file: fb, family: fam, fallback: true };
  return null;
}

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const AC: (typeof AudioContext) | undefined = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.72;
    if (ctx.createDynamicsCompressor) {
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      comp.connect(master);
    }
    master.connect(ctx.destination);
    return ctx;
  } catch {
    ctx = null;
    master = null;
    comp = null;
    return null;
  }
}

function famBus(c: AudioContext, family: string): AudioNode {
  let g = famGains.get(family);
  if (!g) {
    g = c.createGain();
    g.gain.value = FAMILY_GAIN[family] ?? 0.68;
    g.connect(comp || master || c.destination);
    famGains.set(family, g);
  }
  return g;
}

let _m4a: boolean | null = null;
function audioUrl(u: string): string {
  const n = typeof window !== 'undefined' ? (window as any).NEU : null;
  if (n && typeof n.audioUrl === 'function') return n.audioUrl(u);
  if (_m4a === null) { try { const a = document.createElement('audio'); _m4a = !!a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"') === '' && a.canPlayType('audio/mp4; codecs="mp4a.40.2"') !== ''; } catch { _m4a = false; } }
  return _m4a && /\.ogg(?=$|[?#])/i.test(u) ? u.replace(/\.ogg(?=$|[?#])/i, '.m4a') : u;
}

function loadFile(file: string): Promise<AudioBuffer | null> {
  const cached = buffers.get(file);
  if (cached) return Promise.resolve(cached);
  const pending = inflight.get(file);
  if (pending) return pending;
  if (typeof fetch === 'undefined') return Promise.resolve(null);
  const p = fetch(audioUrl(BASE + file))
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((ab) => {
      if (!ab || !isOpen) return null;
      const c = ensureCtx();
      if (!c) return null;
      return c.decodeAudioData(ab).then((buf) => {
        if (isOpen) buffers.set(file, buf);
        return buf;
      });
    })
    .catch(() => null)
    .finally(() => { inflight.delete(file); });
  inflight.set(file, p);
  return p;
}

function channelGain(NEU: any, channel: 'sfx' | 'ui'): number {
  const st = NEU?.settings;
  if (!st) return 1;
  if (st.muted) return 0;
  if (typeof st.gain === 'function') return Math.max(0, Math.min(1, st.gain(channel)));
  return 1;
}

function dropVoice(v: Voice): void {
  if (v.dead) return;
  v.dead = true;
  try { v.src.stop(); } catch { /* already ended */ }
  try { v.src.disconnect(); } catch { /* noop */ }
  try { v.gain.disconnect(); } catch { /* noop */ }
  try { v.pan?.disconnect(); } catch { /* noop */ }
}

function reapVoices(): void {
  if (voices.some((v) => v.dead)) voices = voices.filter((v) => !v.dead);
}

function enforceCaps(name: string): void {
  reapVoices();
  let same = 0;
  for (const v of voices) if (v.name === name) same++;
  while (same >= MAX_PER_NAME) {
    const idx = voices.findIndex((v) => v.name === name);
    if (idx < 0) break;
    dropVoice(voices[idx]);
    voices.splice(idx, 1);
    same--;
  }
  while (voices.length >= MAX_VOICES) {
    const old = voices.shift();
    if (old) dropVoice(old);
  }
}

function sidechain(NEU: any, floor: number, secs: number): void {
  const m = NEU?.music;
  const g: GainNode | null | undefined = m?._d?.();
  if (!g || !g.gain) return;
  const p = g.gain;
  const now = m.ctx?.currentTime ?? ctx?.currentTime ?? 0;
  const rest = m.ducked ? 0.34 : 1;
  try {
    p.cancelScheduledValues(now);
    p.setValueAtTime(Math.min(floor, rest), now);
    p.linearRampToValueAtTime(rest, now + secs);
  } catch { /* partial AudioParam stub */ }
}

function mechZ(s: Sim, family: string): number {
  if (family === 'thanatos' || family === 'ares') return s.mechs[family]?.z ?? 0;
  if (family === 'twins') return Math.min(s.mechs.artemis?.z ?? 0, s.mechs.apollo?.z ?? 0);
  if (family === 'draedon') return s.mechs.draedon?.z ?? 0;
  if (s.cur?.who?.length) {
    let best = 99;
    for (const id of s.cur.who) best = Math.min(best, s.mechs[id as MechId]?.z ?? 0);
    return best < 99 ? best : 0;
  }
  return 0;
}

function playBuffer(NEU: any, name: string, family: string, file: string, buf: AudioBuffer, gainMul: number, rate: number, panVal: number, channel: 'sfx' | 'ui'): void {
  if (!isOpen) return;
  const c = ensureCtx();
  if (!c) return;
  const cg = channelGain(NEU, channel);
  if (cg <= 0) return;

  enforceCaps(name);

  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = clamp(rate, 0.5, 2.0);

  const g = c.createGain();
  g.gain.value = clamp(gainMul * cg, 0, 1.4);

  let pan: StereoPannerNode | null = null;
  if (typeof c.createStereoPanner === 'function') {
    pan = c.createStereoPanner();
    pan.pan.value = clamp(panVal, -0.85, 0.85);
    src.connect(g);
    g.connect(pan);
    pan.connect(famBus(c, family));
  } else {
    src.connect(g);
    g.connect(famBus(c, family));
  }

  const v: Voice = { src, gain: g, pan, name, dead: false };
  voices.push(v);
  src.onended = () => {
    v.dead = true;
    try { src.disconnect(); } catch { /* noop */ }
    try { g.disconnect(); } catch { /* noop */ }
    try { pan?.disconnect(); } catch { /* noop */ }
    reapVoices();
  };
  try {
    src.start(0);
  } catch {
    dropVoice(v);
    reapVoices();
  }
  // Suppress unused warning if tooling inspects file
  void file;
}

function playMapped(NEU: any, name: string, e: Ev, s: Sim, gainMul = 1, rateOverride?: number, channel: 'sfx' | 'ui' = 'sfx'): void {
  const dc = DUCK_EVENTS[name];
  if (dc) sidechain(NEU, dc[0], dc[1]);

  let key = name;
  if (name === 'draedon/talk') {
    const pick = talkIdx++ % 3;
    key = pick === 0 ? 'draedon/talk' : pick === 1 ? 'draedon/talk2' : 'draedon/talk3';
  }
  const r = resolveName(key);
  if (!r) {
    if (!warned.has(name)) {
      warned.add(name);
      if (typeof console !== 'undefined' && console.warn) console.warn('[exo/audio] unmapped sfx:', name);
    }
    return;
  }
  if (r.fallback && !warned.has(name)) {
    warned.add(name);
    if (typeof console !== 'undefined' && console.warn) console.warn('[exo/audio] unknown sfx:', name, '-> fallback', r.file);
  }

  const cg = channelGain(NEU, channel);
  if (cg <= 0) return;

  const z = mechZ(s, r.family);
  const distDuck = 1 / (1 + Math.max(0, z) * 0.35);
  const pan = clamp(((e.x || W / 2) / W) * 2 - 1, -0.85, 0.85);
  const jitter = FIXED_PITCH.has(name) ? 1 : 0.96 + Math.random() * 0.08;
  const rate = (rateOverride ?? 1) * jitter;
  const vol = gainMul * distDuck;

  const buf = buffers.get(r.file);
  if (buf) {
    playBuffer(NEU, name, r.family, r.file, buf, vol, rate, pan, channel);
    return;
  }
  void loadFile(r.file).then((loaded) => {
    if (loaded && isOpen) playBuffer(NEU, name, r.family, r.file, loaded, vol, rate, pan, channel);
  });
}

/* ── music: derive act 0..7 + interlude from the site's own composed exo track ── */
function pat(str: string): (number | null)[] {
  const out: (number | null)[] = [];
  for (let i = 0; i < str.length; i++) {
    const ch = str.charAt(i);
    out.push(ch === '.' ? null : parseInt(ch, 16));
  }
  return out;
}
function pat0(str: string): (string | null)[] {
  const out: (string | null)[] = [];
  for (let i = 0; i < str.length; i++) {
    const ch = str.charAt(i);
    out.push(ch === '.' ? null : ch);
  }
  return out;
}

function seedMusicTracks(NEU: any): void {
  if (musicSeeded) return;
  const tracks = NEU?.music?.tracks;
  const base = tracks?.exo;
  if (!tracks || !base) return;
  musicSeeded = true;

  const PHDM = [0, 1, 4, 5, 7, 8, 10];
  const clone = (o: Record<string, any>) => ({ ...base, ...o });

  // Interlude / Act 0: quiet hangar hum — no lead, no drums, `boss` omitted so intensity stays low.
  const quiet = {
    bpm: 118, root: 43, chords: [0, 0, 5, 4], base: 0.20,
    pad: { ...base.pad, gain: 0.022 },
    bass: { ...base.bass, gain: 0.055, pat: pat('0.......0.......'), pat8: pat('0.......5...4...') },
    lead: null, perc: null,
  };
  tracks['exo.0'] = quiet;
  tracks['exo.interlude'] = quiet;

  // Acts 1..7 climb in tempo, key, and intensity. Act 7 gets its own PHDM peak.
  const acts: Record<number, Record<string, any>> = {
    1: { bpm: 148, root: 43, base: 0.50,
         lead: { ...base.lead, gain: 0.032, pat: pat('7...4...2...4...'), pat8: pat('7...4...9...7...') },
         perc: { gain: 0.068, pat: pat0('k...h...s...h...'), pat8: pat0('k...h.k.s...h.h.') } },
    2: { bpm: 154, root: 45, base: 0.64,
         lead: { ...base.lead, gain: 0.036, pat: pat('7.4.2.4.7...4...'), pat8: pat('7.4.2.4.9.7.4.2.') },
         perc: { gain: 0.080, pat: pat0('k.h.s.h.k.h.s.h.'), pat8: pat0('k.hks.h.k.h.s.hh') } },
    3: { bpm: 162, root: 46, base: 0.78,
         lead: base.lead,
         perc: { gain: 0.092, pat: pat0('k.hks.hkk.hks.hh'), pat8: pat0('khhkshhkkhskshhh') } },
    4: { bpm: 168, root: 48, base: 0.88,
         bass: { ...base.bass, gain: 0.092, pat: pat('00.00.0.00.00.0.'), pat8: pat('00.03.3.00.05.4.') },
         perc: { gain: 0.098, pat: pat0('khhks.hkkhhks.hh'), pat8: pat0('khhkshhkkhskshhh') } },
    5: { bpm: 170, root: 48, base: 0.82,
         lead: { ...base.lead, gain: 0.038, pat: pat('7.4.9.7.4.2.4.7.'), pat8: pat('7.4.b.9.7.4.5.4.') },
         perc: { gain: 0.094, pat: pat0('k.hks.hkkhhks.hh'), pat8: pat0('khhkshhkkhskshhh') } },
    6: { bpm: 176, root: 50, base: 0.94,
         bass: { ...base.bass, gain: 0.095, pat: pat('000.000.33.32.2.'), pat8: pat('000.440.55.54.3.') },
         lead: { ...base.lead, gain: 0.044, pat: pat('7.4.2.4.b.9.7.4.'), pat8: pat('7.9.b.d.e.d.b.9.') },
         perc: { gain: 0.104, pat: pat0('khhkshhkkhhkshhh'), pat8: pat0('kkhkshhkkhskshsh') } },
    7: { bpm: 184, root: 51, scale: PHDM, chords: [0, 1, 0, 4, 0, 1, 5, 4], base: 1.0,
         pad: { ...base.pad, gain: 0.024 },
         bass: { ...base.bass, gain: 0.102, pat: pat('0000110044442200'), pat8: pat('0000334455554422') },
         lead: { ...base.lead, gain: 0.048, pat: pat('0.4.7.9.b.d.b.7.'), pat8: pat('0.4.7.b.e.d.b.9.') },
         perc: { gain: 0.112, pat: pat0('kshkshskkshkshsh'), pat8: pat0('kkhkshskkkhkshhh') } },
  };
  for (let n = 1; n <= 7; n++) tracks['exo.' + n] = clone(acts[n]);
}

function setMusicPhase(NEU: any, key: number | 'interlude'): void {
  const m = NEU?.music;
  if (!m) return;
  seedMusicTracks(NEU);
  const id = key === 'interlude' ? 'interlude' : String(clamp(0, 7, Math.round(key)));
  if (lastTrack === id) return;
  lastTrack = id;
  if (id === 'interlude' && typeof m.play === 'function') {
    m.bossPhase?.('exo', 'interlude');
    return;
  }
  m.bossPhase?.('exo', Number(id));
}

export function openAudio(NEU?: any): void {
  isOpen = true;
  lastTrack = '';
  if (NEU) {
    seedMusicTracks(NEU);
    (NEU as Record<string, any>).exoAudio = API;
  }
  ensureCtx();
  // Lazy background preload of unique files once fight opens
  const seen = new Set<string>();
  for (const file of Object.values(MAP)) {
    if (seen.has(file)) continue;
    seen.add(file);
    void loadFile(file);
  }
}

export function closeAudio(): void {
  isOpen = false;
  lastTrack = '';
  for (const v of voices) dropVoice(v);
  voices = [];
  inflight.clear();
  buffers.clear();
  for (const g of famGains.values()) {
    try { g.disconnect(); } catch { /* noop */ }
  }
  famGains.clear();
  try { comp?.disconnect(); } catch { /* noop */ }
  try { master?.disconnect(); } catch { /* noop */ }
  comp = null;
  master = null;
  if (ctx) {
    const old = ctx;
    ctx = null;
    try { old.close().catch(() => {}); } catch { /* noop */ }
  }
}

export function audioStats(): { open: boolean; voices: number; cached: number; ctxState: string } {
  reapVoices();
  return {
    open: isOpen,
    voices: voices.length,
    cached: buffers.size,
    ctxState: ctx ? ctx.state : 'closed',
  };
}

export const API = {
  open: openAudio,
  close: closeAudio,
  stats: audioStats,
  resolve: resolveName,
  map: MAP,
};

export function playEv(NEU: any, e: Ev, s: Sim): void {
  if (!isOpen) openAudio(NEU);
  if (NEU && !NEU.exoAudio) NEU.exoAudio = API;

  // Keep music synced with interlude drop-outs (act 5 intro) and return to active act
  if (e.k === 'music') {
    if (e.s === 'act') {
      if (s.act === 5 && s.phase === 'intro') setMusicPhase(NEU, 'interlude');
      else setMusicPhase(NEU, e.n || s.act || 1);
    } else if (e.s === 'dead') {
      lastTrack = '';
      NEU.music?.bossPhase?.('exo', -1);
      playMapped(NEU, 'music/dead', e, s, 1.0, 1.0, 'sfx');
    } else if (e.s === 'interlude') {
      setMusicPhase(NEU, 'interlude');
    }
    return;
  }

  if (e.k === 'say' && s.act === 5 && s.phase === 'intro') {
    setMusicPhase(NEU, 'interlude');
    playMapped(NEU, 'draedon/talk', e, s, 0.72, 1.0, 'sfx');
    return;
  }
  if (e.k === 'cue' && s.act > 0 && lastTrack === 'interlude') {
    setMusicPhase(NEU, s.act);
    return;
  }

  if (e.k === 'sfx') {
    playMapped(NEU, e.s, e, s, clamp(e.n || 1, 0.1, 1.5), undefined, e.s === 'kit/tick' ? 'ui' : 'sfx');
    return;
  }

  if (e.k === 'impact') {
    NEU.juice?.hit?.(e.s === 'hurt' ? 'large' : e.n > 1.4 ? 'large' : 'small');
    if (e.s === 'hurt') {
      NEU.music?.muffle?.(0.2);
      playMapped(NEU, 'impact/hurt', e, s, 1.0);
    } else if (e.s === 'shield') {
      playMapped(NEU, 'impact/shield', e, s, 0.9);
    } else if (e.s === 'bat') {
      playMapped(NEU, 'impact/bat', e, s, 1.15);
    } else if (e.s === 'boom') {
      playMapped(NEU, 'impact/boom', e, s, clamp(e.n || 1, 0.6, 1.3));
    } else {
      // Blade on steel: pitch rises with hit weight n
      const pitch = 0.82 + clamp(e.n || 0.5, 0, 1.5) * 0.28;
      playMapped(NEU, 'impact/hit', e, s, clamp(0.45 + (e.n || 0.5) * 0.4, 0.35, 1.0), pitch);
    }
    return;
  }

  if (e.k === 'flash') {
    if ((e.n || 0) >= 0.4) playMapped(NEU, 'flash', e, s, clamp((e.n || 0.4) * 0.38, 0.15, 0.45));
    return;
  }

  if (e.k === 'title') {
    playMapped(NEU, 'title', e, s, 0.72, 1.0, 'ui');
  }
}
