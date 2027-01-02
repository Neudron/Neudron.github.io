import { BREAKERS, C, DOOR, ROOMS, isDuct, mid, open, cellOf } from './map.ts';
/* Everything you hear in the dark. Recordings for what touches something, oscillators only for hums.
   Every sound has a place. The building does not want you here: it groans, runs over your head, whispers at your neck,
   and when the thing stands in front of you all of it stops. Sources: plans/dark-3d/research/sound-sources.md */
export interface Ear { x: number; z: number; yaw: number; }
export interface World { foe: { x: number; z: number; d: number; /** it still gives itself away */ hums: boolean }; /** nothing at all: it has you, or you are through */ hush: boolean; /** it is in front of you: the place holds its breath */ still: boolean; /** 0..1 */ dread: number; /** 0..1, it is coming and nothing holds it */ hunt: number; lamp: { lit: boolean; heat: number }; duct: boolean; /** the breakers, by number */ live: { x: number; z: number; on: boolean }[]; }
export const TAKES = { switch: 4, clunk: 2, step: 6, wire: 4, knock: 3, drip: 3, buzz: 1, creak: 2, breath: 2, glass: 2, dog: 3, whine: 1, whisper: 3, growl: 1, chant: 1 } as const;
export type Take = keyof typeof TAKES;

/* Real damp spots & pipe runs in the building so ambient building sounds always have an honest place (fear rule 9). */
const spot = (i: number, j: number): [number, number] => { const m = mid(i, j); return [m.x, m.z]; }, W0 = ROOMS.water, S0 = ROOMS.stacks;
const DRIPS = [spot(W0[0] + 3, W0[1] + 1), spot(W0[2] - 2, W0[1] + 3), spot(W0[0] + 5, W0[3] - 1), spot(20, 21), spot(27, 17), spot(33, 20), spot(14, 15), spot(23, 24), spot(4, 9)];
const PIPES = [spot(S0[0] + 4, 5), spot(18, 10), spot(25, 10), spot(27, 24), spot(16, 15), spot(W0[0] + 5, 24), spot(36, 13)];
const RELAY = { x: BREAKERS[3].x - C * 2, z: BREAKERS[3].z };

