/* Lane A4: the great bell and the man who keeps it (js/dungeon/sexton.ts).
   Three blows (each a distinct sound), the third runs the whole sequence in 150 f without taking control away.
   Landing on it from the drop also rings it. SPEC-WORLD `greatbell`. */
import type { Dgn, Kind, Live } from '../types.ts';
import { sexton } from '../sexton.ts';

const T = 16, COOLDOWN = 20, SEQ_LEN = 150, DROP_MIN_VY = 220;
/* Three distinct sounds for the three hits using bell/great pitch & gain */
const HIT_SOUNDS = [
  { gain: 0.55, semi: -4 }, /* hit 1: deep muted hum */
  { gain: 0.78, semi: -2 }, /* hit 2: rising resonance */
  { gain: 1.00, semi: 0 },  /* hit 3: full great bell toll */
] as const;

function flareStand(st: Live, d: Dgn, instant: boolean): void {
  const wasOn = !!st.on;
  st.on = true;
  st.f = instant ? 18 : 0; /* 0 triggers the 18 f 8% overshoot flare in stand.ts */
  if (!wasOn) {
    d.setFlag('dgn_lit_' + st.c);
    if (!instant) d.sound('stand/light', st, { gain: 0.65 });
  }
}

function ringBell(e: Live, d: Dgn): boolean {
  if ((e.f ?? 99) < COOLDOWN) return false;
  /* Needs the Sexton gone before the bell counts hits */
  /* dgn_lift_9 without dgn_sexton: an older save that opened the floors before he existed */
  if (!d.flag('dgn_sexton') && !d.flag('polt_dead') && !d.flag('dgn_lift_9')) {
    e.f = 0;
    e.ringT = 0;
    e.ringMax = 36;
    d.sound('bell/great', e, { gain: 0.25, semi: -7 });
    return false;
  }
  e.f = 0;
  e.ringT = 0;
  /* an old save has the floors open and the bell still to ring */
  if (e.on) {
    e.ringMax = 96;
    d.sound('bell/great', e, { gain: 0.45, semi: 0 });
    return true;
  }
  const n = Math.min(3, (e.hits || 0) + 1);
  e.hits = n;
  const snd = HIT_SOUNDS[n - 1];
  d.sound('bell/great', e, { gain: snd.gain, semi: snd.semi });
  if (n === 1) {
    e.ringMax = 48;
    if (!d.reduced()) d.NEU.juice?.hit?.('small');
    return true;
  }
  if (n === 2) {
    e.ringMax = 56;
    if (!d.reduced()) d.NEU.juice?.hit?.('medium');
    return true;
  }
  /* Hit 3: start the 150 f sequence without taking control away (no setHold, no freeze) */
  e.on = e.open = true;
  e.ringMax = 150;
  d.setFlag(e.flag!);
  d.setFlag('dgn_bell');
  if (d.reduced()) {
    for (const st of d.all('stand')) flareStand(st, d, true);
    d.open(e.opens);
    d.say('* it has been waiting to finish that note.');
    e.seq = -1;
  } else {
    e.seq = 0;
    d.NEU.juice?.hit?.('large');
  }
  return true;
}

export const GREAT: Record<string, Kind> = {
  greatbell: {
    reach: 6,
    init(e, d) {
      /* Solid bronze is 14x9 tiles in map-data.ts (x 58..71, y 132..140); one target sits at its waist (65, 136.5). */
      e.x = 58; e.y = 132; e.w = 14; e.h = 9;
      e.f = 99; e.hits = 0; e.seq = -1;
      e.ringT = 999; e.ringMax = 48;
      e.open = d.flag(e.flag!) || d.flag('polt_dead');
      e.on = d.flag('dgn_bell');
      e.wasGround = true; e.prevVy = 0; e.dropTop = 9999;
    },
    tick(e, d) {
      e.f = (e.f ?? 99) + 1;
      e.ringT = (e.ringT ?? 999) + 1;

      /* Track drop onto the bell's shoulders so landing from the drop rings it too */
      const h = d.hero();
      if (h && h.dead <= 0) {
        if (!h.onGround) e.dropTop = Math.min(e.dropTop ?? 9999, h.y);
        const onTop = h.onGround && !e.wasGround && h.y <= e.y * T + 6 && h.x >= e.x * T - 4 && h.x <= (e.x + e.w!) * T + 4;
        if (onTop && ((e.prevVy ?? 0) >= DROP_MIN_VY || (e.dropTop ?? 9999) < (e.y - 4) * T)) {
          ringBell(e, d);
        }
        e.wasGround = !!h.onGround;
        e.prevVy = h.vy;
        if (h.onGround) e.dropTop = h.y;
      }

      /* 150 f third-hit sequence without taking control away */
      if (e.seq !== undefined && e.seq >= 0) {
        e.seq++;
        if (e.seq === 1) {
          /* flare d9's stands first, then cascade upward through the church by 2D distance */
          const stands = d.all('stand');
          e._stands = stands.slice().sort((a, b) => Math.hypot(a.x - 65, a.y - 135) - Math.hypot(b.x - 65, b.y - 135));
        }
        /* stagger flaring every stand across f 2..48 */
        if (e.seq >= 2 && e.seq <= 48 && e._stands?.length) {
          const list: Live[] = e._stands;
          const idx = Math.floor((e.seq - 2) / 2);
          if (idx < list.length && (e.seq - 2) % 2 === 0) flareStand(list[idx], d, false);
        }
        if (e.seq === 24) d.open(['P3', 'P4']); /* plugs shake 24 f + stagger 12 f -> dropped by f 60 */
        if (e.seq === 60) d.open(['g9']);       /* gate g9 ratchets open in 28 f -> open by f 88 */
        if (e.seq >= SEQ_LEN) {
          /* guarantee every stand is flared and everything in opens is triggered; speak after the 150 f sequence so no dialog interrupts it */
          if (e._stands) for (const st of e._stands) flareStand(st, d, true);
          d.open(e.opens);
          d.say('* it has been waiting to finish that note.');
          e.seq = -1;
        }
      }
    },
    target: (e, d) => !e.on && (d.flag('dgn_sexton') || d.flag('polt_dead') || d.flag('dgn_lift_9')),
    shot(e, d) {
      return ringBell(e, d);
    },
    draw() {} /* bell body is painted by skins.ts SHOW.greatbell; expanding sound rings draw in sexton.ts */
  },
  sexton
};
