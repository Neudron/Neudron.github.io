/* The dark as a place you stand in, inside #dk. Loaded only when it is opened: js/game/dark.ts keeps the quest, the save and the page. */
import { makeSim } from './sim.ts';
import { makeScene } from './scene.ts';
import { makeSound } from './sound.ts';
import { BREAKERS, DOOR, GRILLES, PATROL, cellOf, sees, zone } from './map.ts';
import type { Input } from './sim.ts';

const N: any = (window as any).NEU;
const SAYS = ['it says you are early. it does not say what for.', 'something behind it is counting. it is not counting up.', 'the wall is warm. that is not how walls work.', 'the handle turns now. it was always going to.'];
/** the first time it has you there is no scream, it only takes you along; the second time you see its face. Never again after that. */
const SCREAM = 1;
const KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' ', 'z', 'e', 'f', 'x', 'escape'];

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
  try { snd = makeSound(() => (N.settings?.muted || N.save?.flagged('opt_sfxMute') ? 0 : flag('opt_master') * flag('opt_sfx'))); await Promise.race([snd.loaded, new Promise((r) => setTimeout(r, 2500))]); }
  catch (e) { scene.free(); throw e; }
  if (opts.alive && !opts.alive()) { snd.close(); scene.free(); return null; }
  const wasHidden = dk.hidden, wasPlaying = document.body.classList.contains('is-playing');
  dk.append(box); dk.classList.add('is-3d'); dk.hidden = false; document.body.classList.add('is-playing');
  if (sim.done()) { if (sim.thrown[0]) scene.ripple(); scene.sit(sim.wake.x, sim.wake.z); }

  const I: Input = { fwd: 0, side: 0, run: false, yaw: Math.PI / 2 }, key: Record<string, boolean> = {};
  let pitch = 0, raf = 0, last = performance.now(), hide = 0, capHide = 0, out = 0, veil = 0, held = false, paused = false, locked = false, gone = false, quake = 14;
  let told = false, wantSwing = false, swingCd = 0, tookClicker = false;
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
    paused = true; for (const k in key) key[k] = false; I.use = I.lamp = wantSwing = false; snd.pause(true); unlock();
    if (N.menu?.pause) N.menu.pause({ name: 'Dark Room', overlay: true, resume, exit: () => { paused = false; leave(); } });
    else leave();
  }
  function resume() { if (!paused || gone) return; paused = false; last = performance.now(); snd.pause(false); }

  /** free hammer swing against walls, pipes, metal, chairs, or air — with honest noise propagation */
  function swingFree() {
    if (swingCd > 0 || sim.caught > 0 || sim.through) return;
    swingCd = 0.34;
    const h = scene.hitTest(sim.you, I.yaw, pitch);
    scene.swing(h.x, h.y, h.z, h.kind, h.nx, h.nz);
    if (h.kind === 'metal') {
      snd.play('wire', { x: h.x, z: h.z, v: 0.42, rate: 1.55, wet: 0.65, len: 0.16 });
      snd.play('knock', { x: h.x, z: h.z, v: 0.55, rate: 1.35, wet: 0.5 });
      sim.hear(14); cue('hammer clangs metal', h.x, h.z, 1100);
    } else if (h.kind === 'door') {
      snd.play('clunk', { x: h.x, z: h.z, v: 0.45, rate: 1.35, wet: 0.6 });
      snd.play('knock', { x: h.x, z: h.z, v: 0.6, rate: 0.85, wet: 0.6 });
      sim.hear(15); cue('hammer knocks door', h.x, h.z, 1100);
    } else if (h.kind === 'wall' || h.kind === 'chair') {
      snd.play('knock', { x: h.x, z: h.z, v: 0.58, rate: h.kind === 'chair' ? 1.25 : 0.92, wet: 0.55 });
      sim.hear(h.kind === 'chair' ? 7 : 8.5); cue(h.kind === 'chair' ? 'hammer knocks chair' : 'hammer knocks wall', h.x, h.z, 1000);
    } else if (h.kind === 'wax') {
      snd.play('glass', { x: h.x, z: h.z, v: 0.28, rate: 1.6, wet: 0.4, len: 0.15 });
      snd.play('knock', { x: h.x, z: h.z, v: 0.45, rate: 1.1, wet: 0.45 });
      sim.hear(9);
    } else {
      snd.play('step', { v: 0.15, rate: 1.65, wet: 0.15, len: 0.09 });
    }
  }

  const down = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase(), t = e.target as HTMLElement;   /* keys.ts has already put rebound keys back */
    if (e.type === 'keyup') { key[k] = false; return; }
    if (paused || e.ctrlKey || e.metaKey || e.altKey || !KEYS.includes(k) || /^(INPUT|TEXTAREA)$/.test(t?.tagName || '') || N.settings?.open_ || N.menu?.active || N.tboxOpen?.()) return;
    e.preventDefault(); key[k] = true;
    if (e.repeat) return;
    if (k === 'z' || k === 'e') I.use = true;
    if (k === 'f') wantSwing = true;
    if (k === 'x') I.lamp = true;
    if (k === ' ') I.jump = true;
    if (k === 'escape') { e.stopPropagation(); pause(); }
  };
  const turn = (e: MouseEvent) => { if (document.pointerLockElement !== cv) return; I.yaw -= e.movementX * 0.0024; pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0024)); };
  const click = (e: MouseEvent) => {
    if (paused || N.settings?.open_ || N.menu?.active || N.tboxOpen?.()) return;
    if (e.button === 2) { e.preventDefault(); wantSwing = true; return; }
    if (e.button !== 0) return;
    if (document.pointerLockElement === cv) I.use = true;
    else (cv.requestPointerLock?.() as any)?.catch?.(() => {});
  };
  /* a finger on the picture looks round; the stick and the buttons are js/core/touch.ts */
  const isTouch = (() => { try { return matchMedia('(pointer: coarse)').matches || /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); } catch { return false; } })();
  let finger = -1, fx0 = 0, fy0 = 0;
  const press = (e: PointerEvent) => { if (e.pointerType !== 'touch' || paused || finger >= 0) return; e.preventDefault(); finger = e.pointerId; fx0 = e.clientX; fy0 = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch {} };
  const drag = (e: PointerEvent) => { if (e.pointerId !== finger || paused) return; I.yaw -= (e.clientX - fx0) * 0.0085; pitch = Math.max(-1.3, Math.min(1.3, pitch - (e.clientY - fy0) * 0.007)); fx0 = e.clientX; fy0 = e.clientY; };
  const lift = (e: PointerEvent) => { if (e.pointerId === finger) finger = -1; };
  const stopTouch = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
  const wake = () => { if (!paused && !gone) snd.unlock(); };   /* iOS Safari starts audio suspended/interrupted until a gesture */
  const noCtx = (e: Event) => { e.preventDefault(); };
  const onBlur = () => { if (!isTouch) pause(); };   /* iOS fires spurious blur on toolbar, volume pill, and notifications */
  /* the browser takes Escape for itself while the mouse is held: losing the mouse is the only sign of it */
  const lock = () => { if (document.pointerLockElement === cv) locked = true; else if (locked) { locked = false; pause(); } };
  const hidden = () => { if (document.hidden) pause(); };
  const size = () => { scene.size(); scene.draw(0, look()); };
  const lost = (e: Event) => { e.preventDefault(); opts.lost?.(); };
  if (!opts.driven) {
    addEventListener('keydown', down, true); addEventListener('keyup', down, true); addEventListener('mousemove', turn);
    cv.addEventListener('mousedown', click); cv.addEventListener('contextmenu', noCtx); cv.addEventListener('pointerdown', press);
    cv.addEventListener('touchstart', stopTouch, { passive: false }); cv.addEventListener('touchmove', stopTouch, { passive: false });
    cv.addEventListener('lostpointercapture', lift);
    addEventListener('pointerdown', wake, true); addEventListener('touchend', wake, true); addEventListener('pointermove', drag); addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
    addEventListener('blur', onBlur); document.addEventListener('visibilitychange', hidden); document.addEventListener('pointerlockchange', lock);
  }
  addEventListener('resize', size); addEventListener('orientationchange', size); window.visualViewport?.addEventListener('resize', size); cv.addEventListener('webglcontextlost', lost);

  function tick(dt: number) {
    if (held || paused || gone) return;
    dt = Math.min(0.05, dt);
    if (swingCd > 0) swingCd = Math.max(0, swingCd - dt);
    if (each) each(dt);
    else {
      const d = (a: string, b: string) => (key[a] || key[b] ? 1 : 0);
      I.fwd = d('w', 'arrowup') - d('s', 'arrowdown'); I.side = (key.d ? 1 : 0) - (key.a ? 1 : 0); I.run = !!key.shift;
      I.yaw += ((key.arrowleft ? 1 : 0) - (key.arrowright ? 1 : 0)) * 2.4 * dt;
    }
    const used = !!I.use, askedSwing = wantSwing;
    if (opts.driven || !N.tboxOpen?.()) sim.step(dt, I);   /* the textbox stops the room, as it always did */
    I.use = I.lamp = I.jump = wantSwing = false;
    let handledUse = false;
    for (const e of sim.ev.splice(0)) {
      if (e.k === 'breaker' || e.k === 'locked' || e.k === 'open' || e.k === 'grille' || e.k === 'bolted') handledUse = true;
      on(e.k, e.n);
    }
    if (gone) return;
    if ((askedSwing || (used && !handledUse)) && !opts.driven) swingFree();
    /* tactile clicker pickup as you step up to the blazing open threshold */
    if (!opts.endless && !tookClicker && sim.open >= 0.72 && Math.hypot(sim.you.x - DOOR.x, sim.you.z - DOOR.z) < 2.2) {
      tookClicker = true; scene.takeClicker();
      snd.play('switch', { v: 0.75, rate: 1.25, wet: 0.25 });
      snd.play('glass', { v: 0.22, rate: 1.9, wet: 0.3, at: 0.04, len: 0.2 });
      cue('wax-free clicker taken', undefined, undefined, 1600);
    }
    if (after) after(); if (veil > 0) { veil = Math.max(0, veil - dt / 2.5); scene.fx.fade = veil; }
    if (!told && !sim.caught && ['water', 'stacks'].includes(zone(...cellOf(sim.you.x, sim.you.z)))) { told = true; say((document.querySelector('#neuTouch[data-state="full"]:not([hidden])') ? 'JUMP' : 'space') + ' to hop, and to pull yourself up.', 5200); }
    /* a long way off, something heavy comes down; dust here. Never while it has you, never after the door */
    if ((quake -= dt) <= 0 && !sim.open && !sim.caught) { quake = 17 + Math.random() * 17; const a = Math.random() * 6.28; snd.thud(sim.you.x + Math.cos(a) * 15, sim.you.z + Math.sin(a) * 15); scene.quake(); cue('something heavy, far off', undefined, undefined, 1800); }
    box.classList.toggle('is-out', !sim.lit());
    const f = sim.foe;
    sub.style.visibility = N.tboxOpen?.() ? 'hidden' : '';
    const heard = snd.frame(dt, { x: sim.you.x, z: sim.you.z, yaw: I.yaw }, { foe: { x: f.x, z: f.z, d: f.d, hums: sim.hums() }, hush: sim.through || (sim.caught > 0 && !scene.fx.face && !(scene.fx.drag && sim.caught > 0.25)), still: sim.caught > 0 || (f.d < 14 && (f.held || f.mood === 'stand') && sees(f.x, f.z, sim.you.x, sim.you.z)), dread: sim.dread(), hunt: f.mood === 'hunt' && !f.held && f.d < 16 ? 1 - f.d / 16 : 0, lamp: { lit: sim.lit() && scene.fx.want > 0.3, heat: sim.lamp.heat }, duct: sim.you.duct, live: BREAKERS.map((b, k) => ({ x: b.x, z: b.z, on: sim.thrown[k] })) });
    if (heard) cue(...heard);
    scene.draw(dt, look());
    for (const q of scene.flips) { snd.play('switch', { x: q.x, z: q.z, v: 0.6, wet: 0.9 }); cue('switch clicks', q.x, q.z, 1200); }
  }
  /** one step of its: a weight, then wire. Louder than your own, or nobody turns round */
  const scrape = (x: number, z: number, k = 1) => { snd.play('knock', { x, z, v: 2.4 * k, rate: 0.5, wet: 0.5, low: 700 }); snd.play('wire', { x, z, v: 1.6 * k, wet: 0.7, len: 0.34, at: 0.03 }); };
  /** sheet metal, hit from the other side */
  const slam = (x: number, z: number, v: number, y = 0.6) => { snd.play('clunk', { x, z, y, v, rate: 0.62, wet: 0.9 }); snd.play('knock', { x, z, y, v: v * 1.2, rate: 0.42, wet: 0.7, low: 900, at: 0.02 }); snd.play('wire', { x, z, y, v: v * 0.4, rate: 0.7, wet: 0.8, len: 0.5, at: 0.06 }); };
  function on(k: string, n: number) {
    const f = sim.foe, y = sim.you;
    if (k === 'step' && n === 2) snd.play('drip', { v: 0.5, rate: 0.45 + Math.random() * 0.1, wet: 0.5 });
    else if (k === 'step') snd.play('step', { v: y.duct ? 0.25 : n ? 0.6 : 0.34, rate: y.duct ? 0.8 : 1, wet: 0.35 });
    else if (k === 'foestep' && n === 1) { snd.play('knock', { x: f.x, z: f.z, y: 0.3, v: 1.9, rate: 0.85, wet: 0.5, low: 1500 }); snd.play('wire', { x: f.x, z: f.z, y: 0.3, v: 1.7, rate: 0.8, wet: 0.6, len: 0.5, at: 0.05 }); cue('crawling, in the vent', f.x, f.z, 1400); }
    else if (k === 'foestep' && n === 3) { snd.play('knock', { x: f.x, z: f.z, y: 0.3, v: 2.6, rate: 0.78, wet: 0.8, low: 1400 }); snd.play('wire', { x: f.x, z: f.z, y: 0.3, v: 1, rate: 1.1, wet: 0.7, len: 0.18 }); cue('something runs', f.x, f.z, 1400); }
    else if (k === 'foestep' && n === 2) { snd.play('drip', { x: f.x, z: f.z, v: 2.6, rate: 0.35, wet: 0.8 }); snd.play('wire', { x: f.x, z: f.z, v: 0.7, rate: 0.6, wet: 0.8, len: 0.3 }); cue('wading', f.x, f.z, 1400); }
    else if (k === 'bang') { slam(f.x, f.z, f.d < 6 ? 2.2 : 1.5); if (f.d < 7) scene.land(f.d < 4); cue('it hits the wall', f.x, f.z, 1400); }
    else if (k === 'twitch') { scene.dim(); snd.play('switch', { v: 0.35, rate: 0.6 }); scrape(f.x, f.z, 0.9); cue('it moves in the light', f.x, f.z, 900); }
    else if (k === 'shake') { for (let i = 0; i < 5; i++) snd.play(i % 2 ? 'glass' : 'wire', { x: f.x, z: f.z, y: 1.9, v: 0.55, rate: 1.7 + i * 0.12, wet: 0.35, len: 0.07, at: i * 0.06 }); snd.play('breath', { x: f.x, z: f.z, y: 1.9, v: 0.9, rate: 2.6, wet: 0.3, back: true, len: 0.34 }); }
    else if (k === 'growl') { snd.play('growl', { x: f.x, z: f.z, y: 1.9, v: 1.7, rate: 0.58, wet: 0.8 }); snd.play('growl', { x: f.x, z: f.z, y: 1.9, v: 1.6, rate: 0.41, wet: 0.9, low: 1400, at: 0.05 }); cue('it has seen you', f.x, f.z, 1800); }
    else if (k === 'drop') { slam(f.x, f.z, 1.6, 0.2); scene.dim(); scene.land(true); cue('it drops from the ceiling', f.x, f.z, 1400); }
    else if (k === 'hop') snd.play('step', { v: 0.5, rate: 0.8, wet: 0.3 });
    else if (k === 'climb') { snd.play('step', { v: 0.6, rate: 0.6, wet: 0.4 }); snd.play('creak', { v: 0.35, rate: 0.8, wet: 0.5, len: 0.7, at: 0.25 }); snd.play('breath', { v: 0.24, rate: 1.05, wet: 0.1, len: 0.6, at: 0.3 }); }
    else if (k === 'land') { scene.land(!!n); snd.play('step', { v: n ? 1.1 : 0.7, rate: 0.66, wet: 0.5 }); if (n) snd.play('knock', { v: 0.7, rate: 0.6, wet: 0.7 }); sim.hear(n ? 12 : 5); }
    else if (k === 'splash') { scene.land(true); for (let i = 0; i < 5; i++) snd.play('drip', { v: 0.45, rate: 0.28 + i * 0.09, wet: 0.9, at: i * 0.05 }); snd.play('breath', { v: 0.5, rate: 1.4, wet: 0.2, len: 0.6, at: 0.2 }); sim.hear(20); cue('splash'); }
    else if (k === 'grille' || k === 'bolted') {
      const g = GRILLES[n]; swingCd = 0.38; scene.swing(g.x, 0.6, g.z, 'metal');
      slam(g.x, g.z, k === 'grille' ? 0.85 : 0.5); if (k === 'grille') snd.play('glass', { x: g.x, z: g.z, v: 0.5, rate: 0.5, wet: 0.7, at: 0.35 }); else say('bolted from the other side.');
      sim.hear(16); cue(k === 'grille' ? 'the grille comes off' : 'the grille holds', g.x, g.z);
    }
    else if (k === 'foestep') { scrape(f.x, f.z, sim.caught ? 0.4 : 1); cue('wire footsteps', f.x, f.z, 1400); }
    else if (k === 'breath') { snd.play('breath', { x: f.x, z: f.z, v: 1.3, rate: 0.7, wet: 0.6 }); cue('breathing', f.x, f.z, 1600); }
    else if (k === 'sign') {
      const { x, z } = sim.sign;
      if (n === 4) { for (let i = 0; i < 4; i++) snd.play('knock', { x: x + Math.sin(I.yaw) * i * -0.7, z: z + Math.cos(I.yaw) * i * -0.7, y: 1.5, v: 1.5, rate: 0.7, wet: 0.5, low: 1100, at: i * 0.36 }); cue('something on the roof of the vent', x, z); }
      else if (n === 0) { scrape(x, z); cue('one footstep', x, z); }
      else if (n === 1) { snd.play('switch', { x, z, v: 1.8, rate: 0.8, wet: 0.7 }); cue('switch snaps', x, z); }
      else if (n === 2) { snd.play('creak', { x, z, v: 1, rate: 0.5, wet: 0.8, len: 1.1 }); cue('metal drags', x, z); }
      else { snd.play('breath', { x, z, v: 1.3, rate: 0.66, wet: 0.6 }); cue('breathing', x, z); }
    }
    else if (k === 'blink') { snd.play('switch', { v: 0.55, rate: 0.7 }); cue('lamp blinks'); }
    else if (k === 'peer') { if (f.d < 7.5) { snd.play('breath', { x: f.x, z: f.z, v: 0.24, rate: 0.72, wet: 0.85 }); cue('hollow exhale', f.x, f.z, 1500); } }
    else if (k === 'breaker') {
      const b = BREAKERS[n]; swingCd = 0.38;
      snd.play('glass', { x: b.wx, z: b.wz, v: 0.44, rate: 1.48, wet: 0.45, len: 0.26 });
      snd.play('clunk', { x: b.wx, z: b.wz, v: 1, at: 0.04 });
      scene.swing(b.wx + b.nx * 0.16, 1.35, b.wz + b.nz * 0.16, 'wax', b.nx, b.nz);
      scene.surge(n); scene.sit(b.wx, b.wz); cue('wax cracks, breaker on', b.wx, b.wz);
      if (!opts.endless) say(SAYS[sim.done() - 1]);
      if (n === 0) { scene.ripple(); for (let i = 0; i < 52; i++) { const a = Math.random(); snd.play('switch', { x: b.wx - a * 16, z: b.wz + (Math.random() - 0.5) * 12 * Math.min(1, a * 3), v: 0.48, rate: 0.9 + a * 0.25, at: 0.05 + a * 1.8 }); } }
      opts.breaker?.(sim.done(), sim.thrown.slice());
    }
    else if (k === 'dead') { snd.play('clunk', { x: BREAKERS[n].wx, z: BREAKERS[n].wz, v: 0.8, rate: 0.6 }); cue('breaker dies', BREAKERS[n].wx, BREAKERS[n].wz); }
    else if (k === 'found') opts.found?.();
    else if (k === 'lampout') { snd.play('glass', { v: 0.35, wet: 0.3 }); cue('lamp dies'); }
    else if (k === 'lampin') { snd.play('switch', { v: 0.4 }); cue('lamp hums back'); }
    else if (k === 'caught') { scene.fx.face = n === SCREAM; scene.fx.drag = !n; if (n === SCREAM) { snd.shriek(); cue('shriek'); } else if (!n) { snd.play('knock', { v: 0.7, rate: 0.5, wet: 0.5 }); snd.play('breath', { v: 0.45, rate: 1.5, wet: 0.2, len: 0.5 }); for (let i = 0; i < 4; i++) snd.play('creak', { v: 0.32, rate: 0.42, wet: 0.4, low: 1300, len: 0.8, at: 0.4 + i * 0.5 }); cue('it has your foot'); } else { snd.cut(); scene.fx.fade = 1; cue('silence'); } }
    else if (k === 'back') { veil = 1; scene.change(sim.times, y.x, y.z); if (sim.times >= 1) snd.play('knock', { x: PATROL[sim.times % PATROL.length].x, z: PATROL[sim.times % PATROL.length].z, v: 0.6, rate: 0.72, wet: 1, at: 0.65 }); }
    else if (k === 'locked') { swingCd = 0.36; snd.play('clunk', { v: 0.45, rate: 1.35 }); snd.play('knock', { x: DOOR.x, z: DOOR.z, v: 0.55, rate: 0.85, at: 0.03 }); scene.swing(DOOR.x - 0.1, 1.25, DOOR.z, 'door', -1, 0); say(opts.endless ? 'the handle does not turn.' : 'gummed shut with wax. four contacts dead.'); cue('handle rattles'); }
    else if (k === 'through') { if (!tookClicker && !opts.endless) { tookClicker = true; scene.takeClicker(); } scene.fx.fade = 1; snd.cut(); if (!opts.endless) say('wax free. you take the clicker.', 1600); if (opts.through) opts.through(); else out = window.setTimeout(close, 1200); }
    else if (k === 'open') { snd.play('clunk', { x: DOOR.x, z: DOOR.z, v: 0.85 }); snd.play('creak', { x: DOOR.x, z: DOOR.z, v: 0.9, at: 0.25 }); if (!opts.endless) say('something small and plastic glints in the light.'); cue('door creaks open', DOOR.x, DOOR.z, 2600); }
  }
  function close() {
    if (gone) return; gone = true;
    cancelAnimationFrame(raf); clearTimeout(hide); clearTimeout(capHide); clearTimeout(out);
    removeEventListener('keydown', down, true); removeEventListener('keyup', down, true); removeEventListener('mousemove', turn); removeEventListener('resize', size);
    removeEventListener('orientationchange', size); window.visualViewport?.removeEventListener('resize', size);
    cv.removeEventListener('mousedown', click); cv.removeEventListener('contextmenu', noCtx); cv.removeEventListener('pointerdown', press);
    cv.removeEventListener('touchstart', stopTouch); cv.removeEventListener('touchmove', stopTouch); cv.removeEventListener('lostpointercapture', lift);
    removeEventListener('pointerdown', wake, true); removeEventListener('touchend', wake, true); removeEventListener('pointermove', drag); removeEventListener('pointerup', lift); removeEventListener('pointercancel', lift);
    removeEventListener('blur', onBlur); document.removeEventListener('visibilitychange', hidden); document.removeEventListener('pointerlockchange', lock); cv.removeEventListener('webglcontextlost', lost);
    unlock(); snd.close(); scene.free(); box.remove(); dk.classList.remove('is-3d');
    if (!opts.hosted) { dk.hidden = wasHidden; if (!wasPlaying) document.body.classList.remove('is-playing'); }
    if (N.dark3d === room) N.dark3d = null;
  }
  function frame(now: number) { raf = requestAnimationFrame(frame); const dt = (now - last) / 1000; last = now; tick(dt); }
  const room = {
    sim, scene, snd, input: I, say, close, tick, swingFree,
    get pitch() { return pitch; }, set pitch(v) { pitch = v; }, get paused() { return paused; },
    drive(fn: typeof each, then: typeof after = null) { each = fn; after = then; }, hold(v: boolean) { held = v; },
    /** the canvas with this moment in it: read it before the task ends */
    snapshot() { scene.draw(0, look()); return cv; },
    warp() { tookClicker = false; sim.warp(); I.yaw = -Math.PI / 2; pitch = 0; scene.ripple(); }
  };
  if (!opts.hosted) raf = requestAnimationFrame(frame);
  if (opts.endless) say('the light is going. see how far you get.');
  else if (!opts.driven && !sim.done()) say('still holding the hammer. the switch is above you.');
  return (N.dark3d = room);
}
