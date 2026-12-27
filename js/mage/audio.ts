/* The mage's table: shop and duel. Same synth and player as the church (js/dungeon/audio.ts), levelled against
   his own track. The wax drop is the duel's tell: dry, small, the same every time, over the music at any slider. */
import { playFrom, hushSounds, registerTable, warmAll, type PlayOpts, type Table } from '../dungeon/audio.ts';

/* K-weighted RMS of the `mage` track at 100% (scripts/dungeon/loudness.mjs) */
const MUSIC_MAGE = -51.7;

export const MAGE = {
  music: MUSIC_MAGE,
  defs: {
    'card/slide': { len: 0.2, db: 0, make(s) { s.hiss('bp', 2200, { to: 3600, dur: 0.2, a: 0.04, tau: 0.07, q: 1.2 }); } },
    'card/flip': { len: 0.14, db: 2, make(s) { s.hiss('bp', 1800, { dur: 0.04, tau: 0.01, q: 1 }); s.hiss('hp', 2500, { at: 0.07, dur: 0.06, tau: 0.012, gain: 1.4 }); s.tone(240, { at: 0.07, to: 160, dur: 0.06, tau: 0.015, gain: 0.3 }); } },
    'candle/thud': { len: 0.18, db: 2, make(s) { s.tone(150, { to: 90, dur: 0.18, tau: 0.045 }); s.hiss('lp', 900, { dur: 0.05, tau: 0.012, gain: 0.8 }); } },
    /* one a candle: pass semi = -1, -2, … for each after the first */
    'candle/snuff': { len: 0.45, db: 2, make(s) { s.hiss('lp', 3200, { to: 400, dur: 0.22, tau: 0.06 }); s.tone(523.25, { to: 440, dur: 0.45, tau: 0.12, gain: 0.5 }); s.tone(1046.5, { to: 880, dur: 0.2, tau: 0.05, gain: 0.15 }); } },
    'wax/drop': { len: 0.14, db: 11, tell: true, duck: [0.45, 0.7], make(s) { s.hiss('bp', 4200, { dur: 0.01, a: 0.0005, tau: 0.002, gain: 0.8, q: 2 }); s.tone(1760, { to: 2350, dur: 0.09, a: 0.001, tau: 0.022 }); s.tone(880, { to: 700, dur: 0.14, tau: 0.02, gain: 0.3 }); } },
    match: { len: 0.7, db: 3, make(s) { s.hiss('hp', 2800, { dur: 0.09, a: 0.02, gain: 0.8 }); s.hiss('bp', 900, { at: 0.09, to: 500, dur: 0.6, a: 0.05, tau: 0.18, q: 0.8 }); for (let i = 0; i < 9; i++) s.hiss('hp', 3000, { at: 0.1 + s.rnd() * 0.35, dur: 0.012, tau: 0.003, gain: 0.7 }); } },
    coins: { len: 0.4, db: 0, make(s) { for (let i = 0; i < 5; i++) { const at = i * 0.055, f = 2100 + s.rnd() * 800; s.tone(f, { at, dur: 0.14, tau: 0.03 }); s.tone(f * 1.51, { at, dur: 0.08, tau: 0.018, gain: 0.5 }); } } },
    voice: { len: 0.07, db: -1, make(s) { s.tone(123.47, { dur: 0.07, a: 0.006, tau: 0.025, wave: 'sq', gain: 0.5 }); s.tone(246.94, { dur: 0.07, a: 0.006, tau: 0.02, wave: 'tri', gain: 0.6 }); } },
  },
} satisfies Table;

export type MageSound = keyof typeof MAGE.defs;

registerTable(MAGE, ['wax/drop']);

export function mageSound(NEU: any, name: MageSound, o?: PlayOpts): void {
  warmAll(MAGE, ['wax/drop']);
  playFrom(NEU, MAGE, name, o);
  if (name === 'wax/drop') NEU?.sfx?.caption?.('[wax drop]');   /* shown only with sound cues on; the drawn drop is the twin */
}
/** his voice under a line: two low blips a word. Returns how long it talks, seconds; hushSounds() cuts it off. */
export function mageSpeak(NEU: any, line: string): number {
  warmAll(MAGE, ['wax/drop']);
  let t = 0;
  for (const word of line.replace(/^\*\s*/, '').split(/\s+/)) {
    if (!word) continue;
    mageSound(NEU, 'voice', { at: t || 0.001 }); mageSound(NEU, 'voice', { at: t + 0.085, semi: -2 });
    t += 0.23;
  }
  return t;
}
export { hushSounds };
