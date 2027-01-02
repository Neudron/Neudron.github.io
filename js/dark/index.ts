/* NEU.dark3d: opens the dark as a place you stand in. Loaded only when it is opened. */
import { makeSim } from './sim.ts';
import { makeScene } from './scene.ts';
import { makeSound } from './sound.ts';
import { BREAKERS, DOOR, PATROL } from './map.ts';
import type { Input } from './sim.ts';

const N: any = (window as any).NEU;
const SAYS = ['it says you are early. it does not say what for.', 'something behind it is counting. it is not counting up.', 'the wall is warm. that is not how walls work.', 'the handle turns now. it was always going to.'];
/** the first time it has you there is no scream, only the light going; the second time you see its face. Never again after that. */
const SCREAM = 1;
export async function open(opts: { driven?: boolean } = {}) {
  const wrap = document.createElement('div'), cv = document.createElement('canvas'), sub = document.createElement('p');
  wrap.id = 'dk3'; wrap.style.cssText = 'position:fixed;inset:0;z-index:70;background:#000';
  cv.style.cssText = 'display:block;width:100%;height:100%;image-rendering:pixelated';
  sub.style.cssText = 'position:absolute;left:50%;bottom:13%;transform:translateX(-50%);margin:0;padding:8px 20px;background:rgba(0,0,0,.62);color:#efe8ff;font:400 32px/1.2 var(--font);opacity:0;transition:opacity .25s;white-space:nowrap';
  sub.setAttribute('aria-live', 'polite'); wrap.append(cv, sub); document.body.append(wrap); document.body.classList.add('is-playing');
  const sim = makeSim(), scene = await makeScene(cv, sim);
  const flag = (k: string) => { const v = N.save && N.save.flag(k); return v === undefined || v === null || isNaN(v) ? 1 : v / 100; };
  const snd = makeSound(() => (N.settings?.muted || N.save?.flagged('opt_sfxMute') ? 0 : flag('opt_master') * flag('opt_sfx')));
  await snd.loaded;
  const I: Input = { fwd: 0, side: 0, run: false, yaw: 0 }, key: Record<string, boolean> = {};
  let pitch = 0, raf = 0, last = performance.now(), hide = 0, each: ((dt: number) => void) | null = null, held = false, veil = 0, after: (() => void) | null = null;
  const say = (s: string, ms = 4200) => { sub.textContent = s; sub.style.opacity = s ? '1' : '0'; clearTimeout(hide); hide = window.setTimeout(() => { sub.style.opacity = '0'; }, ms); };
  const down = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return;
    const k = e.key.toLowerCase(); key[k] = e.type === 'keydown';   /* keys.ts has already put rebound keys back */
    if (e.type === 'keydown' && !e.repeat) { if (k === 'z' || k === 'e') I.use = true; if (k === 'x') I.lamp = true; if (k === 'escape') return close(); }
    e.preventDefault(); e.stopPropagation();
  };
  const look = (e: MouseEvent) => { if (document.pointerLockElement !== cv) return; I.yaw -= e.movementX * 0.0024; pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0024)); };
  const click = () => { if (document.pointerLockElement === cv) I.lamp = true; else cv.requestPointerLock?.(); };
  if (!opts.driven) { addEventListener('keydown', down, true); addEventListener('keyup', down, true); addEventListener('mousemove', look); cv.addEventListener('mousedown', click); }
  addEventListener('resize', scene.size);
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (held) return;
    if (each) each(dt);
    else {
      const d = (a: string, b: string) => (key[a] || key[b] ? 1 : 0);
      I.fwd = d('w', 'arrowup') - d('s', 'arrowdown'); I.side = (key.d ? 1 : 0) - (key.a ? 1 : 0); I.run = !!key.shift;
      I.yaw += ((key.arrowleft ? 1 : 0) - (key.arrowright ? 1 : 0)) * 2.4 * dt;
    }
    sim.step(dt, I); I.use = I.lamp = false;
    for (const e of sim.ev.splice(0)) on(e.k, e.n);
    if (after) after(); if (veil > 0) { veil = Math.max(0, veil - dt / 2.5); scene.fx.fade = veil; }
    const calm = !!(N.motion && (N.motion.calmFlash() || N.motion.reduced()));
    const f = sim.foe;
    snd.frame(dt, { x: sim.you.x, z: sim.you.z, yaw: I.yaw }, { foe: { x: f.x, z: f.z, d: f.d, hums: sim.hums() }, lamp: { lit: sim.lit() && scene.fx.want > 0.3, heat: sim.lamp.heat }, duct: sim.you.duct, live: BREAKERS.filter((_, k) => sim.thrown[k]) });
    scene.draw(dt, { yaw: I.yaw, pitch, calm, bright: !!(N.settings && N.settings.brighterDark) });
    for (const q of scene.flips) snd.play('switch', { x: q.x, z: q.z, v: 0.9, wet: 0.9 });
  }
  function on(k: string, n: number) {
    const f = sim.foe, y = sim.you;
    if (k === 'step') snd.play('step', { v: y.duct ? 0.25 : n ? 0.6 : 0.34, rate: y.duct ? 0.8 : 1, wet: 0.35 });
    else if (k === 'foestep') snd.play('wire', { x: f.x, z: f.z, v: 0.7, wet: 0.8, len: 0.38 });
    else if (k === 'knock') { const p = PATROL[n]; snd.play('knock', { x: p.x, z: p.z, v: 2.5, wet: 1 }); }
    else if (k === 'breaker') {
      const b = BREAKERS[n]; snd.play('clunk', { x: b.wx, z: b.wz, v: 1 }); say(SAYS[sim.done() - 1]); scene.sit(b.wx, b.wz);
      if (n === 0) { scene.ripple(); for (let i = 0; i < 46; i++) { const a = Math.random(); snd.play('switch', { x: b.wx - a * 16, z: b.wz + (Math.random() - 0.5) * 12 * Math.min(1, a * 3), v: 0.5, at: 0.05 + a * 1.75 }); } }
    }
    else if (k === 'lampout') snd.play('glass', { v: 0.35, wet: 0.3 });
    else if (k === 'lampin') snd.play('switch', { v: 0.4 });
    else if (k === 'caught') { scene.fx.face = n === SCREAM; if (n === SCREAM) snd.shriek(); else { snd.cut(); scene.fx.fade = 1; } }
    else if (k === 'back') { veil = 1; scene.sit(y.x, y.z); }              /* nothing is said about it. The chairs have turned. */
    else if (k === 'locked') { snd.play('clunk', { v: 0.4, rate: 1.4 }); say('the handle does not turn.'); }
    else if (k === 'through') { scene.fx.fade = 1; snd.cut(); setTimeout(close, 1200); }   /* the real room hands you the clicker here */
    else if (k === 'open') { snd.play('clunk', { x: DOOR.x, z: DOOR.z, v: 0.8 }); snd.play('creak', { x: DOOR.x, z: DOOR.z, v: 0.9, at: 0.25 }); }
  }
  function close() {
    if (N.dark3d === null) return;
    cancelAnimationFrame(raf); snd.close(); removeEventListener('keydown', down, true); removeEventListener('keyup', down, true); removeEventListener('mousemove', look); removeEventListener('resize', scene.size);
    if (document.pointerLockElement) document.exitPointerLock();
    scene.free(); wrap.remove(); document.body.classList.remove('is-playing'); N.dark3d = null;
  }
  raf = requestAnimationFrame(frame);
  return (N.dark3d = { sim, scene, snd, input: I, say, close, get pitch() { return pitch; }, set pitch(v) { pitch = v; }, drive(fn: typeof each, then: typeof after = null) { each = fn; after = then; }, hold(v: boolean) { held = v; } });
}
