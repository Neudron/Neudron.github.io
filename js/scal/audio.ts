/* Sound from Supreme Calamitas fight events: real Calamity & Infernum clips normalised to a 4-tier loudness hierarchy.
   Lazy AudioContext, decode once (smallest files first), per-name floor (55..90 ms), -3 dB volley step-down in 300 ms,
   voice caps (3/name, 24 total) into a bus compressor, stereo pan from box, ±3% pitch scatter, beam body loop with 12 s / pause / close guards, music ducking. */
import type { Box, Ev } from './gfx/types.ts';

const BASE = 'audio/act4/scal/';
const MAX_PER_NAME = 3;
const MAX_VOICES = 24;
const VOLLEY_WINDOW = 0.30;
const BEAM_MAX_SEC = 12;
const BEAM_FADE_SEC = 0.20;

export const BEAM_LOOP_FILE = 'beam-loop.ogg';

/** Every Ev maps to 1..3 files in audio/act4/scal/; multi-entry lists rotate per call. */
export const FILES: Record<Ev, readonly string[]> = {
  // Great beats (-14 LUFS)
  wake: ['wake.ogg'],
  phase: ['phase.ogg'],
  brosSpawn: ['bros-spawn.ogg'],
  wormSpawn: ['worm-spawn.ogg'],
  desperation: ['desperation.ogg'],
  win: ['win.ogg'],
  // Lifecycle / player / impacts
  intro: ['intro.ogg'],
  break: ['break.ogg'],
  breakBeat: ['break-beat.ogg'],
  death: ['death.ogg'],
  hurt: ['hurt.ogg'],
  hit: ['hit-1.ogg', 'hit-2.ogg'],
  crit: ['crit.ogg'],
  graze: ['graze.ogg'],
  // Shots & projectiles
  cast: ['cast.ogg'],
  shoot: ['shoot-1.ogg', 'shoot-2.ogg', 'shoot-3.ogg'],
  hellblast: ['hellblast.ogg'],
  fireblast: ['fireblast.ogg'],
  gigablast: ['gigablast.ogg'],
  fireBurst: ['fire-burst.ogg'],
  gigaBurst: ['giga-burst.ogg'],
  bombArm: ['bomb-arm.ogg'],
  bombBurst: ['bomb-burst-1.ogg', 'bomb-burst-2.ogg'],
  arrow: ['arrow.ogg'],
  // Beams, rays, bolts, pillars, rends, slashes
  beamCharge: ['beam-charge.ogg'],
  beamFire: ['beam-fire.ogg'],
  beamEnd: ['beam-end.ogg'],
  rayWarn: ['ray-warn.ogg'],
  rayFire: ['ray-fire.ogg'],
  boltWarn: ['bolt-warn.ogg'],
  boltStrike: ['bolt-strike-1.ogg', 'bolt-strike-2.ogg'],
  pillarWarn: ['pillar-warn.ogg'],
  pillarRise: ['pillar-rise.ogg'],
  rendWarn: ['rend-warn.ogg'],
  rendCut: ['rend-cut.ogg'],
  slash: ['player-slash.ogg'],
  // Movement, hexes, box, shield
  teleOut: ['tele-out.ogg'],
  teleIn: ['tele-in.ogg'],
  dashWind: ['dash-wind.ogg'],
  dashGo: ['dash-go-1.ogg', 'dash-go-2.ogg'],
  hexSet: ['hex-set.ogg'],
  hexClose: ['hex-close.ogg'],
  boxClose: ['box-close.ogg'],
  boxOpen: ['box-open.ogg'],
  shieldUp: ['shield-up.ogg'],
  shieldHit: ['shield-hit-1.ogg', 'shield-hit-2.ogg', 'shield-hit-3.ogg'],
  shieldDown: ['shield-down.ogg'],
  // Cast: worm, hearts, brothers, seekers
  wormDash: ['worm-dash.ogg'],
  wormDie: ['worm-die.ogg'],
  heartDie: ['heart-die.ogg'],
  broHit: ['bro-hit-1.ogg', 'bro-hit-2.ogg'],
  broDie: ['bro-die-1.ogg', 'bro-die-2.ogg'],
  broPunch: ['bro-punch.ogg'],
  broSlash: ['bro-slash.ogg'],
  seekSpawn: ['seek-spawn.ogg'],
  seekShoot: ['seek-shoot-1.ogg', 'seek-shoot-2.ogg'],
  seekDie: ['seek-die.ogg'],
  // Demon, souls, lava, bones, gravity, eye, darken, player soul
  demonSpawn: ['demon-spawn.ogg'],
  demonCharge: ['demon-charge.ogg'],
  soulsLoose: ['souls-loose.ogg'],
  lavaWarn: ['lava-warn.ogg'],
  lavaRise: ['lava-rise.ogg'],
  boneWarn: ['bone-warn.ogg'],
  boneGo: ['bone-go.ogg'],
  gravity: ['gravity.ogg'],
  eyeOpen: ['eye-open.ogg'],
  eyeFire: ['eye-fire.ogg'],
  darken: ['darken.ogg'],
  soulFire: ['soul-fire.ogg'],
  soulBeam: ['soul-beam.ogg'],
};

