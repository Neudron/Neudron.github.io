/* Draedon's own fight as one script (the shape of flow.ts). I Observation, II Correction, III the countdown:
   the old ending in meaning and in its contracts. js/act4/boss-draedon.ts reads `End` and owns flags, DOM and the wake. */
import type { Attack, Script } from './types.ts';
import { BOX } from './types.ts';
import { Ctx, type Sim } from './sim.ts';
import { play, type Save } from './flow.ts';
import { DRAEDON, glide, jaws, SEAT } from './atk/draedon.ts';

/** the ending as data: the door and the host read it, only this script writes it. 'lose' = no shield when it landed */
export interface End {
  mode: 'fight' | 'nuke' | 'fall' | 'wake' | 'lose';
  count: number; haze: number; fog: number; flash: number; flashes: number; shield: boolean; soulY: number; bodyY: number;
  /** reduced motion; calm flash */
  still: boolean; calm: boolean;
}
export const newEnd = (still = false, calm = still): End => ({ mode: 'fight', count: 0, haze: 0, fog: 0, flash: 0, flashes: 0, shield: false, soulY: 0, bodyY: 0, still, calm });

export const key = (a: Attack): string => a.id.replace('.', '_');
/** what each act plays, in order, round and round; the developer menu edits these */
export const ORDERS = { first: ['draedon_calipers', 'draedon_recital'], second: ['draedon_proof', 'draedon_wreck', 'draedon_laser'] };
/** health share at which act I ends, and at which he has seen enough */
export const GATES = { half: 0.5, end: 0.08 };
export const SHIELD = 0.32, COUNT = 180;
/** his health against a mech team's: 90 to 140 seconds of fight */
const POOL = 0.8;

export function seat(c: Ctx): void {
  const d = c.m('draedon');
  Object.assign(d, { on: true, alive: true, z: 0, tz: 0, alpha: 1, dark: 0, heat: 0, soft: 0.35, pose: 'idle', poseT: 0 });
  c.put(d, SEAT[0], SEAT[1], Math.PI / 2);
}
const say = (c: Ctx, s: string, t = 170): void => { c.say(s, t); c.sfx('draedon/talk', 0.8); };

/** three seconds in which nothing hurts: callipers on the soul, then on where it is going */
function* observe(c: Ctx): Script {
  const s = c.s, d = c.m('draedon');
  c.pose(d, 'talk'); say(c, 'my machines are scrap. now, what broke them?');
  yield 70; c.pose(d, 'type');
  jaws(c, () => [s.F.x, s.F.y], 76, 76, 60); c.sfx('holo/in', 0.6);
  yield 66;
  let x = s.F.x, y = s.F.y; const x0 = x, y0 = y;
  yield 6;
  x = Math.max(s.rect.AX + 40, Math.min(s.rect.AX + s.rect.AW - 40, s.F.x + (s.F.x - x0) * 6));
  y = Math.max(s.rect.AY + 40, Math.min(s.rect.AY + s.rect.AH - 40, s.F.y + (s.F.y - y0) * 6));
  c.hz({ k: 'zone', skin: 'field', tone: 'violet', x, y, w: 76, h: 76, warn: 48, on: 0, own: '' });
  jaws(c, () => [x, y], 76, 76, 48); c.sfx('ares/lock', 0.5);
  yield 50;
}

export function* fightDraedon(s: Sim, end: End, from: Partial<Save> = {}, onSave: (v: Save) => void = () => {}): Script {
  const c = new Ctx(s, 'flow'), d = c.m('draedon'), T = s.teams.draedon, act = from.act || 1;
  T.max = T.hp = T.max * POOL;
  if (from.hp?.draedon != null) T.hp = from.hp.draedon; else if (act > 1) T.hp = T.max * (act > 2 ? GATES.end : GATES.half);
  seat(c); s.tone = 'violet';

  function* run(n: number, gate: number, order: string[]): Script {
    s.act = n; s.lv = n - 1; s.phase = 'intro'; s.mood = n / 4;
    onSave({ act: n, hp: { draedon: T.hp }, dead: [], first: 'thanatos', focus: [], hearts: s.hp });
    s.floor.draedon = T.max * gate;
    const known = order.map((k) => DRAEDON.find((a) => key(a) === k)).filter((a): a is Attack => !!a), list = known.length ? known : DRAEDON;
    const done = new Set<Attack>();
    /* the gate waits until everything in the act has been asked once */
    const over = () => T.hp <= s.floor.draedon + 0.01 && list.every((a) => done.has(a));
    for (let i = 0; !over();) {
      const a = s.next || list[i++ % list.length]; s.next = null;
      yield* play(c, a, over);
      done.add(a);
    }
  }

  if (act <= 1) { yield* observe(c); yield* run(1, GATES.half, ORDERS.first); }
  if (act <= 2) {
    s.clear(); c.frame({}); d.soft = 0.35;
    c.pose(d, 'talk'); say(c, 'your answers are untidy. let us correct them.');
    yield* glide(c, SEAT[0], SEAT[1], 40); yield 50;
    yield* run(2, GATES.end, ORDERS.second);
  }
  yield* ending(c, end);
  s.won = true;
}