let _m4a: boolean | null = null;
function audioUrl(u: string): string {
  const n = typeof window !== 'undefined' ? (window as any).NEU : null;
  if (n && typeof n.audioUrl === 'function') return n.audioUrl(u);
  if (_m4a === null) { try { const a = document.createElement('audio'); _m4a = !!a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"') === '' && a.canPlayType('audio/mp4; codecs="mp4a.40.2"') !== ''; } catch { _m4a = false; } }
  return _m4a && /\.ogg(?=$|[?#])/i.test(u) ? u.replace(/\.ogg(?=$|[?#])/i, '.m4a') : u;
}

export function makeSound(volume: () => number) {
  const AC: any = window.AudioContext || (window as any).webkitAudioContext;
  const ctx: AudioContext = new AC(), takes: Partial<Record<Take, AudioBuffer[]>> = {}, lastTake: Record<string, number> = {}, turned = new Map<AudioBuffer, AudioBuffer>();
  const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } })();
  let here: Ear = { x: 0, z: 0, yaw: 0 }, unlocked = false;
  const gain = (v: number, to?: AudioNode | AudioParam) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to as AudioNode); return g; };
  const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.15; limit.connect(ctx.destination);
  const master = gain(0, limit), muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.connect(master);
  const room = ctx.createConvolver(), wet = gain(0.5, muffle); room.connect(wet);
  { const n = ctx.sampleRate * 1.9, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * i / n); d[i] = lp * Math.pow(1 - i / n, 3.2); } } room.buffer = b; }
  const to = (p: AudioParam, v: number, s = 0.08) => p.setTargetAtTime(v, ctx.currentTime, s);
  const place = (x: number, z: number, ref = 1.6, y = 1.2) => { const p = ctx.createPanner(); p.panningModel = coarse ? 'equalpower' : 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.3; p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; return p; };
  const loaded = Promise.all((Object.keys(TAKES) as Take[]).map(async (k) => {
    takes[k] = (await Promise.all(Array.from({ length: TAKES[k] }, (_, i) => fetch(audioUrl(`/audio/dark/${k}${i + 1}.ogg`)).then((r) => { if (!r.ok) throw new Error(r.url); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch((e) => { console.warn('dark: no sound', e.message); return null; })))).filter(Boolean) as AudioBuffer[];
  }));
  const flip = (b: AudioBuffer) => { let r = turned.get(b); if (!r) { r = ctx.createBuffer(1, b.length, b.sampleRate); r.getChannelData(0).set(Float32Array.from(b.getChannelData(0)).reverse()); turned.set(b, r); } return r; };
  /** one recording, somewhere (or in your own hands when x is left out). Never the same take twice running. */
  function play(k: Take, o: { x?: number; z?: number; /** m over the floor */ y?: number; v?: number; rate?: number; wet?: number; at?: number; /** s, a piece of it from anywhere in the take */ len?: number; /** Hz, through walls */ low?: number; /** end first */ back?: boolean } = {}) {
    const t = takes[k]; if (!t || !t.length) return;
    let n = Math.floor(Math.random() * t.length); if (t.length > 1 && n === lastTake[k]) n = (n + 1) % t.length; lastTake[k] = n;
    const s = ctx.createBufferSource(), g = gain(o.v ?? 1); s.buffer = o.back ? flip(t[n]) : t[n]; s.playbackRate.value = (o.rate ?? 1) * (0.95 + Math.random() * 0.1); s.connect(g);
    /* a head is in the way of what is behind it: duller at your back, so two speakers can tell you to turn round */
    const back = o.x !== undefined && -Math.sin(here.yaw) * (o.x - here.x) - Math.cos(here.yaw) * (o.z! - here.z) < -0.5, dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = o.low ?? (back ? 3600 : 20000); g.connect(dull);
    const out: AudioNode = o.x === undefined ? dull : dull.connect(place(o.x, o.z!, 1.6, o.y)); out.connect(muffle); const send = gain(o.wet ?? 0.5, room); out.connect(send);
    s.onended = () => { g.disconnect(); dull.disconnect(); out.disconnect(); send.disconnect(); };
    const t0 = ctx.currentTime + (o.at ?? 0), v = o.v ?? 1, d = s.buffer!.duration;
    if (o.len && o.len < d) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.03); g.gain.setValueAtTime(v, t0 + o.len * 0.5); g.gain.linearRampToValueAtTime(0, t0 + o.len); s.start(t0, Math.random() * (d - o.len), o.len + 0.05); } else s.start(t0);
  }
  /* hums */
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); { const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = (b + (Math.random() * 2 - 1) * 0.03) * 0.995; d[i] = b * 3; } let top = 0; for (const x of d) top = Math.max(top, Math.abs(x)); for (let i = 0; i < d.length; i++) d[i] *= 0.5 / top; for (let i = 0; i < 4000; i++) d[i] = d[i] * i / 4000 + d[d.length - 4000 + i] * (1 - i / 4000); }
  const loop = (b: AudioBuffer, out: AudioNode, rate = 1, end = b.duration) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = end; s.playbackRate.value = rate; s.connect(out); s.start(); return s; };
  const bed = gain(0, muffle); loop(noise, bed, 0.7, 4 - 4000 / ctx.sampleRate);
  /* the building itself, under everything: felt more than heard */
  const deep = ctx.createBiquadFilter(), rumble = gain(0, deep); deep.type = 'lowpass'; deep.frequency.value = 105; deep.connect(muffle); loop(noise, rumble, 0.42, 4 - 4000 / ctx.sampleRate);
  const droneAt = place(0, 0, 2.2), low = ctx.createBiquadFilter(), drone = gain(0, low); low.type = 'lowpass'; low.frequency.value = 170; low.connect(droneAt); droneAt.connect(muffle); droneAt.connect(gain(0.3, room));
  for (const f of [41, 43.3, 82.7]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(f > 80 ? gain(0.3, drone) : drone); o.start(); }
  /* what the walls sing: three notes that do not belong together, and air that wants out. All of it rises with the dread */
  const hate = gain(0, muffle), hateLow = ctx.createBiquadFilter(), whine = gain(0, hate), wind = ctx.createBiquadFilter(), blow = gain(0, muffle); hateLow.type = 'lowpass'; hateLow.frequency.value = 190; hateLow.Q.value = 3; hateLow.connect(hate); hate.connect(gain(0.35, room));
  for (const [f, v] of [[36.7, 0.5], [38.1, 0.5], [51.9, 0.35], [73.1, 0.22]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(gain(v, hateLow)); o.start(); }
  const bend: OscillatorNode[] = []; for (const f of [622, 659, 933]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(gain(0.05, whine)); o.start(); bend.push(o); }
  /* it throbs: too slow to hear, fast enough to feel */
  const throb = ctx.createOscillator(), throbs = gain(0, hate.gain); throb.frequency.value = 5.3; throb.connect(throbs); throb.start();
  /* a man singing two notes at once, at half speed and a little under it: the building does this, all the time, far down */
  const choir = gain(0, muffle), choirLow = ctx.createBiquadFilter(); choirLow.type = 'lowpass'; choirLow.frequency.value = 620; choirLow.connect(choir); choir.connect(gain(0.6, room));
  /* what you hear when it runs: five strings that climb as it gets closer, and are cut off when the light has it */
  const chase = gain(0, muffle), shiver = gain(0.6, chase), band = ctx.createBiquadFilter(), bow = ctx.createOscillator(), bows = gain(0.4, shiver.gain), strings: OscillatorNode[] = []; band.type = 'bandpass'; band.Q.value = 1.1; band.frequency.value = 900; band.connect(shiver); chase.connect(gain(0.4, room)); bow.frequency.value = 10.5; bow.connect(bows); bow.start();
  for (const f of [207, 219.5, 311, 329, 466]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(gain(0.2, band)); o.start(); strings.push(o); }
  wind.type = 'bandpass'; wind.frequency.value = 420; wind.Q.value = 5; wind.connect(blow); loop(noise, wind, 2.2, 4 - 4000 / ctx.sampleRate);
  let first = true, next = 5, gasp = 0, turn = 0;
  const off = (a: number, d: number) => ({ x: here.x - Math.sin(here.yaw + a) * d, z: here.z - Math.cos(here.yaw + a) * d });   /* a: 0 ahead, pi behind */
  /** the building, at you. Never the same one twice running; each is somewhere, and mostly where you are not looking */
  function spite(w: World) {
    let n = first ? 2 : Math.floor(Math.random() * 10); if (n === turn) n = (n + 1) % 10; turn = n; first = false;
    const a = Math.PI + (Math.random() - 0.5) * 2.2, p = off(a, 8 + Math.random() * 8), v = 0.6 + w.dread * 0.7;
    if (n < 2) {                                                   /* metal, slowed until it is a voice */
      play(n ? 'creak' : 'wire', { ...p, v: 4 * v, rate: 0.17 + Math.random() * 0.1, wet: 1, low: 900 }); play('creak', { ...p, v: 3 * v, rate: 0.13, wet: 1, low: 420, at: 0.5 });
    } else if (n === 2) {                                          /* somebody runs over your head, on all fours */
      const q = off(a, 7), r = off(a + Math.PI + 0.6, 7), m = 9 + Math.floor(Math.random() * 5);
      for (let k = 0; k < m; k++) { const t = k / m; play('knock', { x: q.x + (r.x - q.x) * t, z: q.z + (r.z - q.z) * t, y: 4, v: 2.6 * v, rate: 0.62, wet: 0.7, low: 620, at: k * 0.135 + Math.random() * 0.04 }); }
    } else if (n === 3) {                                          /* at your neck */
      const e = Math.random() < 0.5 ? 1 : -1; for (let k = 0; k < 3; k++) play('whisper', { ...off(e * (1.5 + k * 1.05), 0.8), y: 1.6, v: 1.5 * v, rate: 0.78 + Math.random() * 0.14, wet: 0.25, back: k === 1, at: k * 0.95 });   /* from one ear to the other */
    } else if (n === 4) {                                          /* fingers, inside the wall beside you */
      const q = off((Math.random() < 0.5 ? 1 : -1) * 1.9, 2); for (let k = 0; k < 5; k++) play('wire', { ...q, v: 0.75 * v, rate: 1.5 + Math.random() * 0.5, wet: 0.3, low: 2400, len: 0.2 + Math.random() * 0.25, at: k * 0.3 + Math.random() * 0.12 });
    } else if (n === 5) {                                          /* doors that are not on any plan, one after another, nearer */
      for (let k = 0; k < 3; k++) { const q = off(a, 17 - k * 5); play('clunk', { ...q, v: (2.4 + k * 0.5) * v, rate: 0.5, wet: 1, low: 700 + k * 500, at: k * 0.85 }); }
    } else if (n === 7) {                                          /* Toby, upstairs. Except that it is not upstairs, and with every breaker it is less of a dog */
      const q = off(a, 9), r = 0.94 - w.dread * 0.5; for (let k = 0; k < 2; k++) play('dog', { ...q, v: 1.9 * v, rate: r - k * 0.05, wet: 1, low: 2600, at: k * (0.7 / r) }); if (w.dread > 0.5) play('dog', { ...off(a, 4), v: 1.2, rate: 0.36, wet: 0.8, low: 1500, at: 2.6 });
    } else if (n === 8) { play('whine', { ...off(a, 6), v: 1.1 * v, rate: 0.9 - w.dread * 0.35, wet: 0.9, low: 3200 });
    } else if (n === 9) { play('growl', { ...p, v: 2.6 * v, rate: 0.34 + Math.random() * 0.08, wet: 1, low: 1300 }); play('growl', { ...p, v: 1.6 * v, rate: 0.25, wet: 1, low: 600, at: 0.3 });
    } else {                                                       /* glass walked on, round the corner */
      const q = off(a, 5); for (let k = 0; k < 4; k++) play('glass', { ...q, v: 0.6 * v, rate: 0.7 + Math.random() * 0.2, wet: 0.7, len: 0.24, at: k * 0.7 + Math.random() * 0.1 });
    }
    return [['metal groans', p.x, p.z], ['metal groans', p.x, p.z], ['something runs overhead'], ['whispering', ...xz(off(Math.PI, 2))], ['scratching in the wall'], ['doors slam, nearer', p.x, p.z], ['steps on glass', p.x, p.z], ['a dog barks', p.x, p.z], ['a dog whines', p.x, p.z], ['something howls', p.x, p.z]][n] as [string, number?, number?];
  }
  const xz = (p: { x: number; z: number }) => [p.x, p.z];
  let tube: AudioBufferSourceNode | null = null, was = true, drip = 3.5, pipeAt = 19, relayAt = 11, clock = 0;
  const lampGain = gain(0, muffle), live: GainNode[] = [];   /* live: a hum per breaker that has been on */
  loaded.then(() => { if (takes.buzz?.length) tube = loop(takes.buzz[0], lampGain); if (takes.chant?.length) for (const r of [0.5, 0.472, 0.25]) loop(takes.chant[0], choirLow, r); });

  return {
    loaded, play,
    /** every frame. Returns what the building just did, for the captions */
    frame(dt: number, ear: Ear, w: World): [string, number?, number?] | null {
      let did: [string, number?, number?] | null = null;
      const L = ctx.listener, fx = -Math.sin(ear.yaw), fz = -Math.cos(ear.yaw); clock += dt; here = ear;
      if (L.positionX) { L.positionX.value = ear.x; L.positionY.value = 1.2; L.positionZ.value = ear.z; L.forwardX.value = fx; L.forwardZ.value = fz; L.forwardY.value = 0; L.upY.value = 1; L.upX.value = L.upZ.value = 0; }
      else { (L as any).setPosition(ear.x, 1.2, ear.z); (L as any).setOrientation(fx, 0, fz, 0, 1, 0); }
      to(master.gain, w.hush ? 0 : volume(), w.hush ? 0.01 : 0.08); to(muffle.frequency, w.duct ? 1050 : 18000, 0.12);
      droneAt.positionX.value = w.foe.x; droneAt.positionZ.value = w.foe.z; to(drone.gain, w.foe.hums && w.foe.d < 9 ? 0.13 * (1 - w.foe.d / 9) : 0, 0.3);
      /* the lamp is the sound you stop hearing, until it winds down into razor-thin silence */
      if (w.lamp.lit !== was) {
        was = w.lamp.lit;
        if (tube) to(tube.playbackRate, was ? 1 : 0.16, was ? 0.06 : 0.52);
        if (!was) play('glass', { v: 0.11, rate: 1.85, wet: 0.25, at: 0.34, len: 0.18 }); /* cooling glass tick in the dark */
      } else if (was && tube) to(tube.playbackRate, 1 + w.lamp.heat * 0.34);
      to(lampGain.gain, was ? 0.024 + w.lamp.heat * w.lamp.heat * 0.15 : 0, was ? 0.1 : 0.55);
      to(bed.gain, was ? 0.032 : 0.002, was ? 0.6 : 0.32);
      const hush = w.still ? 0.06 : 1, swell = 0.7 + 0.3 * Math.sin(clock * 0.23) + 0.25 * Math.sin(clock * 0.61);
      const weight = 0.14 * w.dread * w.dread * swell * hush + 0.012 * hush; to(hate.gain, weight, w.still ? 0.25 : 1.4); to(throbs.gain, weight * 0.55 * w.dread, 1);
      to(choir.gain, (0.045 + 0.09 * w.dread * w.dread) * swell * hush, w.still ? 0.2 : 1.6); to(choirLow.frequency, 320 + 700 * w.dread, 1);
      to(chase.gain, w.hunt && !w.still ? 0.03 + 0.15 * w.hunt * w.hunt : 0, w.still || !w.hunt ? 0.03 : 0.5); strings.forEach((o) => to(o.detune, w.hunt * 850, 0.4)); to(bow.frequency, 9 + w.hunt * 6, 0.4); to(hateLow.frequency, 120 + 260 * w.dread * swell, 1);
      to(whine.gain, Math.max(0, w.dread - 0.45) * 0.5 * (was ? 1 : 2.2), 1.2); bend.forEach((o, k) => to(o.frequency, [622, 659, 933][k] * (1 + 0.035 * Math.sin(clock * (0.17 + k * 0.11)) - w.dread * 0.06), 0.5));
      to(blow.gain, (w.duct ? 0.1 : 0.025 + w.dread * 0.07) * (0.6 + 0.4 * Math.sin(clock * 0.9) * Math.sin(clock * 0.37)) * hush, 0.5); to(wind.frequency, 330 + 190 * Math.sin(clock * 0.43) + 120 * Math.sin(clock * 1.1), 0.3);
      if (!w.hush && !w.still && clock > next) { next = clock + (11 - w.dread * 6.5) * (0.6 + Math.random() * 0.8); did = spite(w); }
      /* your own breath: when the lamp is out, or it is near */
      if (!w.hush && clock > gasp && (!was || w.foe.d < 5 || w.duct)) { gasp = clock + (!was || w.foe.d < 5 ? 1.35 : 2.6); play('breath', { v: !was || w.foe.d < 5 ? 0.3 : 0.16, rate: 1.22 + (gasp * 7 % 2 > 1 ? 0.16 : 0), wet: 0.1, len: 0.75 }); }
      to(rumble.gain, (was ? 0.13 : 0.03) * hush * (1 + 0.5 * Math.sin(clock * 0.31) + 0.3 * Math.sin(clock * 0.83)), 0.5);
      if (takes.buzz?.length) w.live.forEach((b, k) => {
        if (b.on && !live[k]) { const p = place(b.x, b.z, 1); live[k] = gain(0, p); p.connect(muffle); loop(takes.buzz![0], live[k], 0.5); }
        if (live[k]) to(live[k].gain, b.on ? 0.12 : 0, 0.8);
      });
      /* localized safe building sounds: nearest damp puddle drips, settling pipes, relay ticks */
      if (clock > drip) {
        drip = clock + 4 + Math.random() * 8;
        const near = DRIPS.slice().sort((a, b) => Math.hypot(a[0] - ear.x, a[1] - ear.z) - Math.hypot(b[0] - ear.x, b[1] - ear.z));
        const pick = near[Math.floor(Math.random() * Math.min(3, near.length))];
        play('drip', { x: pick[0], z: pick[1], v: 0.45, wet: 1 });
      }
      if (clock > pipeAt) {
        pipeAt = clock + 22 + Math.random() * 20;
        const p = PIPES[Math.floor(Math.random() * PIPES.length)];
        if (Math.hypot(p[0] - ear.x, p[1] - ear.z) < 22) play('creak', { x: p[0], z: p[1], v: 0.16, rate: 0.64, wet: 0.95, len: 0.55 });
      }
      if (clock > relayAt) {
        relayAt = clock + 9 + Math.random() * 14;
        if (Math.hypot(RELAY.x - ear.x, RELAY.z - ear.z) < 9.5) play('switch', { x: RELAY.x, z: RELAY.z, v: 0.18, rate: 0.85, wet: 0.65 });
      }
      return did;
    },
    /** something very large, a long way off, through the walls */
    thud(x: number, z: number) {
      play('clunk', { x, z, v: 6, rate: 0.3, wet: 1, low: 210 }); play('knock', { x, z, v: 5, rate: 0.26, wet: 1, low: 160, at: 0.12 });
      play('creak', { x, z, v: 1.5, rate: 0.34, wet: 1, low: 420, at: 0.9 + Math.random() * 0.8 });
    },
    /** the one loud thing in the room */
    shriek() {
      const burst = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = gain(0, master), t = ctx.currentTime; burst.buffer = noise; burst.playbackRate.value = 5; hp.type = 'bandpass'; hp.frequency.setValueAtTime(2600, t); hp.frequency.exponentialRampToValueAtTime(700, t + 0.7); hp.Q.value = 1.5;
      burst.connect(hp).connect(g); g.gain.setValueAtTime(1.3, t); g.gain.linearRampToValueAtTime(1.05, t + 0.6); g.gain.linearRampToValueAtTime(0, t + 0.66); burst.start(); burst.stop(t + 0.7);
      for (const f of [311, 329, 466, 698, 740]) { const o = ctx.createOscillator(), v = gain(0.16, g); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 2.2, t); o.frequency.linearRampToValueAtTime(f * (1.5 + Math.random()), t + 0.65); o.connect(v); o.start(); o.stop(t + 0.7); }
      for (const r of [0.6, 1.3, 2]) play('wire', { v: 0.4, rate: r, len: 0.65 }); play('clunk', { v: 0.5, rate: 0.6 });
    },
    /** nothing at all, at once */
    cut() { master.gain.cancelScheduledValues(0); master.gain.value = 0; },
    pause(v: boolean) { if (v) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); },
    /** iOS Safari needs a silent buffer played inside a touch gesture to unlock audio (and recover from 'interrupted') */
    unlock() {
      if ((ctx.state as string) !== 'running') ctx.resume().catch(() => {});
      if (!unlocked) { unlocked = true; try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch {} }
    },
    close() { ctx.resume().catch(() => {}); to(master.gain, 0, 0.1); setTimeout(() => ctx.close().catch(() => {}), 500); }
  };
}
