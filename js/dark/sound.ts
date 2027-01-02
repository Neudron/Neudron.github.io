/* Everything you hear in the dark. Recordings for what touches something, oscillators only for hums.
   Every sound has a place; the safe ones outnumber its own. Sources: plans/dark-3d/research/sound-sources.md */
export interface Ear { x: number; z: number; yaw: number; }
export interface World { foe: { x: number; z: number; d: number; /** it still gives itself away */ hums: boolean }; lamp: { lit: boolean; heat: number }; duct: boolean; /** the breakers, by number */ live: { x: number; z: number; on: boolean }[]; }
export const TAKES = { switch: 4, clunk: 2, step: 6, wire: 4, knock: 3, drip: 3, buzz: 1, creak: 2, breath: 2, glass: 2 } as const;
export type Take = keyof typeof TAKES;

export function makeSound(volume: () => number) {
  const ctx = new AudioContext(), takes: Partial<Record<Take, AudioBuffer[]>> = {}, lastTake: Record<string, number> = {};
  const gain = (v: number, to?: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.15; limit.connect(ctx.destination);
  const master = gain(0, limit), muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.connect(master);
  const room = ctx.createConvolver(), wet = gain(0.5, muffle); room.connect(wet);
  { const n = ctx.sampleRate * 1.9, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * i / n); d[i] = lp * Math.pow(1 - i / n, 3.2); } } room.buffer = b; }
  const to = (p: AudioParam, v: number, s = 0.08) => p.setTargetAtTime(v, ctx.currentTime, s);
  const place = (x: number, z: number, ref = 1.6) => { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.3; p.positionX.value = x; p.positionY.value = 1.2; p.positionZ.value = z; return p; };
  const loaded = Promise.all((Object.keys(TAKES) as Take[]).map(async (k) => {
    takes[k] = (await Promise.all(Array.from({ length: TAKES[k] }, (_, i) => fetch(`/audio/dark/${k}${i + 1}.ogg`).then((r) => { if (!r.ok) throw new Error(r.url); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch((e) => { console.warn('dark: no sound', e.message); return null; })))).filter(Boolean) as AudioBuffer[];
  }));
  /** one recording, somewhere (or in your own hands when x is left out). Never the same take twice running. */
  function play(k: Take, o: { x?: number; z?: number; v?: number; rate?: number; wet?: number; at?: number; /** s, a piece of it from anywhere in the take */ len?: number } = {}) {
    const t = takes[k]; if (!t || !t.length) return;
    let n = Math.floor(Math.random() * t.length); if (t.length > 1 && n === lastTake[k]) n = (n + 1) % t.length; lastTake[k] = n;
    const s = ctx.createBufferSource(), g = gain(o.v ?? 1); s.buffer = t[n]; s.playbackRate.value = (o.rate ?? 1) * (0.95 + Math.random() * 0.1); s.connect(g);
    const out: AudioNode = o.x === undefined ? g : g.connect(place(o.x, o.z!)); out.connect(muffle); const send = gain(o.wet ?? 0.5, room); out.connect(send);
    s.onended = () => { g.disconnect(); out.disconnect(); send.disconnect(); }; 
    const t0 = ctx.currentTime + (o.at ?? 0), v = o.v ?? 1, d = s.buffer!.duration;
    if (o.len && o.len < d) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.03); g.gain.setValueAtTime(v, t0 + o.len * 0.5); g.gain.linearRampToValueAtTime(0, t0 + o.len); s.start(t0, Math.random() * (d - o.len), o.len + 0.05); } else s.start(t0);
  }
  /* hums */
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); { const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = (b + (Math.random() * 2 - 1) * 0.03) * 0.995; d[i] = b * 3; } let top = 0; for (const x of d) top = Math.max(top, Math.abs(x)); for (let i = 0; i < d.length; i++) d[i] *= 0.5 / top; for (let i = 0; i < 4000; i++) d[i] = d[i] * i / 4000 + d[d.length - 4000 + i] * (1 - i / 4000); }
  const loop = (b: AudioBuffer, out: AudioNode, rate = 1, end = b.duration) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = end; s.playbackRate.value = rate; s.connect(out); s.start(); return s; };
  const bed = gain(0, muffle); loop(noise, bed, 0.7, 4 - 4000 / ctx.sampleRate);
  const droneAt = place(0, 0, 2.2), low = ctx.createBiquadFilter(), drone = gain(0, low); low.type = 'lowpass'; low.frequency.value = 170; low.connect(droneAt); droneAt.connect(muffle); droneAt.connect(gain(0.3, room));
  for (const f of [41, 43.3, 82.7]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(f > 80 ? gain(0.3, drone) : drone); o.start(); }
  let tube: AudioBufferSourceNode | null = null, was = true, drip = 3, clock = 0; const lampGain = gain(0, muffle), live: GainNode[] = [];   /* live: a hum per breaker that has been on */
  loaded.then(() => { if (takes.buzz?.length) tube = loop(takes.buzz[0], lampGain); });

  return {
    loaded, play,
    /** every frame */
    frame(dt: number, ear: Ear, w: World) {
      const L = ctx.listener, fx = -Math.sin(ear.yaw), fz = -Math.cos(ear.yaw); clock += dt;
      if (L.positionX) { L.positionX.value = ear.x; L.positionY.value = 1.2; L.positionZ.value = ear.z; L.forwardX.value = fx; L.forwardZ.value = fz; L.forwardY.value = 0; L.upY.value = 1; L.upX.value = L.upZ.value = 0; }
      else { (L as any).setPosition(ear.x, 1.2, ear.z); (L as any).setOrientation(fx, 0, fz, 0, 1, 0); }
      to(master.gain, volume()); to(muffle.frequency, w.duct ? 1100 : 18000, 0.12);
      droneAt.positionX.value = w.foe.x; droneAt.positionZ.value = w.foe.z; to(drone.gain, w.foe.hums && w.foe.d < 18 ? 0.2 * (1 - w.foe.d / 18) : 0, 0.3);
      /* the lamp is the sound you stop hearing, until it winds down */
      if (w.lamp.lit !== was) { was = w.lamp.lit; if (tube) to(tube.playbackRate, was ? 1 : 0.25, was ? 0.05 : 0.45); }
      else if (was && tube) to(tube.playbackRate, 1 + w.lamp.heat * 0.3);
      to(lampGain.gain, was ? 0.022 + w.lamp.heat * w.lamp.heat * 0.14 : 0, was ? 0.1 : 0.4); to(bed.gain, was ? 0.035 : 0.006, was ? 0.6 : 0.35);
      if (takes.buzz?.length) w.live.forEach((b, k) => {
        if (b.on && !live[k]) { const p = place(b.x, b.z, 1); live[k] = gain(0, p); p.connect(muffle); loop(takes.buzz![0], live[k], 0.5); }
        if (live[k]) to(live[k].gain, b.on ? 0.12 : 0, 0.8);
      });
      if (clock > drip) { drip = clock + 3 + Math.random() * 8; const a = Math.random() * 6.28; play('drip', { x: ear.x + Math.cos(a) * 9, z: ear.z + Math.sin(a) * 9, v: 0.5, wet: 1 }); }
    },
    /** the one loud thing in the room */
    shriek() {
      const burst = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = gain(0, master), t = ctx.currentTime; burst.buffer = noise; burst.playbackRate.value = 5; hp.type = 'bandpass'; hp.frequency.setValueAtTime(2600, t); hp.frequency.exponentialRampToValueAtTime(700, t + 0.7); hp.Q.value = 1.5;
      burst.connect(hp).connect(g); g.gain.setValueAtTime(1.5, t); g.gain.linearRampToValueAtTime(1.2, t + 0.6); g.gain.linearRampToValueAtTime(0, t + 0.66); burst.start(); burst.stop(t + 0.7);
      for (const f of [311, 329, 466, 698, 740]) { const o = ctx.createOscillator(), v = gain(0.16, g); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 2.2, t); o.frequency.linearRampToValueAtTime(f * (1.5 + Math.random()), t + 0.65); o.connect(v); o.start(); o.stop(t + 0.7); }
      for (const r of [0.6, 1.3, 2]) play('wire', { v: 0.4, rate: r, len: 0.65 }); play('clunk', { v: 0.5, rate: 0.6 });
    },
    /** nothing at all, at once */
    cut() { master.gain.cancelScheduledValues(0); master.gain.value = 0; },
    pause(v: boolean) { v ? ctx.suspend() : ctx.resume(); },
    close() { ctx.resume(); to(master.gain, 0, 0.1); setTimeout(() => ctx.close(), 500); }
  };
}