/** Smallest files first so rapid combat cues are ready immediately while big beats finish decoding. */
const LOAD_ORDER: readonly string[] = [
  'shield-hit-2.ogg', 'shield-hit-1.ogg', 'shield-hit-3.ogg', 'graze.ogg', 'hit-1.ogg', 'hit-2.ogg',
  'break-beat.ogg', 'soul-fire.ogg', 'shoot-1.ogg', 'shoot-2.ogg', 'shoot-3.ogg', 'arrow.ogg',
  'seek-shoot-1.ogg', 'seek-shoot-2.ogg', 'bro-hit-1.ogg', 'hex-close.ogg', 'fireblast.ogg', 'bro-hit-2.ogg',
  'player-slash.ogg', 'hurt.ogg', 'tele-in.ogg', 'bone-warn.ogg', 'crit.ogg', 'bone-go.ogg', 'dash-wind.ogg',
  'hellblast.ogg', 'tele-out.ogg', 'lava-warn.ogg', 'bro-slash.ogg', 'seek-die.ogg', 'ray-warn.ogg',
  'eye-open.ogg', 'bolt-warn.ogg', 'shield-up.ogg', 'rend-warn.ogg', 'pillar-warn.ogg', 'heart-die.ogg',
  'gravity.ogg', 'bro-punch.ogg', 'bomb-arm.ogg', 'pillar-rise.ogg', 'hex-set.ogg', 'dash-go-2.ogg',
  'fire-burst.ogg', 'eye-fire.ogg', 'beam-end.ogg', 'demon-spawn.ogg', 'box-open.ogg', 'worm-dash.ogg',
  'shield-down.ogg', 'souls-loose.ogg', 'dash-go-1.ogg', 'cast.ogg', 'seek-spawn.ogg', 'bomb-burst-1.ogg',
  'bomb-burst-2.ogg', 'box-close.ogg', 'ray-fire.ogg', 'darken.ogg', 'gigablast.ogg', 'rend-cut.ogg',
  'soul-beam.ogg', 'bro-die-1.ogg', 'bro-die-2.ogg', 'giga-burst.ogg', 'bolt-strike-2.ogg', 'lava-rise.ogg',
  'beam-charge.ogg', 'demon-charge.ogg', 'bolt-strike-1.ogg', 'beam-fire.ogg', 'break.ogg', BEAM_LOOP_FILE,
  'phase.ogg', 'intro.ogg', 'win.ogg', 'death.ogg', 'worm-die.ogg', 'wake.ogg', 'worm-spawn.ogg',
  'desperation.ogg', 'bros-spawn.ogg',
];

