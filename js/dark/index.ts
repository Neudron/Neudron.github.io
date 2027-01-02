/* The dark as a place you stand in, inside #dk. Loaded only when it is opened: js/game/dark.ts keeps the quest, the save and the page. */
import { makeSim } from './sim.ts';
import { makeScene } from './scene.ts';
import { makeSound } from './sound.ts';
import { BREAKERS, DOOR, PATROL } from './map.ts';
import type { Input } from './sim.ts';

const N: any = (window as any).NEU;
const SAYS = ['it says you are early. it does not say what for.', 'something behind it is counting. it is not counting up.', 'the wall is warm. that is not how walls work.', 'the handle turns now. it was always going to.'];
/** the first time it has you there is no scream, only the light going; the second time you see its face. Never again after that. */
const SCREAM = 1;
const KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'z', 'e', 'x', 'escape'];

export interface Opts {
  /** no keys, mouse or pause: a script drives it */ driven?: boolean;
  /** the caller runs tick(); without it the room runs its own frames */ hosted?: boolean;
  endless?: boolean; /** breakers left on from before */ thrown?: boolean[] | null;
  /** false once the caller has stopped waiting */ alive?(): boolean;
  found?(): void; breaker?(count: number, thrown: boolean[]): void; through?(): void;
  /** leaving from the pause menu */ exit?(): void; /** the picture is gone for good */ lost?(): void;
}

