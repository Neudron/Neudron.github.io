/* music.js — synthesised soundtrack (no audio files). Act IV zones and
   bosses; quiet beds for Acts I-III and the bullet room.
   Polled every 250ms. Timing from AudioContext.currentTime. No sound
   before a user gesture. Volume slider and sound switch silence it.  */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};

  var _m4a: boolean | null = null;
  function preferM4a(): boolean {
    if (_m4a !== null) return _m4a;
    try {
      var a = document.createElement('audio');
      _m4a = !!a.canPlayType &&
        a.canPlayType('audio/ogg; codecs="vorbis"') === '' &&
        a.canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '';
    } catch (e) { _m4a = false; }
    return _m4a;
  }
  function audioUrl(url: string): string {
    return (preferM4a() && /\.ogg(?=$|[?#])/i.test(url))
      ? url.replace(/\.ogg(?=$|[?#])/i, '.m4a')
      : url;
  }
  NEU.preferM4a = preferM4a;
  NEU.audioUrl = audioUrl;

  if (NEU.music) return;                       /* already built (re-run) */

  var K_VOL = 'opt_music';
  var K_MUTE = 'opt_mute';
  var K_MASTER = 'opt_master';
  var K_MUSICMUTE = 'opt_musicMute';
  var DEFAULT_VOL = 100;         /* out of 100 — MAX by default */
  var PEAK = 0.20;               /* what 100 actually means at the bus  */

  var LOOK = 0.20;               /* seconds of notes scheduled ahead    */
  var TICK = 40;                 /* ms between scheduling passes        */
  var POLL = 250;                /* ms between "what scene is running?" */
  var FADE = 1.1;                /* crossfade between zones             */
  var DUCK = 0.34;               /* bed level while the textbox is up   */

  /* ── scales: semitones from the root ───────────────────────── */
  var AEOL = [0, 2, 3, 5, 7, 8, 10];
  var PHRY = [0, 1, 3, 5, 7, 8, 10];
  var DORI = [0, 2, 3, 5, 7, 9, 10];
  var MAJR = [0, 2, 4, 5, 7, 9, 11];
  var HARM = [0, 2, 3, 5, 7, 8, 11];
  var PHDM = [0, 1, 4, 5, 7, 8, 10];

  /* ── patterns: 16 chars = one bar; '.' rest, digit/a/b = degree above the chord root */
  function pat(s) {
    var a = [], i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charAt(i);
      a.push(c === '.' ? null : parseInt(c, 16));
    }
    return a;
  }

  /* ── tracks: `chords` = root per bar, `base` = resting intensity. Zone names match tilesets. */
  var TRACKS = {

    /* zone a — the woods. Sparse and unhurried; you have just walked
       into somebody else's forest and nothing is chasing you yet. */
    woods: {
      bpm: 76, root: 57, scale: AEOL, chords: [0, 5, 3, 4], base: 0.5,
      pad:  { wave: 'triangle', gain: 0.030, oct: 0 },
      bass: { wave: 'sine',     gain: 0.085, oct: -12, pat: pat('0.......4...2...') },
      lead: { wave: 'triangle', gain: 0.050, oct: 12,  pat: pat('....4.2....7..4.') },
      perc: null
    },

    /* zone b — the castle. A drone with a bell over it. The bar
       chords barely move because the room barely does. */
    castle: {
      bpm: 66, root: 50, scale: PHRY, chords: [0, 0, 1, 0], base: 0.5,
      pad:  { wave: 'sawtooth', gain: 0.022, oct: -12 },
      bass: { wave: 'sine',     gain: 0.095, oct: -12, pat: pat('0.......0.......') },
      lead: { wave: 'sine',     gain: 0.045, oct: 24,  pat: pat('......4.....2...') },
      perc: null
    },

    /* zone d — the city. The first track with a pulse in it. */
    city: {
      bpm: 104, root: 48, scale: DORI, chords: [0, 3, 4, 3], base: 0.8,
      pad:  { wave: 'triangle', gain: 0.024, oct: 0 },
      bass: { wave: 'square',   gain: 0.070, oct: -12, pat: pat('0...4...2...4...') },
      lead: { wave: 'square',   gain: 0.038, oct: 12,  pat: pat('0.2.4.2.7.4.2.0.') },
      perc: { gain: 0.085, pat: pat0('k.h.s.h.k.h.s.h.') }
    },

    /* zone e — home. The cute is allowed out here and nowhere else.
       Major, but the sixth degree keeps pulling it back to wistful. */
    home: {
      bpm: 84, root: 53, scale: MAJR, chords: [0, 3, 4, 5], base: 0.8,
      pad:  { wave: 'triangle', gain: 0.030, oct: 0 },
      bass: { wave: 'sine',     gain: 0.080, oct: -12, pat: pat('0.......2...4...') },
      lead: { wave: 'triangle', gain: 0.048, oct: 12,  pat: pat('..4...2...0...7.') },
      perc: { gain: 0.050, pat: pat0('k.....h...k...h.') }
    },

    /* zone g — the prize floor. A game show that has been running
       unattended for some time. */
    prize: {
      bpm: 124, root: 55, scale: MAJR, chords: [0, 4, 5, 3], base: 0.9,
      pad:  { wave: 'square',   gain: 0.018, oct: 0 },
      bass: { wave: 'square',   gain: 0.070, oct: -12, pat: pat('0.0.4.4.2.2.4.4.') },
      lead: { wave: 'square',   gain: 0.040, oct: 12,  pat: pat('4.2.0.2.4.2.7.4.') },
      perc: { gain: 0.090, pat: pat0('k.h.s.h.k.h.s.hh') }
    },

    /* zone k — the storm. Tense, and the pad is doing the tensing. */
    storm: {
      bpm: 96, root: 52, scale: AEOL, chords: [0, 6, 5, 4], base: 0.9,
      pad:  { wave: 'sawtooth', gain: 0.020, oct: 0 },
      bass: { wave: 'square',   gain: 0.080, oct: -12, pat: pat('0.0.....4.4.2...') },
      lead: { wave: 'triangle', gain: 0.042, oct: 12,  pat: pat('....7...4...2...') },
      perc: { gain: 0.080, pat: pat0('k..hk..hs..hk.hh') }
    },

    /* Calamitas. Starts at half strength on purpose — the lead and
       the drums are what she takes off you as the fight turns. */
    scal: {
      bpm: 148, root: 45, scale: HARM, chords: [0, 0, 5, 4], base: 0.45,
      pad:  { wave: 'sawtooth', gain: 0.018, oct: 0 },
      bass: { wave: 'square',   gain: 0.085, oct: -12, pat: pat('00.00.0.00.00.0.') },
      lead: { wave: 'square',   gain: 0.040, oct: 12,  pat: pat('7.4.2.4.7.9.7.4.') },
      perc: { gain: 0.095, pat: pat0('k.hks.hkk.hks.hh') },
      boss: 'scal'
    },

    /* Polterghast. Faster, and phrygian dominant so the second scale
       degree sits a semitone off the root the entire time. */
    polt: {
      bpm: 158, root: 48, scale: PHDM, chords: [0, 1, 0, 4], base: 0.5,
      pad:  { wave: 'sawtooth', gain: 0.018, oct: 0 },
      bass: { wave: 'square',   gain: 0.085, oct: -12, pat: pat('0.0.0.0.4.4.2.2.') },
      lead: { wave: 'square',   gain: 0.038, oct: 12,  pat: pat('0.4.7.4.b.7.4.2.') },
      perc: { gain: 0.095, pat: pat0('khhkshhkkhhkshhh') },
      boss: 'polt',
      vol: 5.6            /* this fight plays over its own loud cues */
    },

    /* Exo Mechs (P1-26). Eight bars: the second four answer the first
       (pat8 fields, picked by schedule). Phases derive exo.1..6 on top. */
    exo: {
      bpm: 162, root: 43, scale: HARM, chords: [0, 0, 3, 4, 0, 0, 5, 4], base: 0.55,
      pad:  { wave: 'sawtooth', gain: 0.018, oct: 0 },
      bass: { wave: 'square',   gain: 0.085, oct: -12, pat: pat('00.00.0.00.00.0.'), pat8: pat('00.00.0.03.32.0.') },
      lead: { wave: 'square',   gain: 0.040, oct: 12,  pat: pat('7.4.2.4.9.b.9.7.'), pat8: pat('7.4.2.4.e.d.b.9.') },
      perc: { gain: 0.095, pat: pat0('k.hks.hkk.hks.hh'), pat8: pat0('khhkshhkkhskshhh') },
      boss: 'exo'
    },

    /* Draedon. Faster than everything else; the campaign's last tempo. */
    draedon: {
      bpm: 172, root: 46, scale: PHDM, chords: [0, 1, 0, 4, 0, 1, 5, 4], base: 0.6,
      pad:  { wave: 'sawtooth', gain: 0.018, oct: 0 },
      bass: { wave: 'square',   gain: 0.085, oct: -12, pat: pat('0.0.0.0.4.4.2.2.'), pat8: pat('0.0.3.3.4.4.2.2.') },
      lead: { wave: 'square',   gain: 0.040, oct: 12,  pat: pat('0.4.7.4.b.7.4.2.'), pat8: pat('0.4.7.9.b.d.b.7.') },
      perc: { gain: 0.095, pat: pat0('khhkshhkkhhkshhh'), pat8: pat0('k.hks.hkkhks.hhh') },
      boss: 'draedon'
    },

    /* Acts I-III and the bullet room: quiet beds, own key and tempo. */
    page:    { bpm: 72, root: 53, scale: DORI, chords: [0, 3, 0, 4], base: 0.4,
      pad: { wave: 'triangle', gain: 0.02, oct: 0 },
      bass: { wave: 'sine', gain: 0.05, oct: -12, pat: pat('0.......4...2...') },
      lead: { wave: 'triangle', gain: 0.025, oct: 12, pat: pat('..4...2...0...7.') } },
    dark:    { bpm: 60, root: 45, scale: PHRY, chords: [0, 0, 1, 0], base: 0.3,
      pad: { wave: 'sine', gain: 0.02, oct: -12 },
      bass: { wave: 'sine', gain: 0.06, oct: -12, pat: pat('0.......0.......') } },
    console: { bpm: 112, root: 57, scale: MAJR, chords: [0, 3, 4, 0], base: 0.4,
      pad: { wave: 'triangle', gain: 0.018, oct: 0 },
      bass: { wave: 'triangle', gain: 0.04, oct: -12, pat: pat('0...4...2...4...') },
      lead: { wave: 'square', gain: 0.02, oct: 12, pat: pat('0.2.4.2.7.4.2.0.') } },
    bullet:  { bpm: 132, root: 50, scale: AEOL, chords: [0, 5, 3, 4], base: 0.6,
      pad: { wave: 'sawtooth', gain: 0.012, oct: -12 },
      bass: { wave: 'square', gain: 0.04, oct: -12, pat: pat('0.0.4.4.2.2.4.4.') },
      lead: { wave: 'triangle', gain: 0.03, oct: 12, pat: pat('4.2.0.2.4.2.7.4.') } },

    /* zone s — the village at night. Calm kora-like plucks, low hand
       drum, and long gaps so the night air has room to breathe. */
    savanna: {
      bpm: 72, root: 55, scale: MAJR, chords: [0, 5, 3, 0], base: 0.8,
      pad:  { wave: 'triangle', gain: 0.022, oct: 0, lp: 900 },
      bass: { wave: 'triangle', gain: 0.072, oct: -12, env: 'pluck', pat: pat('0.......4.......'), pat8: pat('0.......2.......') },
      lead: { wave: 'triangle', gain: 0.056, oct: 12,  env: 'pluck', dur: 2.2, pat: pat('0.2.4.......5...'), pat8: pat('4.2.1.......0...') },
      perc: { gain: 0.078, pat: pat0('t.......t...t...'), pat8: pat0('t...........t.t.') }
    },

    /* lockdown chase in the village: same kora motif, faster, one held
       low note underneath. Peace returns when finale_seen is set. */
    savanna_alarm: {
      bpm: 118, root: 55, scale: MAJR, chords: [0, 5, 3, 0], base: 0.9,
      drone: { wave: 'sawtooth', gain: 0.020, oct: -24, deg: 0, lp: 260 },
      pad:   { wave: 'sawtooth', gain: 0.008, oct: -12, lp: 650 },
      bass:  { wave: 'triangle', gain: 0.050, oct: -12, env: 'pluck', pat: pat('0.0.4.0.0.0.4.0.') },
      lead:  { wave: 'triangle', gain: 0.036, oct: 12,  env: 'pluck', dur: 1.6, pat: pat('0.2.4.......5...'), pat8: pat('4.2.1.......0...') },
      perc:  { gain: 0.058, pat: pat0('t.h.t.t.k.h.t.hh'), pat8: pat0('t.hkt.t.k.hkt.hh') }
    },

    /* the underground rail stop under the village (standalone tileset). */
    station: {
      bpm: 64, root: 50, scale: DORI, chords: [0, 0, 5, 4], base: 0.6,
      pad:  { wave: 'triangle', gain: 0.028, oct: -12, lp: 700 },
      bass: { wave: 'sine',     gain: 0.095, oct: -12, pat: pat('0.......0.......') },
      lead: { wave: 'sine',     gain: 0.054, oct: 12,  env: 'bell', dur: 2.6, pat: pat('....4.......2...') },
      perc: null
    },

    /* zone p — the tavern. Warm hearthside strings and a gentle brush. */
    tavern: {
      bpm: 92, root: 53, scale: MAJR, chords: [0, 4, 5, 3], base: 0.8,
      pad:  { wave: 'triangle', gain: 0.024, oct: 0, lp: 1000 },
      bass: { wave: 'sine',     gain: 0.072, oct: -12, pat: pat('0...4...2...4...') },
      lead: { wave: 'triangle', gain: 0.048, oct: 12,  env: 'pluck', dur: 1.9, pat: pat('0.2.4...2.0.4...') },
      perc: { gain: 0.056, pat: pat0('t...h...t...h...') }
    },

    /* outside the giant lab: wide cold drone, a far three-note horn. */
    x_yard: {
      bpm: 56, root: 45, scale: AEOL, chords: [0, 0, 5, 0], base: 0.8,
      drone: { wave: 'sawtooth', gain: 0.024, oct: -24, deg: 0, lp: 300, detune: 7, wide: true },
      pad:   { wave: 'triangle', gain: 0.018, oct: -12, lp: 680 },
      bass:  { wave: 'sine',     gain: 0.055, oct: -12, pat: pat('0...............'), pat8: pat('0.......4.......') },
      lead:  { wave: 'sawtooth', gain: 0.043, oct: 0,   env: 'horn', lp: 620, dur: 4.5, pat: pat('0...4...2.......'), pat8: pat('................') },
      perc:  null
    },

    /* the hangar gallery, airlock, spiral shaft and dais. */
    x_hangar: {
      bpm: 78, root: 43, scale: PHRY, chords: [0, 0, 1, 0], base: 0.8,
      drone: { wave: 'sawtooth', gain: 0.020, oct: -24, deg: 0, lp: 240 },
      pad:   { wave: 'triangle', gain: 0.022, oct: 0,   lp: 900 },
      bass:  { wave: 'square',   gain: 0.048, oct: -12, lp: 420, pat: pat('0.......0...1...') },
      lead:  { wave: 'sine',     gain: 0.042, oct: 12,  env: 'bell', dur: 2.2, pat: pat('....4.......0...'), pat8: pat('....7.......4...') },
      perc:  { gain: 0.046, pat: pat0('k.......h.......') }
    },

    /* wing: steel (Thanatos). Anvil rhythm. */
    x_steel: {
      bpm: 108, root: 43, scale: HARM, chords: [0, 0, 5, 4], base: 0.8,
      pad:  { wave: 'sawtooth', gain: 0.015, oct: -12, lp: 680 },
      bass: { wave: 'square',   gain: 0.058, oct: -12, lp: 520, pat: pat('0...0...0.2.4...') },
      lead: { wave: 'triangle', gain: 0.044, oct: 12,  env: 'anvil', dur: 2.0, pat: pat('0..0..4.0..0..7.') },
      perc: { gain: 0.082, pat: pat0('a..a..a.k.a.a..k'), pat8: pat0('a..a..a.k.a.aa.k') },
      action: {
        bass: { wave: 'square', gain: 0.048, oct: -12, lp: 600, pat: pat('00.00.0.00.04.2.') },
        perc: { gain: 0.068, pat: pat0('k.hks.aak.hks.aa') }
      }
    },

    /* wing: hands (Ares). Heavy 4-count. */
    x_hands: {
      bpm: 96, root: 41, scale: PHDM, chords: [0, 1, 0, 4], base: 0.8,
      pad:  { wave: 'sawtooth', gain: 0.017, oct: -12, lp: 720 },
      bass: { wave: 'square',   gain: 0.068, oct: -12, lp: 460, pat: pat('0...0...0...0...'), pat8: pat('0...0...4...2...') },
      lead: { wave: 'sawtooth', gain: 0.044, oct: 0,   env: 'horn', lp: 780, dur: 2.2, pat: pat('0...4...1...0...') },
      perc: { gain: 0.094, pat: pat0('H...H...H...H...'), pat8: pat0('H...H...H...H.h.') },
      action: {
        bass: { wave: 'square', gain: 0.046, oct: -12, lp: 580, pat: pat('0.0.0.0.4.2.1.0.') },
        perc: { gain: 0.066, pat: pat0('H.h.s.h.H.h.s.hh') }
      }
    },

    /* wing: eyes (Artemis & Apollo). Glass arpeggio in two voices that answer. */
    x_eyes: {
      bpm: 112, root: 48, scale: HARM, chords: [0, 3, 5, 4], base: 0.8,
      pad:   { wave: 'triangle', gain: 0.027, oct: 0,   lp: 1500 },
      bass:  { wave: 'sine',     gain: 0.098, oct: -12, pat: pat('0.......4.......') },
      lead:  { wave: 'sine',     gain: 0.065, oct: 12,  env: 'bell', dur: 1.8, pan: -0.45, pat: pat('0.2.4.7.........'), pat8: pat('7.4.2.0.........') },
      lead2: { wave: 'triangle', gain: 0.056, oct: 24,  env: 'bell', dur: 1.6, pan:  0.45, pat: pat('........4.7.9.7.'), pat8: pat('........9.7.4.2.') },
      perc:  null,
      action: {
        bass: { wave: 'square', gain: 0.052, oct: -12, lp: 560, pat: pat('0.0.4.4.2.2.4.0.') },
        perc: { gain: 0.072, pat: pat0('k.h.s.h.k.h.s.hh') }
      }
    },

    /* the core hall: anvil, heavy 4-count, and glass arpeggio over a heartbeat. */
    x_core_hall: {
      bpm: 100, root: 43, scale: HARM, chords: [0, 0, 5, 4], base: 0.85,
      drone: { wave: 'sawtooth', gain: 0.020, oct: -24, deg: 0, lp: 220 },
      pad:   { wave: 'sawtooth', gain: 0.014, oct: -12, lp: 680 },
      bass:  { wave: 'square',   gain: 0.058, oct: -12, lp: 460, pat: pat('0...0...0...0...'), pat8: pat('0...0...4...2...') },
      lead:  { wave: 'sine',     gain: 0.038, oct: 24,  env: 'bell',  dur: 1.7, pan:  0.30, pat: pat('..2.4.7...4.7.9.'), pat8: pat('..4.7.9...9.7.4.') },
      lead2: { wave: 'triangle', gain: 0.036, oct: 12,  env: 'anvil', dur: 1.8, pan: -0.30, pat: pat('0..0..4.0..0..7.') },
      perc:  { gain: 0.090, pat: pat0('b.b.....b.b...a.'), pat8: pat0('b.b...a.b.b...a.') },
      action: {
        bass: { wave: 'square', gain: 0.048, oct: -12, lp: 600, pat: pat('00.00.0.03.32.0.') },
        perc: { gain: 0.068, pat: pat0('H.b.s.a.H.b.s.aa') }
      }
    },

    /* castle ramparts: organ and bell, a slow reading of the Scal motif
       (7-4-2-4-7-9-7-4 in A harmonic minor, chords [0, 0, 5, 4]). */
    b_ramparts: {
      bpm: 64, root: 45, scale: HARM, chords: [0, 0, 5, 4], base: 0.8,
      pad:  { wave: 'sawtooth', gain: 0.016, oct: -12, env: 'organ', lp: 880 },
      bass: { wave: 'triangle', gain: 0.046, oct: -12, env: 'organ', lp: 420, pat: pat('0.......0.......') },
      lead: { wave: 'sine',     gain: 0.030, oct: 24,  env: 'bell',  dur: 4.0, pat: pat('7...4...2...4...'), pat8: pat('7...9...7...4...') },
      perc: null
    },

    /* the finale's credits: quiet night bells over a warm pad. */
    credits: {
      bpm: 72, root: 53, scale: AEOL, chords: [0, 5, 3, 4], base: 0.8,
      pad:   { wave: 'triangle', gain: 0.024, oct: 0, lp: 1100 },
      bass:  { wave: 'sine',     gain: 0.068, oct: -12, pat: pat('0.......4...2...') },
      lead:  { wave: 'triangle', gain: 0.046, oct: 12,  env: 'bell', dur: 2.8, pat: pat('0...2...4...7...'), pat8: pat('9...7...4...2...') },
      lead2: { wave: 'sine',     gain: 0.024, oct: 24,  env: 'bell', dur: 2.2, pat: pat('......4.......2.'), pat8: pat('......7.......0.') },
      perc:  null
    },

    /* the old dungeon: Polterghast's own notes at half his speed, so you
       hear him long before the bone door. */
    dungeon: {
      bpm: 79, root: 48, scale: PHDM, chords: [0, 1, 0, 4], base: 0.8,
      drone: { wave: 'sawtooth', gain: 0.018, oct: -24, deg: 0, lp: 240 },
      pad:   { wave: 'triangle', gain: 0.020, oct: -12, lp: 760 },
      bass:  { wave: 'sine',     gain: 0.070, oct: -12, pat: pat('0.......4...2...') },
      lead:  { wave: 'sine',     gain: 0.042, oct: 12,  env: 'bell', dur: 2.6, pat: pat('0...4...7...4...'), pat8: pat('b...7...4...2...') },
      perc:  { gain: 0.050, pat: pat0('k.......t...k...') }
    },

    /* the mage: his shop and the card duel. A music box that is thinking. */
    mage: {
      bpm: 88, root: 50, scale: DORI, chords: [0, 3, 0, 4], base: 0.8,
      pad:   { wave: 'triangle', gain: 0.022, oct: 0, lp: 900 },
      bass:  { wave: 'triangle', gain: 0.060, oct: -12, env: 'pluck', pat: pat('0...4...0...2...') },
      lead:  { wave: 'triangle', gain: 0.046, oct: 12,  env: 'pluck', dur: 1.9, pat: pat('..4.2.7...4.0...'), pat8: pat('..7.9.4...2.4...') },
      lead2: { wave: 'sine',     gain: 0.022, oct: 24,  env: 'bell',  dur: 2.0, pat: pat('........4.......') },
      perc:  { gain: 0.040, pat: pat0('t.....h...t.h...') }
    },

    /* the ride. 120 bpm is cart.ts's own beat (30 frames): the hazards land on it. */
    cart: {
      bpm: 120, root: 40, scale: AEOL, chords: [0, 0, 5, 6], base: 0.9,
      pad:  { wave: 'sawtooth', gain: 0.014, oct: 0, lp: 900 },
      bass: { wave: 'square',   gain: 0.066, oct: 0,   lp: 520, pat: pat('0.00.00.0.00.42.') },
      lead: { wave: 'square',   gain: 0.034, oct: 24,  pat: pat('4...7.4.2...0.2.'), pat8: pat('7...9.7.4...2.4.') },
      perc: { gain: 0.085, pat: pat0('k.hhs.hhk.hhs.hh'), pat8: pat0('k.hhs.hhkkhhs.sh') }
    },

    /* the lower shaft: small bright steps in a deep place. */
    cel: {
      bpm: 100, root: 52, scale: DORI, chords: [0, 5, 3, 4], base: 0.85,
      pad:  { wave: 'triangle', gain: 0.024, oct: 0, lp: 1200 },
      bass: { wave: 'sine',     gain: 0.070, oct: -12, pat: pat('0.....0...4.....') },
      lead: { wave: 'triangle', gain: 0.040, oct: 12,  env: 'pluck', dur: 1.6, pat: pat('0.4.7.4.2.4.9.4.'), pat8: pat('0.4.b.9.7.4.2.4.') },
      perc: { gain: 0.050, pat: pat0('k...h.s.k.k.h.s.') }
    },

    /* the mountain, one score a chapter (mountain.ts names the one to play). */
    mtn_pine: {
      bpm: 88, root: 50, scale: AEOL, chords: [0, 5, 3, 4], base: 0.8,
      pad:  { wave: 'triangle', gain: 0.026, oct: 0, lp: 1100 },
      bass: { wave: 'sine',     gain: 0.070, oct: -12, pat: pat('0.......4.......') },
      lead: { wave: 'sine',     gain: 0.046, oct: 12,  env: 'bell', dur: 2.4, pat: pat('..4...2.....7...'), pat8: pat('..7...9.....4...') },
      perc: { gain: 0.040, pat: pat0('h.......h...h...') }
    },
    mtn_sun: {
      bpm: 102, root: 57, scale: MAJR, chords: [0, 3, 5, 4], base: 0.8,
      pad:  { wave: 'triangle', gain: 0.024, oct: -12, lp: 1000 },
      bass: { wave: 'triangle', gain: 0.062, oct: -24, env: 'pluck', pat: pat('0...4...2...4...') },
      lead: { wave: 'triangle', gain: 0.044, oct: 0,   env: 'pluck', dur: 2.0, pat: pat('0.2.4...7...4.2.') },
      perc: { gain: 0.045, pat: pat0('t...h...t...h.h.') }
    },
    mtn_ember: {
      bpm: 138, root: 45, scale: PHDM, chords: [0, 1, 0, 4], base: 0.9,
      pad:  { wave: 'sawtooth', gain: 0.015, oct: 0, lp: 700 },
      bass: { wave: 'square',   gain: 0.062, oct: -12, lp: 520, pat: pat('0.0.4.0.0.0.2.1.') },
      lead: { wave: 'square',   gain: 0.030, oct: 12,  pat: pat('7...4...2.1.0...'), pat8: pat('b...7...4.2.1...') },
      perc: { gain: 0.080, pat: pat0('k..hs..hk.khs.hh') }
    }
  };

  /* Generated district tilesets share their parent area's sound (so
     walking across a seam never restarts); register each key in TRACKS
     so every tileset has an entry when queried directly. */
  function aliasTrack(dst, src) {
    var s = TRACKS[src], t: any = {}, k;
    for (k in s) t[k] = s[k];
    TRACKS[dst] = t;
  }
  aliasTrack('wex_woods', 'woods');
  aliasTrack('wex_city', 'city');
  aliasTrack('wex_savanna', 'savanna');
  aliasTrack('wex_lab', 'x_hangar');

  /* Rooms whose own id picks a dedicated track over their tileset. */
  var ROOM_TRACK = {
    b_ramparts: 'b_ramparts',
    x_yard: 'x_yard',
    x_hangar: 'x_hangar',
    x_steel: 'x_steel',
    x_hands: 'x_hands',
    x_eyes: 'x_eyes',
    x_core_hall: 'x_core_hall'
  };

  /* Default dodge-chamber combat layer when a room has no custom one. */
  var DEFAULT_ACTION = {
    bass: { wave: 'square', gain: 0.056, oct: -12, lp: 560, pat: pat('0.0.4.4.2.2.4.0.') },
    perc: { gain: 0.082, pat: pat0('k.h.s.h.k.h.s.hh') }
  };

  /* Percussion patterns: letters (k, s, h). Function declaration, hoisted. */
  function pat0(s) {
    var a = [], i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charAt(i);
      a.push(c === '.' ? null : c);
    }
    return a;
  }

  /* ── layers audible per intensity. Pad and bass never leave. */
  var GATE = { pad: 0, bass: 0, lead: 0.34, lead2: 0.34, perc: 0.66 };

  /* ── audio plumbing ─────────────────────────────────────────────*/
  var actx = null, bus = null, duckG = null, noise = null;
  var comp: any = null, lp: any = null, heardIds: string[] = [], heardLoaded = false;
  /* Debugger hook: guarded, never a dependency. NEU.debugger is the API
     being built in parallel; settings.debug is the one live today. */
  function dbg(kind, msg, stack?) {
    try {
      var d: any = (NEU.debugger && NEU.debugger.log) ? NEU.debugger : (NEU.settings && NEU.settings.debug);
      if (d && d.log) d.log(kind, msg, stack);
    } catch (e) {}
  }
  function heardList(): string[] {
    if (!heardLoaded) { heardLoaded = true; try { var raw = NEU.save && NEU.save.flag ? NEU.save.flag('opt_music_heard') : null; if (raw) heardIds = String(raw).split(',').filter(function (x) { return !!x; }); } catch (e) {} }
    return heardIds;
  }
  function markHeard(id) { var l = heardList(); if (l.indexOf(id) < 0) { l.push(id); dbg('music-heard', id + ' (' + l.length + ')'); try { if (NEU.save && NEU.save.flag) NEU.save.flag('opt_music_heard', l.join(',')); } catch (e) {} } }
  var armed = false, pending = null, failed = false;

  function num(k, dflt) {
    var v = NEU.save && NEU.save.flag ? NEU.save.flag(k) : null;
    if (v === undefined || v === null || isNaN(v)) return dflt;
    return Math.max(0, Math.min(100, +v));
  }
  function vol() {
    /* master x music; either mute (or a zero slider) silences the bus */
    if (NEU.save && (NEU.save.flagged(K_MUTE) || NEU.save.flagged(K_MUSICMUTE))) return 0;
    return num(K_MASTER, 100) * num(K_VOL, DEFAULT_VOL) / 100;
  }
  function testTone() {
    arm();
    if (!actx || failed || !bus) { dbg('audio-test', 'no context'); return false; }
    try {
      var id = curId && TRACKS[curId] ? curId : 'woods';
      var tr = TRACKS[id];
      if (!tr) return false;
      var lg: any = {}, names = ['pad', 'bass', 'lead', 'lead2', 'perc', 'action'], i;
      for (i = 0; i < names.length; i++) { lg[names[i]] = actx.createGain(); lg[names[i]].gain.value = names[i] === 'action' ? 0 : 1; lg[names[i]].connect(bus); }
      var v: any = { tr: tr, lg: lg };
      var sd = stepDur(tr), t0 = actx.currentTime + 0.02;
      for (var st = 0; st < 64; st++) schedule(v, st, t0 + st * sd);   /* 4 bars of the current track */
      dbg('audio-test', 'tone ' + id);
      return true;
    } catch (e) { dbg('audio-test', 'failed: ' + (e && e.message), e && e.stack); return false; }
  }

  /* Ramp a param if the browser gives us one, set it if it does not.
     Worth the four lines: a partial AudioParam is exactly what a test
     stub hands you, and a hard throw here would take the whole module
     down over a volume change. */
  function ramp(p, v, secs) {
    if (!p) return;
    try {
      var t = actx.currentTime;
      if (p.cancelScheduledValues) p.cancelScheduledValues(t);
      if (p.setValueAtTime) p.setValueAtTime(typeof p.value === 'number' ? p.value : v, t);
      if (p.linearRampToValueAtTime) { p.linearRampToValueAtTime(v, t + secs); return; }
    } catch (e) {}
    try { p.value = v; } catch (e2) {}
  }

  function build() {
    if (actx || failed) return actx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { failed = true; return null; }
      actx = new AC();
      bus = actx.createGain();
      duckG = actx.createGain();
      bus.gain.value = (vol() / 100) * PEAK;
      /* If a conversation is already ducking when the context first
         builds, the duck must survive it. */
      duckG.gain.value = ducked ? DUCK : 1;
      duckG.connect(bus);
      comp = null;
      if (actx.createDynamicsCompressor) {
        try {
          comp = actx.createDynamicsCompressor();
          comp.threshold.value = -18; comp.knee.value = 24; comp.ratio.value = 6;
          comp.attack.value = 0.004; comp.release.value = 0.18;
          lp=actx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=22e3;bus.connect(lp);lp.connect(comp);comp.connect(actx.destination);
        } catch (e) { comp = null; dbg('audio-comp', 'compressor failed: ' + (e && e.message), e && e.stack); }
      }
      if (!comp) { bus.connect(actx.destination); dbg('audio-comp', actx.createDynamicsCompressor ? 'fallback: bus -> destination' : 'no compressor: bus -> destination'); }

      /* One second of white noise, made once. Every hat and snare in
         the game is a filtered slice of this buffer; allocating a new
         one per hit is how a boss fight starts stuttering. */
      var n = (actx.sampleRate * 1) | 0;
      noise = actx.createBuffer(1, Math.max(1, n), actx.sampleRate);
      var ch = noise.getChannelData(0);
      for (var i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    } catch (e) { failed = true; actx = null; }
    return actx;
  }

  /* ── gesture gate: no context, no sound, until a user gesture. */
  function arm() {
    var fresh = !armed;
    if (fresh) {
      armed = true;
      build();
      /* Safari: move Web Audio off the ringer channel. */
      try { if (navigator.audioSession)
              navigator.audioSession.type = 'playback'; } catch (e) {}
    }
    unlock(fresh);
  }
  addEventListener('pointerdown', arm, true);
  addEventListener('keydown', arm, true);
  /* passive: arm() never cancels a touch. */
  addEventListener('touchstart', arm, { capture: true, passive: true });
  /* pointerup/touchend are the activation triggers the spec names;
     the down-phase ones above are Safari leniency. Both fire on
     one tap, and a repeat costs nothing but coverage. */
  addEventListener('pointerup', arm, true);
  addEventListener('touchend', arm, true);

  /* Every gesture gets another swing: iOS spends touchstarts on
     scrolls without granting activation, so one failure must not
     be permanent. */
  function unlock(fresh) {
    if (!actx || failed) return;
    var parked = false;
    try { parked = actx.state === 'suspended'; } catch (e) {}
    if (parked) { dbg('audio-ctx', 'resume'); try { actx.resume(); } catch (e2) {} }
    if (fresh || parked) replay();
  }

  function replay() {
    var p = pending || curId;
    if (!p) return;
    /* play() set curId when it parked the request, so a straight
       replay would hit its own "same track" early exit and start
       silence. Clear it first. */
    pending = null; curId = null; play(p);
  }

  /* ── voices: one per track. Two only during a crossfade (own step counter each). */
  var voices = [];
  var curId = null;
  var ducked = false;
  var hpMax = {};
  var bossSec = {};                                  /* boss → section id, or 'end' */

  var SPB = 16;                                      /* steps per bar */
  function stepDur(tr) { return (60 / tr.bpm) / 4; } /* a 16th note   */

  function freq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* Degree → midi. Degrees run past the end of the scale on purpose:
     degree 7 is the root an octave up, degree 9 is the third above
     that, so a pattern can climb without a second array. */
  function note(tr, deg) {
    var L = tr.scale.length;
    var oct = Math.floor(deg / L);
    return tr.root + tr.scale[((deg % L) + L) % L] + 12 * oct;
  }

  /* Optional filter / pan chain placed once per layer: lg -> lp -> pan -> dest.
     Keeps per-note oscillators wired straight into lg (low CPU + clean tails). */
  function layerOut(dest, opt, extras) {
    var head = dest;
    if (opt && opt.pan && actx.createStereoPanner) {
      try {
        var pn = actx.createStereoPanner();
        pn.pan.value = opt.pan;
        pn.connect(head);
        head = pn;
        if (extras) extras.push(pn);
      } catch (e) {}
    }
    if (opt && opt.lp && actx.createBiquadFilter) {
      try {
        var f = actx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = opt.lp;
        f.connect(head);
        head = f;
        if (extras) extras.push(f);
      } catch (e2) {}
    }
    return head;
  }

  function disconnectList(list) {
    for (var i = 0; i < list.length; i++) {
      try { list[i].disconnect(); } catch (e) {}
    }
  }

  /* Every note is a fresh oscillator and gain. Once it has stopped, cut both
     out of the layer they were summed into, or each note leaves one more
     input behind on that layer for the rest of the track. */
  function tone(dest, wave, f, t, dur, peak, detune, opt?) {
    try {
      var env = opt && opt.env;
      var o = actx.createOscillator(), g = actx.createGain();
      var tail = dur, atk = 0.014, o2 = null, g2 = null;
      o.type = wave;
      o.frequency.setValueAtTime(f, t);
      if (detune && o.detune && o.detune.setValueAtTime) o.detune.setValueAtTime(detune, t);
      g.gain.setValueAtTime(0.0001, t);
      if (env === 'pluck') {
        atk = 0.004; tail = dur * 0.92;
        g.gain.exponentialRampToValueAtTime(peak, t + atk);
        g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
        o2 = actx.createOscillator(); g2 = actx.createGain();
        o2.type = 'sine'; o2.frequency.setValueAtTime(f * 2, t);
        g2.gain.setValueAtTime(0.0001, t);
        g2.gain.exponentialRampToValueAtTime(peak * 0.24, t + 0.003);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + tail * 0.45);
        o2.connect(g2); g2.connect(dest);
      } else if (env === 'bell') {
        atk = 0.003; tail = dur * 1.35;
        g.gain.exponentialRampToValueAtTime(peak, t + atk);
        g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
        o2 = actx.createOscillator(); g2 = actx.createGain();
        o2.type = 'sine'; o2.frequency.setValueAtTime(f * 2.004, t);
        g2.gain.setValueAtTime(0.0001, t);
        g2.gain.exponentialRampToValueAtTime(peak * 0.28, t + 0.003);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + tail * 0.72);
        o2.connect(g2); g2.connect(dest);
      } else if (env === 'horn') {
        atk = Math.min(0.16, dur * 0.22);
        g.gain.linearRampToValueAtTime(peak, t + atk);
        g.gain.exponentialRampToValueAtTime(peak * 0.72, t + dur * 0.65);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      } else if (env === 'organ') {
        atk = 0.032;
        var hold = Math.max(t + atk + 0.01, t + dur - 0.045);
        g.gain.linearRampToValueAtTime(peak, t + atk);
        g.gain.setValueAtTime(peak, hold);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      } else if (env === 'anvil') {
        atk = 0.002; tail = dur * 0.85;
        g.gain.exponentialRampToValueAtTime(peak, t + atk);
        g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
        o2 = actx.createOscillator(); g2 = actx.createGain();
        o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2.756, t);
        g2.gain.setValueAtTime(0.0001, t);
        g2.gain.exponentialRampToValueAtTime(peak * 0.45, t + 0.002);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + tail * 0.55);
        o2.connect(g2); g2.connect(dest);
      } else {
        g.gain.exponentialRampToValueAtTime(peak, t + atk);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }
      o.connect(g); g.connect(dest);
      o.onended = function () {
        try { o.disconnect(); g.disconnect(); } catch (e) {}
        if (o2) try { o2.disconnect(); g2.disconnect(); } catch (e2) {}
      };
      o.start(t); o.stop(t + tail + 0.03);
      if (o2) { o2.start(t); o2.stop(t + tail + 0.03); }
    } catch (e) {}
  }

  /* Same rule as tone(): a hit's nodes are cut out when its source ends. */
  function drum(dest, kind, t, gain) {
    try {
      /*jitter noise pitch so hits don't stack.*/
      if (kind === 'k' || kind === 'H' || kind === 't' || kind === 'b') {
        var o = actx.createOscillator(), g = actx.createGain();
        var f0 = 150, f1 = 46, len0 = 0.15, p0 = 0.11, pk = gain;
        if (kind === 'H') { f0 = 118; f1 = 36; len0 = 0.22; p0 = 0.16; pk = gain * 1.05; }
        else if (kind === 't') { f0 = 110; f1 = 62; len0 = 0.22; p0 = 0.14; pk = gain * 0.92; }
        else if (kind === 'b') { f0 = 84; f1 = 40; len0 = 0.16; p0 = 0.11; pk = gain * 0.95; }
        o.type = 'sine';
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f1, t + p0);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(pk, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len0);
        o.connect(g); g.connect(dest);
        o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (e) {} };
        o.start(t); o.stop(t + len0 + 0.02);
        return;
      }
      if (kind === 'a') {
        /* anvil clang: two inharmonic partials + short metallic ping */
        var oa = actx.createOscillator(), ob = actx.createOscillator(), ga = actx.createGain(), gb = actx.createGain();
        oa.type = 'triangle'; ob.type = 'sine';
        oa.frequency.setValueAtTime(520, t);
        ob.frequency.setValueAtTime(1432, t);
        ga.gain.setValueAtTime(0.0001, t); ga.gain.linearRampToValueAtTime(gain * 0.62, t + 0.002); ga.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        gb.gain.setValueAtTime(0.0001, t); gb.gain.linearRampToValueAtTime(gain * 0.34, t + 0.002); gb.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
        oa.connect(ga); ga.connect(dest); ob.connect(gb); gb.connect(dest);
        oa.onended = function () { try { oa.disconnect(); ga.disconnect(); ob.disconnect(); gb.disconnect(); } catch (e) {} };
        oa.start(t); ob.start(t); oa.stop(t + 0.28); ob.stop(t + 0.20);
        return;
      }
      var s = actx.createBufferSource(); s.buffer = noise;
      s.playbackRate.value = 1 + (Math.random() * 0.1 - 0.05);
      var f = actx.createBiquadFilter();
      var ng = actx.createGain();
      var len = kind === 's' ? 0.13 : 0.045;
      f.type = 'highpass';
      f.frequency.value = kind === 's' ? 1400 : 7200;
      ng.gain.setValueAtTime(gain * (kind === 's' ? 0.9 : 0.34), t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + len);
      s.connect(f); f.connect(ng); ng.connect(dest);
      s.onended = function () { try { s.disconnect(); f.disconnect(); ng.disconnect(); } catch (e) {} };
      s.start(t); s.stop(t + len + 0.02);
    } catch (e) {}
  }

  /* Continuous held low note for tracks with `drone`. Lives on the voice. */
  function startDrone(v, t0, stopAt?) {
    var tr = v.tr, dr = tr.drone;
    if (!dr || !v.lg.pad || !actx) return;
    try {
      var dg = actx.createGain(), extras = [];
      var dest = layerOut(v.lg.pad, { lp: dr.lp }, extras);
      var f0 = freq(note(tr, dr.deg || 0) + dr.oct);
      var oscs = [], pans = dr.wide ? [-0.65, 0.65] : [0], i, o, pn, d;
      dg.gain.setValueAtTime(0.0001, t0);
      dg.gain.linearRampToValueAtTime(dr.gain, t0 + (stopAt ? 0.02 : 0.35));
      if (stopAt) {
        dg.gain.setValueAtTime(dr.gain, Math.max(t0 + 0.03, stopAt - 0.04));
        dg.gain.linearRampToValueAtTime(0.0001, stopAt);
      }
      dg.connect(dest);
      for (i = 0; i < pans.length; i++) {
        o = actx.createOscillator();
        o.type = dr.wave;
        o.frequency.setValueAtTime(f0, t0);
        d = dr.detune ? (i === 0 ? -dr.detune : dr.detune) : 0;
        if (d && o.detune && o.detune.setValueAtTime) o.detune.setValueAtTime(d, t0);
        if (dr.wide && actx.createStereoPanner) {
          pn = actx.createStereoPanner();
          pn.pan.value = pans[i];
          o.connect(pn); pn.connect(dg);
          oscs.push(o, pn);
        } else {
          o.connect(dg);
          oscs.push(o);
        }
        o.start(t0);
        if (stopAt) o.stop(stopAt + 0.02);
      }
      v.drone = { oscs: oscs, g: dg, extras: extras };
    } catch (e) {}
  }

  function stopDrone(v, t) {
    if (!v.drone) return;
    var dr = v.drone, i;
    v.drone = null;
    try {
      if (dr.g && dr.g.gain) {
        dr.g.gain.cancelScheduledValues(t);
        dr.g.gain.setValueAtTime(typeof dr.g.gain.value === 'number' ? Math.max(0.0001, dr.g.gain.value) : 0.0001, t);
        dr.g.gain.linearRampToValueAtTime(0.0001, t + FADE);
      }
      for (i = 0; i < dr.oscs.length; i++) {
        if (dr.oscs[i].stop) {
          dr.oscs[i].stop(t + FADE + 0.05);
        }
      }
      setTimeout(function () {
        disconnectList(dr.oscs);
        try { dr.g.disconnect(); } catch (e) {}
        disconnectList(dr.extras);
      }, (FADE + 0.25) * 1000);
    } catch (e) {}
  }

  /* One step of one voice, stamped at an exact context time. */
  function schedule(v, step, t) {
    var tr = v.tr, sd = stepDur(tr);
    var bar = Math.floor(step / SPB) % tr.chords.length;
    var idx = step % SPB;
    var croot = tr.chords[bar];
    /* 8-bar variation: bars 5-8 answer bars 1-4 where a track carries pat8 */
    var alt = Math.floor(step / SPB) % 8 >= 4;
    var bp = alt && tr.bass && tr.bass.pat8 ? tr.bass.pat8 : tr.bass && tr.bass.pat;
    var lp = alt && tr.lead && tr.lead.pat8 ? tr.lead.pat8 : tr.lead && tr.lead.pat;
    var l2p = alt && tr.lead2 && tr.lead2.pat8 ? tr.lead2.pat8 : tr.lead2 && tr.lead2.pat;
    var pp = alt && tr.perc && tr.perc.pat8 ? tr.perc.pat8 : tr.perc && tr.perc.pat;
    var act = tr.action || DEFAULT_ACTION;

    /* The pad is one chord per bar, not one per step — a sustained
       voice re-triggered sixteen times a bar is a buzz, not a pad. */
    if (idx === 0 && tr.pad) {
      var barLen = SPB * sd;
      for (var c = 0; c < 3; c++) {
        var d = croot + c * 2;
        tone(v.lg.pad, tr.pad.wave, freq(note(tr, d) + tr.pad.oct),
             t, barLen * 0.98, tr.pad.gain / (c + 1.2), c === 1 ? 6 : -5, tr.pad);
      }
    }

    if (tr.bass && bp && bp[idx] !== null && bp[idx] !== undefined)
      tone(v.lg.bass, tr.bass.wave,
           freq(note(tr, croot + bp[idx]) + tr.bass.oct),
           t, sd * (tr.bass.dur || 1.7), tr.bass.gain, 0, tr.bass);

    if (tr.lead && lp && lp[idx] !== null && lp[idx] !== undefined)
      tone(v.lg.lead, tr.lead.wave,
           freq(note(tr, croot + lp[idx]) + tr.lead.oct),
           t, sd * (tr.lead.dur || 1.4), tr.lead.gain, 0, tr.lead);

    if (tr.lead2 && l2p && l2p[idx] !== null && l2p[idx] !== undefined && v.lg.lead2)
      tone(v.lg.lead2, tr.lead2.wave,
           freq(note(tr, croot + l2p[idx]) + tr.lead2.oct),
           t, sd * (tr.lead2.dur || 1.4), tr.lead2.gain, 0, tr.lead2);

    if (tr.perc && pp && pp[idx]) drum(v.lg.perc, pp[idx], t, tr.perc.gain);

    if (v.lg.action && act) {
      var abp = alt && act.bass && act.bass.pat8 ? act.bass.pat8 : act.bass && act.bass.pat;
      var app = alt && act.perc && act.perc.pat8 ? act.perc.pat8 : act.perc && act.perc.pat;
      if (act.bass && abp && abp[idx] !== null && abp[idx] !== undefined)
        tone(v.lg.action, act.bass.wave,
             freq(note(tr, croot + abp[idx]) + act.bass.oct),
             t, sd * (act.bass.dur || 1.5), act.bass.gain, 0, act.bass);
      if (act.perc && app && app[idx]) drum(v.lg.action, app[idx], t, act.perc.gain);
    }
  }

  function makeVoice(id) {
    var tr = TRACKS[id];
    var v: any = { id: id, tr: tr, step: 0, at: 0, g: null, lg: {}, extras: [], dying: false, drone: null };
    if (!actx) return v;
    try {
      v.g = actx.createGain();
      v.g.gain.value = 0.0001;
      v.g.connect(duckG);
      var names = ['pad', 'bass', 'lead', 'lead2', 'perc', 'action'], i;
      for (i = 0; i < names.length; i++) {
        var lg = actx.createGain();
        lg.gain.value = 0;
        lg.connect(layerOut(v.g, names[i] === 'action' ? null : tr[names[i]], v.extras));
        v.lg[names[i]] = lg;
      }
      v.at = actx.currentTime + 0.06;
      if (tr.drone) startDrone(v, v.at);
    } catch (e) {}
    return v;
  }

  /* Dodge-room combat layer: on while a chamber is live, off when won or dead. */
  function dodgeLive() {
    var w = NEU.gfx && NEU.gfx.walk;
    if (!w || !w.live) return false;
    if (w.sim && (w.sim.won || w.sim.dead)) return false;
    return true;
  }

  /* ── intensity: zones rest; bosses climb with phase and HP lost. Max HP = first reading. */
  function intensity(v) {
    var tr = v.tr;
    if (!tr.boss) return tr.base;
    /* Polterghast has two fights: the soul fight's module sits idle while he is up in the dungeon */
    var b = tr.boss === 'polt' && dungeonFight() ? { phase: NEU.dgnPolt.phase + 1, hp: NEU.dgnPolt.boss.hp } : NEU[tr.boss];
    if (!b) return tr.base;
    var ph = typeof b.phase === 'number' ? b.phase : 1;
    var hp = typeof b.hp === 'number' ? b.hp : null;
    if (hp !== null) {
      if (hpMax[tr.boss] == null || hp > hpMax[tr.boss]) hpMax[tr.boss] = hp;
    }
    var lost = 0;
    if (hp !== null && hpMax[tr.boss]) lost = 1 - (hp / hpMax[tr.boss]);
    var x = tr.base + (ph - 1) * 0.22 + lost * 0.36;
    return Math.max(0, Math.min(1, x));
  }

  function applyLayers(v) {
    if (!v.g) return;
    var x = intensity(v);
    v.x = x;
    var names = ['pad', 'bass', 'lead', 'lead2', 'perc'], i;
    for (i = 0; i < names.length; i++) {
      var n = names[i];
      if (!v.lg[n]) continue;
      var want = (v.tr[n] || n === 'pad') && x >= GATE[n] ? 1 : 0;
      if (v.dying) want = 0;
      if (v.lgWant && v.lgWant[n] === want) continue;
      v.lgWant = v.lgWant || {};
      v.lgWant[n] = want;
      ramp(v.lg[n].gain, want, 0.9);      /* layers arrive, never snap */
    }
    if (v.lg.action) {
      var wantA = !v.dying && !v.tr.boss && dodgeLive() ? 1 : 0;
      if (!v.lgWant || v.lgWant.action !== wantA) {
        v.lgWant = v.lgWant || {};
        v.lgWant.action = wantA;
        ramp(v.lg.action.gain, wantA, wantA ? 0.55 : 0.9);
      }
    }
  }

  /* ── the scheduler ──────────────────────────────────────────────*/
  var timer = null;

  function tick() {
    if (!actx || !voices.length) return;
    var now;
    try { now = actx.currentTime; } catch (e) { return; }

    for (var i = voices.length - 1; i >= 0; i--) {
      var v = voices[i];
      if (v.endAt && now >= v.endAt) v.dead = true;
      if (v.dead) { if (v.extras && v.extras.length) disconnectList(v.extras); voices.splice(i, 1); continue; }
      if (!v.g) continue;

      /* Background tabs stall the interval: realign to the next bar, don't catch up. */
      if (v.at < now - 0.5) {
        v.at = now + 0.06;
        v.step = Math.ceil(v.step / SPB) * SPB;
      }

      var sd = stepDur(v.tr), guard = 0;
      while (v.at < now + LOOK && guard++ < 256) {
        schedule(v, v.step, v.at);
        v.step++;
        v.at += sd;
      }
      applyLayers(v);
    }
  }

  function startTimer() {
    if (timer !== null) return;
    timer = setInterval(tick, TICK);
  }
  function stopTimer() {
    if (timer === null) return;
    clearInterval(timer); timer = null;
  }

  /* ── play / stop ────────────────────────────────────────────────*/
  function play(id) {
    if (id && !TRACKS[id]) return false;
    if (id === curId) return true;              /* same zone: do nothing */
    if ((id || null) !== (curId || null)) dbg('music-track', (curId || '-') + ' -> ' + (id || '-'));
    if (id) markHeard(id);

    if (!armed) { pending = id; curId = id; return false; }
    if (!build()) { curId = id; return false; }

    var i;
    for (i = 0; i < voices.length; i++) {
      voices[i].dying = true;
      applyLayers(voices[i]);
      stopDrone(voices[i], actx.currentTime);
      ramp(voices[i].g && voices[i].g.gain, 0.0001, FADE);
      /* tick() reaps it on the audio clock: timers stall in hidden tabs. */
      voices[i].endAt = actx.currentTime + FADE + 0.2;
    }

    curId = id;
    if (!id) { stopSoon(); return true; }

    /* new fight, not a new boss section: sections keep the same max */
    if (TRACKS[id].boss && id === TRACKS[id].boss) hpMax[TRACKS[id].boss] = null;

    var nv = makeVoice(id);
    voices.push(nv);
    applyLayers(nv);
    ramp(nv.g && nv.g.gain, nv.tr.vol || 1, FADE);
    startTimer();
    return true;
  }

  /* Let the tail of the outgoing voice ring out before the scheduler
     shuts down, or the crossfade ends in a cut. */
  function stopSoon() {
    setTimeout(function () {
      if (curId) return;                        /* something started again */
      voices = [];
      stopTimer();
    }, FADE * 1000 + 300);
  }

  /* Bus follows the save file: the level, or zero while muted. */
  function follow() {
    if (bus) { var g = (vol() / 100) * PEAK; dbg('music-gain', g.toFixed(3)); ramp(bus.gain, g, 0.15); }
  }

  function setVolume(v) {
    v = Math.max(0, Math.min(100, Math.round(+v || 0)));
    if (NEU.save && NEU.save.flag) NEU.save.flag(K_VOL, v);
    follow();
    return v;
  }

  /* ── ducking ────────────────────────────────────────────────────
     The dialogue box is the whole point of most of this game and the
     blips are quiet by design. Reading #tbox directly keeps sans.js
     the single source of truth about whether anyone is talking. */
  function talking() {
    var t = document.getElementById('tbox');
    return !!(t && !t.hidden);
  }

  function duck(on) {
    on = !!on;
    if (on === ducked) return;
    ducked = on;
    /* Quick in so the line lands; slow out so the bed does not jump. */
    if (duckG) ramp(duckG.gain, on ? DUCK : 1, on ? 0.12 : 0.5);
  }

  /* Lockdown chase alarm for the village; peace returns once finale_seen is set. */
  function villageAlarm() {
    if (NEU.save && NEU.save.flagged && NEU.save.flagged('finale_seen')) return false;
    if (NEU.chase && NEU.chase.hunting && NEU.chase.hunting()) return true;
    if (NEU.save && NEU.save.flagged) {
      if (NEU.save.flagged('s_lockdown')) return true;
      if (NEU.save.flagged('draedon_won') && !NEU.save.flagged('s_figure')) return true;
    }
    return false;
  }

  function dungeonFight() { return !!(NEU.dgnPolt && NEU.dgnPolt.on && NEU.dgnPolt.on()); }
  /* the scenes that cover the room under them: minigames, then platform levels */
  function sceneTrack() {
    function on(m) { return !!m && (typeof m.running === 'function' ? m.running() : m.running); }
    if (on(NEU.cards) || on(NEU.mage)) return 'mage';
    if (on(NEU.celMode)) return 'cel';
    if (on(NEU.cart) && NEU.cart.state && NEU.cart.state.phase !== 'done') return 'cart';   /* a finished ride waits under the lift */
    if (!on(NEU.plat)) return null;
    return /^[mhv]\d/.test(NEU.plat.levelId()) && NEU.mountain ? NEU.mountain.musicSection : 'dungeon';
  }

  /* ── director: most specific first. Rhythm game returns silence (its own tempo fights). */
  function pick() {
    if (NEU.rhythm && NEU.rhythm.running) return null;
    var bs = ['scal', 'polt', 'exo', 'draedon'], bi, bb;
    for (bi = 0; bi < bs.length; bi++) {
      bb = bs[bi];
      if (!(NEU[bb] && NEU[bb].running) && !(bb === 'polt' && dungeonFight())) { bossSec[bb] = null; continue; }
      return bossSec[bb] === 'end' ? null : bossSec[bb] || bb;
    }
    if (NEU.finale && NEU.finale.state &&
        (NEU.finale.state.phase === 'credits' || NEU.finale.state.phase === 'last')) return 'credits';
    if (NEU.quiz && NEU.quiz.running) return 'prize';
    if (NEU.craft && NEU.craft.running) return 'home';
    var sc = sceneTrack();
    if (sc) return sc;
    if (NEU.engine && NEU.engine.running) {
      var wh = NEU.engine.where ? NEU.engine.where() : null;
      if (wh && typeof wh.room === 'string' && ROOM_TRACK[wh.room]) return ROOM_TRACK[wh.room];
      var rm = NEU.engine.room;
      if (typeof rm === 'string' && ROOM_TRACK[rm]) return ROOM_TRACK[rm];
      var z = NEU.engine.zone ? NEU.engine.zone() : null;
      if (!z) return null;
      if (z === 'savanna' || z === 'wex_savanna') return villageAlarm() ? 'savanna_alarm' : 'savanna';
      if (z === 'exo' || z === 'wex_lab') return 'x_hangar';
      if (z === 'wex_woods') return 'woods';
      if (z === 'wex_city') return 'city';
      return TRACKS[z] ? z : null;
    }
    /* Acts I-III, bullet room. Silent at zero volume or sound off. */
    if (vol() === 0) return null;
    if (NEU.dark && NEU.dark.running) return NEU.dark.mode === 'dark' ? null : 'dark';   /* no music in the room */
    if (NEU.bullet && NEU.bullet.running) return 'bullet';
    if (NEU.deck && NEU.deck.running) return 'console';
    /* P0-7: page track keys off NEU.sans.onScreen, not #sans[hidden]. */
    if (NEU.sans) return NEU.sans.onScreen ? 'page' : null;
    var sans = document.getElementById('sans');
    return sans && !sans.hidden ? 'page' : null;
  }

  function sync() {
    /* NEU.duckHold: a scene asking for quiet (summon.js, the altar) */
    duck(talking() || !!NEU.duckHold);
    var want = pick();
    if (want !== curId) play(want);
  }

  setInterval(sync, POLL);
  document.addEventListener('visibilitychange', function () {
    /* Not a pause: the fade would be audible on return and the
       scheduler realigns itself anyway. Just stop burning cycles. */
    if (document.hidden) stopTimer();
    else {
      /* Backgrounding suspends the context; returning gets the same
         courtesy as a gesture before the scheduler runs. */
      unlock(false);
      if (voices.length) startTimer();
    }
  });

  /* ── boss sections: one derived track per phase, crossfaded by play().
     Each phase lifts the key a tone and the tempo 6 bpm; the layers still
     come in from the boss's own phase and HP (intensity). -1 ends it. */
  function bossPhase(b, n) {
    if (!TRACKS[b] || !TRACKS[b].boss) return;
    if (n < 0) { bossSec[b] = 'end'; hpMax[b] = null; return; }   /* his two fights have different health: the next one measures its own */
    var id = b + '.' + n, src = TRACKS[b], tr: any = {}, k;
    if (!TRACKS[id]) {
      for (k in src) tr[k] = src[k];
      tr.bpm = src.bpm + 6 * n;
      tr.root = src.root + 2 * n;
      TRACKS[id] = tr;
    }
    bossSec[b] = id;
  }

  /* Render a track's loop into any AudioContext (OfflineAudioContext proof
     runs through the exact same synth and scheduler as live playback). */
  function renderInto(id, targetCtx, dest, t0, bars, actionOn) {
    var tr = TRACKS[id];
    if (!tr || !targetCtx) return 0;
    var savedCtx = actx, savedNoise = noise;
    actx = targetCtx;
    try {
      var n = (targetCtx.sampleRate * 1) | 0;
      noise = targetCtx.createBuffer(1, Math.max(1, n), targetCtx.sampleRate);
      var ch = noise.getChannelData(0), seed = 1337, i;
      for (i = 0; i < ch.length; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; ch[i] = (seed / 2147483648) - 1; }
      var lg: any = {}, names = ['pad', 'bass', 'lead', 'lead2', 'perc', 'action'], extras = [];
      for (i = 0; i < names.length; i++) {
        lg[names[i]] = targetCtx.createGain();
        lg[names[i]].gain.value = names[i] === 'action' ? (actionOn ? 1 : 0) : 1;
        lg[names[i]].connect(layerOut(dest, names[i] === 'action' ? null : tr[names[i]], extras));
      }
      var v: any = { id: id, tr: tr, lg: lg };
      var sd = stepDur(tr), total = bars * SPB;
      if (tr.drone) startDrone(v, t0, t0 + total * sd);
      for (var st = 0; st < total; st++) schedule(v, st, t0 + st * sd);
      return total * sd;
    } finally {
      actx = savedCtx;
      noise = savedNoise;
    }
  }

  NEU.music = {
    bossPhase: bossPhase,
    play: play,
    stop: function () { play(null); },
    duck: duck,
    setVolume: setVolume,
    test: testTone,
    refresh: follow,
    get volume() { return vol(); },
    get track() { return curId; },
    get playing() { return !!curId && armed; },
    get armed() { return armed; },
    get ducked() { return ducked; },
    get intensity() { return voices.length ? voices[voices.length - 1].x : 0; },
    get voices() { return voices.length; },
    tracks: TRACKS,
    heard: function () { return heardList().slice(); },
    get comp() { return comp; },
    /* tests + dev. `_v` hands out the live voice array so a suite can
       assert the crossfade (two voices, one dying) and the layer gates
       without listening to anything. */
    _v: function () { return voices; },
    _pick: pick,
    _sync: sync,
    _tick: tick,
    _arm: arm,
    _render: renderInto,
    _gate: GATE, _d:function(){return duckG;}, muffle:function(s){if(lp){var f=lp.frequency,t=actx.currentTime;f.cancelScheduledValues(t);f.setValueAtTime(420,t);f.exponentialRampToValueAtTime(22e3,t+(s||.2));}}
  };
})();