/** Per-name minimum interval in seconds (55..90 ms); default 70 ms. */
const FLOOR_SEC: Partial<Record<Ev, number>> = {
  shoot: 0.055, graze: 0.055, hit: 0.055, soulFire: 0.055, breakBeat: 0.055, seekShoot: 0.06, arrow: 0.06,
  fireBurst: 0.085, gigaBurst: 0.09, bombBurst: 0.085, boltStrike: 0.085, pillarRise: 0.085,
  beamFire: 0.09, rayFire: 0.085, wake: 0.09, phase: 0.09, brosSpawn: 0.09, wormSpawn: 0.09, desperation: 0.09, win: 0.09,
};

/** Music sidechain ducking on the great beats and big hits: [floor, durationSec]. */
const DUCK: Partial<Record<Ev, readonly [number, number]>> = {
  wake: [0.30, 1.4],
  phase: [0.35, 1.2],
  brosSpawn: [0.28, 1.5],
  wormSpawn: [0.32, 1.3],
  desperation: [0.22, 1.6],
  win: [0.20, 1.5],
  death: [0.25, 1.2],
  break: [0.50, 0.7],
  beamFire: [0.52, 0.6],
};

interface Voice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode | null;
  name: string;
  dead: boolean;
}

interface BeamLoop {
  src: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode | null;
  timer: ReturnType<typeof setTimeout> | null;
  stopping: boolean;
}

let ctx: AudioContext | null = null;
let bus: AudioNode | null = null;
let master: GainNode | null = null;
let comp: DynamicsCompressorNode | null = null;
let loaded = false;
let visBound = false;

const bufs = new Map<string, AudioBuffer>();
const lastAt = new Map<string, number>();
const volley = new Map<string, number>();
const rotIdx = new Map<string, number>();
let voices: Voice[] = [];
let beam: BeamLoop | null = null;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function sfxGain(NEU: any): number {
  const st = NEU?.settings;
  if (!st) return 1;
  if (st.muted) return 0;
  return typeof st.gain === 'function' ? clamp(st.gain('sfx'), 0, 1) : 1;
}

function panFor(x: number, box?: Box): number {
  if (box && box.w > 0) return clamp(((x - (box.x + box.w * 0.5)) / (box.w * 0.5)) * 0.65, -0.65, 0.65);
  return x ? clamp(((x - 640) / 640) * 0.65, -0.65, 0.65) : 0;
}

function onVisChange(): void {
  if (typeof document !== 'undefined' && document.hidden) stopBeamLoop(0);
}