/** resolves to null when nobody waits for it any more; throws, leaving nothing behind, when there is no picture */
export async function open(opts: Opts = {}) {
  const dk = document.getElementById('dk')!, box = document.createElement('div'), cv = document.createElement('canvas'), sub = document.createElement('p'), cap = document.createElement('p');
  box.id = 'dk3'; box.className = 'dk3'; sub.className = 'dk3__sub'; sub.setAttribute('aria-live', 'polite'); cap.className = 'dk3__cue'; cap.setAttribute('aria-live', 'polite'); box.append(cv, cap, sub);
  const sim = makeSim(11, !!opts.endless);
  if (opts.thrown) sim.restore(opts.thrown);
  const scene = await makeScene(cv, sim);
  const flag = (k: string) => { const v = N.save && N.save.flag(k); return v === undefined || v === null || isNaN(v) ? 1 : v / 100; };
  let snd: ReturnType<typeof makeSound>;
  try { snd = makeSound(() => (N.settings?.muted || N.save?.flagged('opt_sfxMute') ? 0 : flag('opt_master') * flag('opt_sfx'))); await snd.loaded; }
  catch (e) { scene.free(); throw e; }
  if (opts.alive && !opts.alive()) { snd.close(); scene.free(); return null; }
  const wasHidden = dk.hidden, wasPlaying = document.body.classList.contains('is-playing');
  dk.append(box); dk.classList.add('is-3d'); dk.hidden = false; document.body.classList.add('is-playing');
  if (sim.done()) { if (sim.thrown[0]) scene.ripple(); scene.sit(sim.wake.x, sim.wake.z); }

  const I: Input = { fwd: 0, side: 0, run: false, yaw: 0 }, key: Record<string, boolean> = {};
  let pitch = 0, raf = 0, last = performance.now(), hide = 0, capHide = 0, out = 0, veil = 0, held = false, paused = false, locked = false, gone = false, sawBulb = false;
  let each: ((dt: number) => void) | null = null, after: (() => void) | null = null;
  const say = (s: string, ms = 4200) => { sub.textContent = s; sub.classList.toggle('is-on', !!s); clearTimeout(hide); hide = window.setTimeout(() => sub.classList.remove('is-on'), ms); };
  /** directional sound captions when settings "sound captions" is on */
  const cue = (label: string, x?: number, z?: number, ms = 1800) => {
    if (!N.settings?.soundCues) { cap.classList.remove('is-on'); return; }
    let text = label;
    if (x !== undefined && z !== undefined) {
      const dx = x - sim.you.x, dz = z - sim.you.z, d = Math.hypot(dx, dz);
      const fx = -Math.sin(I.yaw), fz = -Math.cos(I.yaw), rx = Math.cos(I.yaw), rz = -Math.sin(I.yaw);
      const f = dx * fx + dz * fz, r = dx * rx + dz * rz;
      const side = Math.abs(f) > Math.abs(r) * 1.15 ? (f > 0 ? 'ahead' : 'behind') : (r > 0 ? 'right' : 'left');
      text = `${label} — ${d > 12 ? 'far ' : ''}${side}`;
    }
    cap.textContent = '[' + text + ']'; cap.classList.add('is-on'); clearTimeout(capHide); capHide = window.setTimeout(() => cap.classList.remove('is-on'), ms);
  };
  const calm = () => !!(N.motion && (N.motion.calmFlash() || N.motion.reduced()));
  const look = () => ({ yaw: I.yaw, pitch, calm: calm(), bright: !!(N.settings && N.settings.brighterDark) });
  const leave = () => (opts.exit || close)();
  const unlock = () => { locked = false; if (document.pointerLockElement === cv) document.exitPointerLock(); };
  function pause() {
    if (paused || gone || sim.through) return;
    paused = true; for (const k in key) key[k] = false; I.use = I.lamp = false; snd.pause(true); unlock();
    if (N.menu?.pause) N.menu.pause({ name: 'Dark Room', overlay: true, resume, exit: () => { paused = false; leave(); } });
    else leave();
  }
  function resume() { if (!paused || gone) return; paused = false; last = performance.now(); snd.pause(false); }

  const down = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase(), t = e.target as HTMLElement;   /* keys.ts has already put rebound keys back */
    if (e.type === 'keyup') { key[k] = false; return; }
    if (paused || e.ctrlKey || e.metaKey || e.altKey || !KEYS.includes(k) || /^(INPUT|TEXTAREA)$/.test(t.tagName) || N.settings?.open_ || N.menu?.active || N.tboxOpen?.()) return;
    e.preventDefault(); key[k] = true;
    if (e.repeat) return;
    if (k === 'z' || k === 'e') I.use = true;
    if (k === 'x') I.lamp = true;
    if (k === 'escape') { e.stopPropagation(); pause(); }
  };
  const turn = (e: MouseEvent) => { if (document.pointerLockElement !== cv) return; I.yaw -= e.movementX * 0.0024; pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0024)); };
  const click = () => { if (paused) return; if (document.pointerLockElement === cv) I.lamp = true; else (cv.requestPointerLock?.() as any)?.catch?.(() => {}); };
  /* the browser takes Escape for itself while the mouse is held: losing the mouse is the only sign of it */
  const lock = () => { if (document.pointerLockElement === cv) locked = true; else if (locked) { locked = false; pause(); } };
  const hidden = () => { if (document.hidden) pause(); };
  const size = () => { scene.size(); scene.draw(0, look()); };
  const lost = (e: Event) => { e.preventDefault(); opts.lost?.(); };
  if (!opts.driven) {
    addEventListener('keydown', down, true); addEventListener('keyup', down, true); addEventListener('mousemove', turn); cv.addEventListener('mousedown', click);
    addEventListener('blur', pause); document.addEventListener('visibilitychange', hidden); document.addEventListener('pointerlockchange', lock);
  }
  addEventListener('resize', size); cv.addEventListener('webglcontextlost', lost);

  function tick(dt: number) {
    if (held || paused || gone) return;
    dt = Math.min(0.05, dt);
    if (each) each(dt);
    else {
      const d = (a: string, b: string) => (key[a] || key[b] ? 1 : 0);
      I.fwd = d('w', 'arrowup') - d('s', 'arrowdown'); I.side = (key.d ? 1 : 0) - (key.a ? 1 : 0); I.run = !!key.shift;
      I.yaw += ((key.arrowleft ? 1 : 0) - (key.arrowright ? 1 : 0)) * 2.4 * dt;
    }
    if (opts.driven || !N.tboxOpen?.()) sim.step(dt, I);   /* the textbox stops the room, as it always did */
    I.use = I.lamp = false;
    for (const e of sim.ev.splice(0)) on(e.k, e.n);
    if (gone) return;
    if (after) after(); if (veil > 0) { veil = Math.max(0, veil - dt / 2.5); scene.fx.fade = veil; }
    const f = sim.foe;
    snd.frame(dt, { x: sim.you.x, z: sim.you.z, yaw: I.yaw }, { foe: { x: f.x, z: f.z, d: f.d, hums: sim.hums() }, lamp: { lit: sim.lit() && scene.fx.want > 0.3, heat: sim.lamp.heat }, duct: sim.you.duct, live: BREAKERS.map((b, k) => ({ x: b.x, z: b.z, on: sim.thrown[k] })) });
    scene.draw(dt, look());
    for (const q of scene.flips) { snd.play('switch', { x: q.x, z: q.z, v: 0.9, wet: 0.9 }); cue('switch clicks', q.x, q.z, 1200); }
  }
  function on(k: string, n: number) {
    const f = sim.foe, y = sim.you;
    if (k === 'step') snd.play('step', { v: y.duct ? 0.25 : n ? 0.6 : 0.34, rate: y.duct ? 0.8 : 1, wet: 0.35 });
    else if (k === 'foestep') { snd.play('wire', { x: f.x, z: f.z, v: 0.7, wet: 0.8, len: 0.38 }); cue('wire scrape', f.x, f.z, 1400); }
    else if (k === 'held') { if (!sawBulb && !opts.endless) { sawBulb = true; say('burnt wire. and the bulb you broke.'); } }
    else if (k === 'knock') { const p = PATROL[n]; snd.play('knock', { x: p.x, z: p.z, v: 2.5, wet: 1 }); cue('knock', p.x, p.z); }
    else if (k === 'creak') { const p = PATROL[n]; snd.play('creak', { x: p.x, z: p.z, v: 0.7, wet: 1 }); cue('metal creak', p.x, p.z); }
    else if (k === 'breaker') {
      const b = BREAKERS[n]; snd.play('clunk', { x: b.wx, z: b.wz, v: 1 }); scene.swing(b.wx, 1.35, b.wz, true); scene.sit(b.wx, b.wz); cue('wax cracks, breaker on', b.wx, b.wz);
      if (!opts.endless) say(SAYS[sim.done() - 1]);
      if (n === 0) { scene.ripple(); for (let i = 0; i < 46; i++) { const a = Math.random(); snd.play('switch', { x: b.wx - a * 16, z: b.wz + (Math.random() - 0.5) * 12 * Math.min(1, a * 3), v: 0.5, at: 0.05 + a * 1.75 }); } }
      opts.breaker?.(sim.done(), sim.thrown.slice());
    }
    else if (k === 'dead') { snd.play('clunk', { x: BREAKERS[n].wx, z: BREAKERS[n].wz, v: 0.8, rate: 0.6 }); cue('breaker dies', BREAKERS[n].wx, BREAKERS[n].wz); }
    else if (k === 'found') opts.found?.();
    else if (k === 'lampout') { snd.play('glass', { v: 0.35, wet: 0.3 }); cue('lamp dies'); }
    else if (k === 'lampin') { snd.play('switch', { v: 0.4 }); cue('lamp hums back'); }
    else if (k === 'caught') { scene.fx.face = n === SCREAM; if (n === SCREAM) { snd.shriek(); cue('shriek'); } else { snd.cut(); scene.fx.fade = 1; cue('silence'); } }
    else if (k === 'back') { veil = 1; scene.change(sim.times, y.x, y.z); if (sim.times >= 1) snd.play('clunk', { x: PATROL[0].x, z: PATROL[0].z, v: 0.35, rate: 0.7 }); }
    else if (k === 'locked') { snd.play('clunk', { v: 0.4, rate: 1.4 }); scene.swing(DOOR.x, 1.2, DOOR.z, false); say(opts.endless ? 'the handle does not turn.' : 'gummed shut with wax. four contacts dead.'); cue('handle rattles'); }
    else if (k === 'through') { scene.fx.fade = 1; snd.cut(); if (!opts.endless) say('wax free. you take the clicker.', 1600); if (opts.through) opts.through(); else out = window.setTimeout(close, 1200); }
    else if (k === 'open') { snd.play('clunk', { x: DOOR.x, z: DOOR.z, v: 0.8 }); snd.play('creak', { x: DOOR.x, z: DOOR.z, v: 0.9, at: 0.25 }); if (!opts.endless) say('something small and plastic glints in the light.'); cue('door creaks open', DOOR.x, DOOR.z, 2600); }
  }
  function close() {
    if (gone) return; gone = true;
    cancelAnimationFrame(raf); clearTimeout(hide); clearTimeout(capHide); clearTimeout(out);
    removeEventListener('keydown', down, true); removeEventListener('keyup', down, true); removeEventListener('mousemove', turn); removeEventListener('resize', size);
    removeEventListener('blur', pause); document.removeEventListener('visibilitychange', hidden); document.removeEventListener('pointerlockchange', lock); cv.removeEventListener('webglcontextlost', lost);
    unlock(); snd.close(); scene.free(); box.remove(); dk.classList.remove('is-3d');
    if (!opts.hosted) { dk.hidden = wasHidden; if (!wasPlaying) document.body.classList.remove('is-playing'); }
    if (N.dark3d === room) N.dark3d = null;
  }
  function frame(now: number) { raf = requestAnimationFrame(frame); const dt = (now - last) / 1000; last = now; tick(dt); }
  const room = {
    sim, scene, snd, input: I, say, close, tick,
    get pitch() { return pitch; }, set pitch(v) { pitch = v; }, get paused() { return paused; },
    drive(fn: typeof each, then: typeof after = null) { each = fn; after = then; }, hold(v: boolean) { held = v; },
    /** the canvas with this moment in it: read it before the task ends */
    snapshot() { scene.draw(0, look()); return cv; },
    warp() { sim.warp(); I.yaw = -Math.PI / 2; pitch = 0; scene.ripple(); }
  };
  if (!opts.hosted) raf = requestAnimationFrame(frame);
  if (opts.endless) say('the light is going. see how far you get.');
  else if (!opts.driven && !sim.done()) say('still holding the hammer. the switch is above you.');
  return (N.dark3d = room);
}