/** III: he stops, says one line, sets the countdown. The warhead falls; C raises the SOUL SHIELD; white; you wake. */
function* ending(c: Ctx, end: End): Script {
  const s = c.s, d = c.m('draedon'), F = s.F;
  s.act = 3; s.clear(); c.frame({}); s.phase = 'outro'; d.soft = 0; s.floor.draedon = s.teams.draedon.hp;
  c.pose(d, 'talk'); say(c, 'enough. I have the number. stand where you are.', 190);
  yield* glide(c, SEAT[0], SEAT[1], 44); yield 80;

  end.mode = 'nuke'; s.phase = 'nuke'; s.lock = true; s.tone = 'green'; s.mood = 1; c.pose(d, 'type');
  c.sfx('nuke/lock'); c.ring(d.x, d.y, 200, 'green');
  end.bodyY = s.rect.AY + s.rect.AH - 32;
  const top = s.rect.AY - 80, low = s.rect.AY + s.rect.AH * 0.42;
  const bomb = c.hz({ k: 'orb', skin: 'nuke', tone: 'green', x: BOX.x, y: top, vy: (low - top) / COUNT, r: 46, warn: 1e6, own: '', cull: 400 });
  let dome: ReturnType<Ctx['hz']> | null = null, tp = s.kit.tp;
  /* one frame of stillness: 3 on the clock, no haze yet */
  end.count = 3; end.haze = end.still ? 1 : 0; end.fog = end.still ? 4 : 0;
  yield;
  for (let i = 1; i <= COUNT; i++) {
    end.count = Math.max(0, 3 - Math.floor(i / 60));
    end.haze = end.still ? 1 : Math.min(1, i / 45); end.fog = Math.max(1, Math.ceil(end.haze * 4));
    /* TP spent here is the shield going up; a short bar fills itself */
    if (s.kit.tp < tp - 0.01) end.shield = true;
    if (s.kit.tp < SHIELD) s.kit.addTp(0.08);
    tp = s.kit.tp;
    if (end.shield) {
      if (!dome) { dome = c.hz({ k: 'orb', skin: 'lens', tone: 'cyan', x: F.x, y: F.y, r: 26, warn: 1e6, own: '' }); c.ring(F.x, F.y, 90, 'cyan'); c.sfx('impact/shield', 0.7); }
      dome.x = F.x; dome.y = F.y;
    }
    if (i % 4 === 0) c.burst(c.r.range(s.rect.AX, s.rect.AX + s.rect.AW), s.rect.AY + s.rect.AH - 4, 1 + Math.round(end.haze * 2), 'ember', -Math.PI / 2, 'green');
    if (i % 14 === 0) c.burst(c.r.range(s.rect.AX, s.rect.AX + s.rect.AW), s.rect.AY + c.r.range(40, s.rect.AH), 2, 'smoke', -Math.PI / 2, 'green');
    if (i % 60 === 1) { c.sfx('nuke/beep'); c.ring(bomb.x, bomb.y, 130, 'green'); c.shake(0.12 + i / 800); }
    if (i < COUNT) yield;
  }

  bomb.dead = true; if (dome) dome.dead = true;
  end.flashes = 1; end.flash = 1;
  if (!end.calm) c.flash(1, 'white');
  c.shake(1); c.ring(bomb.x, bomb.y, 720, 'white'); c.burst(bomb.x, bomb.y, 60, 'boom', 0, 'green'); c.sfx('nuke/boom', 1.2);
  s.emit('impact', { x: bomb.x, y: bomb.y, n: end.calm ? 1 : 2.6, s: 'boom', tone: 'white' });
  if (!s.kit.hit(1) && !s.god) { end.mode = 'lose'; for (;;) yield; }

  end.mode = 'fall'; end.soulY = F.y; s.mood = 0; s.tone = 'violet'; d.on = false;
  yield;
  end.flash = 0;
  for (;;) {
    end.soulY = Math.min(end.bodyY, end.soulY + (end.still ? 9999 : 8)); F.y = end.soulY;
    if (end.soulY >= end.bodyY) break;
    yield;
  }
  end.mode = 'wake';
}