let _m4a: boolean | null = null;
function audioUrl(u: string): string {
  const n = typeof window !== 'undefined' ? (window as any).NEU : null;
  if (n && typeof n.audioUrl === 'function') return n.audioUrl(u);
  if (_m4a === null) { try { const a = document.createElement('audio'); _m4a = !!a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"') === '' && a.canPlayType('audio/mp4; codecs="mp4a.40.2"') !== ''; } catch { _m4a = false; } }
  return _m4a && /\.ogg(?=$|[?#])/i.test(u) ? u.replace(/\.ogg(?=$|[?#])/i, '.m4a') : u;
}

function open(): AudioContext | null {
  if (ctx) {
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume().catch(() => {});
    return ctx;
  }
  const g = typeof window !== 'undefined' ? window : (globalThis as any);
  const AC: (typeof AudioContext) | undefined = g?.AudioContext || g?.webkitAudioContext;
  if (!AC || typeof fetch === 'undefined') return null;
  try {
    const c = ctx = new AC();
    master = c.createGain();
    master.gain.value = 0.85;
    if (typeof c.createDynamicsCompressor === 'function') {
      comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      comp.connect(master);
      bus = comp;
    } else {
      bus = master;
    }
    master.connect(c.destination);
    c.onstatechange = () => { if (c.state === 'suspended' || c.state === 'closed') stopBeamLoop(0); };
    if (!visBound && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisChange);
      visBound = true;
    }
    if (!loaded) {
      loaded = true;
      for (const file of LOAD_ORDER) {
        fetch(audioUrl(BASE + file))
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((ab) => (ab && ctx === c ? c.decodeAudioData(ab) : null))
          .then((b) => { if (b && ctx === c) bufs.set(file, b); })
          .catch(() => {});
      }
    }
    return c;
  } catch {
    ctx = bus = master = comp = null;
    return null;
  }
}

function duck(NEU: any, name: Ev): void {
  const d = DUCK[name], g = NEU?.music?._d?.();
  if (!d || !g?.gain) return;
  const now = NEU.music.ctx?.currentTime ?? ctx?.currentTime ?? 0;
  const rest = NEU.music.ducked ? 0.34 : 1;
  const floor = Math.min(d[0], rest);
  try {
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(floor, now);
    g.gain.setValueAtTime(floor, now + d[1] * 0.5);
    g.gain.linearRampToValueAtTime(rest, now + d[1]);
  } catch { /* stub AudioParam */ }
}

function dropVoice(v: Voice): void {
  if (v.dead) return;
  v.dead = true;
  try { v.src.stop(); } catch { /* ended */ }
  try { v.src.disconnect(); } catch { /* noop */ }
  try { v.gain.disconnect(); } catch { /* noop */ }
  try { v.pan?.disconnect(); } catch { /* noop */ }
}

function reap(): void {
  if (voices.some((v) => v.dead)) voices = voices.filter((v) => !v.dead);
}

function enforceCaps(name: string): void {
  reap();
  let same = 0;
  for (const v of voices) if (v.name === name) same++;
  for (const v of voices) {
    if (same < MAX_PER_NAME) break;
    if (v.name === name && !v.dead) { dropVoice(v); same--; }
  }
  reap();
  while (voices.length >= MAX_VOICES) {
    const old = voices.shift();
    if (old) dropVoice(old);
  }
}

function killBeam(b: BeamLoop): void {
  if (b.timer) { clearTimeout(b.timer); b.timer = null; }
  try { b.src.stop(); } catch { /* ended */ }
  try { b.src.disconnect(); } catch { /* noop */ }
  try { b.gain.disconnect(); } catch { /* noop */ }
  try { b.pan?.disconnect(); } catch { /* noop */ }
  if (beam === b) beam = null;
}

function stopBeamLoop(fadeSec: number): void {
  const b = beam;
  if (!b) return;
  if (b.timer) { clearTimeout(b.timer); b.timer = null; }
  if (fadeSec <= 0 || !ctx) { killBeam(b); return; }
  if (b.stopping) return;
  b.stopping = true;
  const now = ctx.currentTime;
  try {
    b.gain.gain.cancelScheduledValues(now);
    b.gain.gain.setValueAtTime(Math.max(0.0001, b.gain.gain.value), now);
    b.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    b.src.stop(now + fadeSec + 0.02);
  } catch {
    killBeam(b);
    return;
  }
  b.timer = setTimeout(() => killBeam(b), Math.ceil((fadeSec + 0.05) * 1000));
}

function startBeamLoop(c: AudioContext, vol: number, x: number, box?: Box): void {
  stopBeamLoop(0);
  const buf = bufs.get(BEAM_LOOP_FILE);
  if (!buf || !bus) return;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const g = c.createGain();
  const now = c.currentTime;
  g.gain.value = vol;
  try {
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.05);
    g.gain.setValueAtTime(vol, now + BEAM_MAX_SEC - BEAM_FADE_SEC);
    g.gain.linearRampToValueAtTime(0.0001, now + BEAM_MAX_SEC);
  } catch { /* stub AudioParam */ }

  let pan: StereoPannerNode | null = null;
  if (typeof c.createStereoPanner === 'function') {
    pan = c.createStereoPanner();
    pan.pan.value = panFor(x, box);
    src.connect(g);
    g.connect(pan);
    pan.connect(bus);
  } else {
    src.connect(g);
    g.connect(bus);
  }

  const b: BeamLoop = { src, gain: g, pan, timer: null, stopping: false };
  beam = b;
  src.onended = () => killBeam(b);
  b.timer = setTimeout(() => stopBeamLoop(BEAM_FADE_SEC), BEAM_MAX_SEC * 1000);
  try {
    src.start(0);
    src.stop(now + BEAM_MAX_SEC + 0.02);
  } catch {
    killBeam(b);
  }
}

export function scalSound(NEU: any, name: Ev, x: number, n: number, box?: Box): void {
  const c = open();
  if (name === 'hurt') NEU?.music?.muffle?.(0.25);
  duck(NEU, name);

  const vol = sfxGain(NEU);
  if (vol <= 0) { stopBeamLoop(0); return; }
  if (name === 'beamEnd') stopBeamLoop(BEAM_FADE_SEC);
  if (!c || !bus) return;

  const list = FILES[name];
  if (!list || list.length === 0) return;

  const now = c.currentTime;
  const prev = lastAt.get(name);
  const dt = prev === undefined ? 999 : now - prev;
  const floor = FLOOR_SEC[name] ?? 0.07;
  if (dt < floor) return;
  lastAt.set(name, now);

  // Volley repeats inside 300 ms step down 3 dB each
  const count = dt < VOLLEY_WINDOW ? Math.min(5, (volley.get(name) ?? 0) + 1) : 0;
  volley.set(name, count);
  const volleyGain = count > 0 ? Math.pow(10, (-3 * count) / 20) : 1;

  // Rotate variants (1, 2, 3)
  const idx = rotIdx.get(name) ?? 0;
  rotIdx.set(name, (idx + 1) % list.length);
  const file = list[idx];
  const buf = bufs.get(file);

  if (name === 'beamFire') startBeamLoop(c, vol, x, box);
  if (!buf) return;

  enforceCaps(name);

  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 0.97 + Math.random() * 0.06;

  const g = c.createGain();
  const scale = clamp(n > 0 ? Math.min(1.25, 0.75 + n * 0.25) : 1, 0.2, 1.25);
  g.gain.value = clamp(vol * scale * volleyGain, 0, 1.3);

  let pan: StereoPannerNode | null = null;
  if (typeof c.createStereoPanner === 'function') {
    pan = c.createStereoPanner();
    pan.pan.value = panFor(x, box);
    src.connect(g);
    g.connect(pan);
    pan.connect(bus);
  } else {
    src.connect(g);
    g.connect(bus);
  }

  const v: Voice = { src, gain: g, pan, name, dead: false };
  voices.push(v);
  src.onended = () => {
    v.dead = true;
    try { src.disconnect(); } catch { /* noop */ }
    try { g.disconnect(); } catch { /* noop */ }
    try { pan?.disconnect(); } catch { /* noop */ }
    reap();
  };
  try {
    src.start(0);
  } catch {
    dropVoice(v);
    reap();
  }
}

export function closeScalSound(): void {
  stopBeamLoop(0);
  for (const v of voices) dropVoice(v);
  voices = [];
  bufs.clear();
  lastAt.clear();
  volley.clear();
  rotIdx.clear();
  loaded = false;
  if (visBound && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
    document.removeEventListener('visibilitychange', onVisChange);
    visBound = false;
  }
  try { comp?.disconnect(); } catch { /* noop */ }
  try { master?.disconnect(); } catch { /* noop */ }
  comp = master = bus = null;
  if (ctx) {
    const old = ctx;
    ctx = null;
    try { old.onstatechange = null; } catch { /* noop */ }
    try { old.close().catch(() => {}); } catch { /* noop */ }
  }
}
