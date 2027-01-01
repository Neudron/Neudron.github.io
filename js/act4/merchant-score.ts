/* merchant-score.ts — pure deterministic PCM soundtrack & timeline events for the Merchant fight.
   Zero DOM dependencies so Node tests can verify every onset against <2 ms sample precision. */
(function () {
  'use strict';
  var g: any = typeof window !== 'undefined' ? window : globalThis;
  var NEU = g.NEU = g.NEU || {};

  type ChartTiming = {
    bpm: number[], sections: number[], breaks: number[], returns: number[], duration: number, intro: number
  };
  type ChartNote = { t: number, end: number, lane: number, mine: boolean, kind?: string };

  function eventsForRound(round: number, timing: ChartTiming, notes: ChartNote[], seed = 0) {
    /* songTiming() carries one scalar bpm; the legacy round timings carry one per section. */
    var bpms: any = timing.bpm;
    function bpmAt(i: number) { return (bpms && bpms.length > i ? bpms[i] : bpms && bpms.length ? bpms[bpms.length - 1] : bpms) || 0; }
    var beat = 60 / (bpmAt(round) || 120);
    var p0 = -timing.intro - 4 * beat;
    var beats = [], calls = [], cues = [], items = [];
    var i: number, s: number, k: number, t: number;

    /* Count-in ticks before beat 0: 4 beats (-4.. -1). */
    for (i = -4; i < 0; i++) {
      beats.push({ t: i * beat, barStart: i === -4, secStart: false, countIn: true });
    }

    var songLen = timing.duration;
    if (round === 0) {
      /* Sectioned song. Each section owns its downbeat and stops before the next one. */
      for (s = 0; s < timing.sections.length; s++) {
        var start = timing.sections[s];
        var end = timing.sections[s + 1] ?? songLen;
        var sectionBeat = 60 / (bpmAt(s) || 120);
        for (k = 0; (t = start + k * sectionBeat) < end - 1e-6; k++) {
          beats.push({ t: t, barStart: k % 4 === 0, secStart: k === 0, sec: s });
        }
      }
      timing.breaks.forEach(function (at, i) { cues.push({ t: at, kind: 'entry', sec: i }); });
      timing.returns.forEach(function (at, i) { cues.push({ t: at, kind: 'return', sec: i }); });
    } else {
      /* Short rounds follow their own tempo through the last chart note. */
      var lastNote = notes.reduce(function (end, note) { return Math.max(end, note.end); }, 12 * beat);
      songLen = Math.max(8, Math.ceil(lastNote / (4 * beat)) * 4 * beat + 0.5);
      for (k = 0; k * beat < songLen - 1e-6; k++) {
        beats.push({ t: k * beat, barStart: k % 4 === 0, secStart: k === 0, sec: 0 });
      }
    }

    /* Merchant calls and item accents come from the same notes the player sees. */
    for (var n of notes) {
      if (!n.mine) calls.push({ t: n.t, lane: n.lane });
      else if (n.kind) items.push({ t: n.t, lane: n.lane, kind: n.kind });
    }
    return { round: round, p0: p0, songLen: songLen, seed: seed, beats: beats, calls: calls, cues: cues, items: items };
  }


  /* ── Song book ───────────────────────────────────────────────────────
     Three required songs (Easy, Medium, Hard) and an optional encore. Every time is derived
     from zero-based bars, 4 beats a bar, constant BPM. A box reserves 4 bars: it opens 0.6 s
     before bar `bar`, play lasts 15 beats from that downbeat, the 16th beat closes it, and the
     return is exactly the downbeat 4 bars later. */
  var INTRO = 2.4, EASE_IN = 0.6, BOX_BARS = 4;
  var THR = [0, 15, 30, 45, 60, 75, 90];            /* optional-subdivision inclusion %, per global tier */
  var TIERS = ['bot', 'easy', 'medium', 'hard', 'vhard', 'ultrakill', 'finalbreath'];
  /* items: [anchor ordinal, kind]; the answer note of that anchor carries the kind. */
  var SONGS: any[] = [
    { id: 'small-change', name: 'Small Change', mark: '1/3', level: 'easy', required: true, bpm: 104, bars: 32,
      boxes: [[8, 'coin'], [20, 'corner']], echo: 4, echo2: 4, echoSwitch: 99,
      lanes: [[0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3], [3, 2, 1, 0]],
      off: [0, 0, 0, 1], hold: [1, 0, 0, 0], holdLen: 1, chord: false,
      items: [[5, 'coin'], [12, 'potion'], [20, 'coin'], [28, 'potion'], [38, 'coin'], [46, 'potion'], [58, 'coin'], [66, 'potion']],
      voice: { kick: [98, 82], rim: [1180, 940], callHz: [220, 293.66, 369.99, 440], callKind: 'call', itemHz: 880 },
      bass: { roots: [73.42, 110, 73.42, 110], pat: [[0, 0.9], [2, 0.9]], amp: 0.04, decay: 5 },
      perc: [[1, 'rim', 2600, 0.11, 420], [3, 'rim', 2600, 0.11, 420]] },
    { id: 'pulling-strings', name: 'Pulling Strings', mark: '2/3', level: 'medium', required: true, bpm: 122, bars: 40,
      boxes: [[8, 'bottle'], [20, 'hook'], [32, 'corner']], echo: 4, echo2: 2, echoSwitch: 20,
      lanes: [[0, 3, 1, 2], [3, 0, 2, 1]],
      off: [1, 0, 1, 1], hold: [1, 0, 0, 0], holdLen: 1.5, chord: false,
      items: [[4, 'coin'], [9, 'mushroom'], [15, 'axe'], [22, 'potion'], [29, 'mushroom'], [36, 'recall'], [43, 'axe'],
              [50, 'coin'], [57, 'mushroom'], [64, 'potion'], [72, 'axe'], [80, 'mushroom']],
      voice: { kick: [110, 90], rim: [1500, 1100], callHz: [196, 233.08, 293.66, 349.23], callKind: 'item', itemHz: 740 },
      bass: { roots: [98, 116.54, 146.83, 87.31], pat: [[0, 0.7], [1.5, 0.7], [3, 0.8]], amp: 0.04, decay: 7 },
      perc: [[0.5, 'rim', 1700, 0.12, 300], [1.75, 'rim', 2100, 0.12, 300], [2.5, 'rim', 1700, 0.12, 300], [3.25, 'rim', 2100, 0.12, 300]] },
    { id: 'closing-time', name: 'Closing Time', mark: '3/3', level: 'hard', required: true, bpm: 140, bars: 48,
      boxes: [[8, 'hook'], [20, 'ring'], [32, 'corner'], [40, 'wall']], echo: 4, echo2: 4, echoSwitch: 99,
      lanes: [[0, 1, 2, 3], [3, 2, 1, 0], [1, 2, 0, 3], [2, 1, 3, 0]],
      off: [1, 1, 1, 1], hold: [1, 0, 1, 0], holdLen: 1, chord: true,
      items: [[4, 'coin'], [8, 'bomb'], [13, 'mushroom'], [18, 'axe'], [24, 'potion'], [30, 'bomb'], [36, 'mushroom'],
              [42, 'recall'], [48, 'axe'], [54, 'bomb'], [60, 'coin'], [66, 'mushroom'], [72, 'axe'], [78, 'bomb'], [84, 'potion']],
      voice: { kick: [90, 75], rim: [1250, 1000], callHz: [164.81, 174.61, 233.08, 246.94], callKind: 'call', itemHz: 1040 },
      bass: { roots: [82.41, 87.31, 116.54, 123.47], pat: [[0, 0.45], [0.5, 0.45], [1, 0.45], [1.5, 0.45], [2, 0.45], [2.5, 0.45], [3, 0.45], [3.5, 0.45]], amp: 0.036, decay: 9 },
      perc: [[0.5, 'rim', 1350, 0.12, 280], [0.75, 'rim', 1950, 0.11, 280], [1.5, 'rim', 1350, 0.12, 280], [1.75, 'rim', 1950, 0.11, 280],
             [2.5, 'rim', 1350, 0.12, 280], [2.75, 'rim', 1950, 0.11, 280], [3.5, 'rim', 1350, 0.12, 280], [3.75, 'rim', 1950, 0.11, 280]] },
    { id: 'after-hours', name: 'After Hours', mark: 'ENCORE', level: 'encore', required: false, bpm: 156, bars: 48,
      boxes: [[8, 'corner'], [20, 'hook'], [32, 'wall'], [40, 'corner-alt']], echo: 4, echo2: 4, echoSwitch: 99,
      lanes: [[3, 2, 1, 0], [2, 3, 0, 1], [3, 1, 2, 0], [0, 2, 1, 3]],
      off: [1, 0, 1, 1], hold: [1, 0, 1, 0], holdLen: 1.5, chord: true,
      items: [[4, 'coin'], [9, 'bomb'], [14, 'mushroom'], [20, 'axe'], [27, 'potion'], [34, 'mushroom'], [41, 'bomb'], [48, 'recall'],
              [55, 'axe'], [63, 'mushroom'], [70, 'coin'], [78, 'bomb'], [86, 'axe'], [94, 'potion']],
      voice: { kick: [70, 60], rim: [900, 760], callHz: [220, 261.63, 329.63, 392], callKind: 'item', itemHz: 1180 },
      bass: { roots: [55, 55, 82.41, 73.42], pat: [[0, 1.8], [2.5, 1.2]], amp: 0.044, decay: 2.2 },
      perc: [[0.667, 'rim', 5200, 0.1, 520], [1.667, 'rim', 5200, 0.1, 520], [2.667, 'rim', 5200, 0.1, 520], [3.667, 'rim', 5200, 0.1, 520],
             [1.333, 'rim', 3900, 0.1, 480], [3.333, 'rim', 3900, 0.1, 480]] }
  ];

  function songOf(x: any) { return typeof x === 'number' ? SONGS[Math.max(0, Math.min(SONGS.length - 1, x | 0))] : x; }
  /* Active timings for one song: sections start at the bar-line returns, bpm is replicated per section. */
  function songTiming(x: any) {
    var s = songOf(x), bl = 60 / s.bpm, bar = 4 * bl;
    var boxes = s.boxes.map(function (b: any) {
      return { bar: b[0], recipe: b[1], at: b[0] * 4 * bl, dodge: 15 * bl, ret: (b[0] * 4 + 4 * BOX_BARS) * bl };
    });
    var rets = boxes.map(function (b: any) { return b.ret; });
    return {
      id: s.id, bpm: s.bpm, beat: bl, bar: bar, boxes: boxes, duration: s.bars * bar, intro: INTRO,
      breaks: boxes.map(function (b: any) { return b.at; }), returns: rets, dodge: 15 * bl,
      recipes: boxes.map(function (b: any) { return b.recipe; }),
      sections: [0].concat(rets), bpms: [0].concat(rets).map(function () { return s.bpm; })
    };
  }

  function h01(seed: number, si: number, key: number) {
    var x = (seed | 0) ^ Math.imul(si + 1, 0x9E3779B1) ^ Math.imul(key + 1, 0x85EBCA6B);
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }

  /* chartForSong(songIndex, tierIndex, seed): anchors always; optional holds, offbeat answers and
     chords enter by hash < THR[tier] (so every tier is a superset of the one below). Pure. */
  function chartForSong(songIndex: number, tierIndex: number, seed?: number) {
    var si = Math.max(0, Math.min(SONGS.length - 1, songIndex | 0)), s = SONGS[si], tm = songTiming(si);
    var ti = Math.max(0, Math.min(THR.length - 1, tierIndex | 0)), thr = THR[ti] / 100, sd = +seed || 0;
    var bl = tm.beat, T = s.bars * 4, i: number, c: number, bx: any;
    function free(t: number) {
      for (var k = 0; k < tm.boxes.length; k++) if (t >= tm.boxes[k].at - EASE_IN - 0.3 - 1e-9 && t < tm.boxes[k].ret - 1e-9) return false;
      return true;
    }
    function echoAt(beat: number) { return Math.floor(beat / 4) >= s.echoSwitch ? s.echo2 : s.echo; }
    function laneAt(beat: number) { var b = Math.floor(beat / 4); return s.lanes[b % s.lanes.length][beat % 4]; }
    var calls: any[] = [], mine: any[] = [], anchors: any[] = [];
    function anchor(callBeat: number | null, beat: number) {
      var lane = laneAt(beat), a: any = { t: beat * bl, end: beat * bl, lane: lane, mine: true, beat: beat, anchor: true };
      mine.push(a); anchors.push(a);
      if (callBeat !== null) {
        var cn: any = { t: callBeat * bl, end: callBeat * bl, lane: lane, mine: false, beat: callBeat };
        calls.push(cn); a.pair = cn;
      }
      return a;
    }
    for (c = 0; c <= T; c++) {
      var e = echoAt(c), eb = c + e;
      if (eb > T - 2 || !free(c * bl) || !free(eb * bl)) continue;
      anchor(c, eb);
    }
    /* the way back: answer notes from the return downbeat until the first echo lands */
    for (i = 0; i < tm.boxes.length; i++) {
      bx = tm.boxes[i];
      var rb = Math.round(bx.ret / bl), fill = echoAt(rb);
      for (c = 0; c < fill; c++) if (rb + c <= T - 2) anchor(null, rb + c);
    }
    /* items ride the answer note of their ordinal anchor; an axe never stamps where its 2-beat
       lane block would eat an anchor. Independent of tier, so every tier carries the same items. */
    var anchorsSorted = anchors.slice().sort(function (x, y) { return x.t - y.t; });
    var placed = 0, axeWin: any[] = [];
    s.items.forEach(function (it: any) {
      for (var k = it[0]; k < it[0] + 4 && k < anchorsSorted.length; k++) {
        var a = anchorsSorted[k];
        if (a.kind) continue;
        if (it[1] === 'axe') {
          var bad = anchors.some(function (m) { return m !== a && m.lane === a.lane && m.t > a.t && m.t <= a.t + 2 * bl + 1e-6; });
          if (bad) continue;
          axeWin.push(a);
        }
        a.kind = it[1]; placed++;
        break;
      }
    });
    /* optional answers, ordered by their hash: a lower hash always wins a lane clash (so a tier only
       ever adds notes), anchors always win. Clearance = 0.3 s between a note's end and the next head. */
    var kept: any[] = anchors.slice(), cand: any[] = [], byBeat: any = {};
    anchors.forEach(function (a) { byBeat[a.beat] = a; });
    anchors.forEach(function (a) {
      var b = a.beat, hv: number;
      if (thr === 0) return;
      if (!a.kind && s.hold[b % 4] && (hv = h01(sd, si, b * 8 + 1)) < thr) cand.push({ h: hv, hold: a });
      if (s.off[b % 4] && (hv = h01(sd, si, b * 8 + 2)) < thr && free((b + 0.5) * bl) && b + 0.5 < T - 2) {
        var nx = byBeat[b + 1] ? byBeat[b + 1].lane : laneAt(b + 1), pick = 3 - a.lane;
        if (pick === nx) { for (var q = 0; q < 4; q++) if (q !== a.lane && q !== nx) { pick = q; break; } }
        cand.push({ h: hv, note: { t: (b + 0.5) * bl, end: (b + 0.5) * bl, lane: pick, mine: true, beat: b + 0.5, opt: true } });
      }
      if (si >= 2 && ti >= 2 && s.chord && b % 2 === 0 && (hv = h01(sd, si, b * 8 + 3)) < thr) {
        /* chords first exist at Medium, so they sort at their entry threshold, never ahead of a note an easier tier already has */
        cand.push({ h: Math.max(hv, THR[2] / 100), note: { t: a.t, end: a.t, lane: (a.lane + 2) % 4, mine: true, beat: b, opt: true } });
      }
    });
    function clash(t: number, end: number, lane: number, self?: any) {
      for (var k = 0; k < kept.length; k++) {
        var m = kept[k];
        if (m === self || m.lane !== lane) continue;
        if (t - m.end < 0.3 - 1e-9 && m.t - end < 0.3 - 1e-9) return true;
      }
      /* an axe's lane stays shut for 2 beats: nothing else may sit in it */
      for (var w = 0; w < axeWin.length; w++) {
        var ax = axeWin[w];
        if (ax.lane === lane && ax !== self && t > ax.t && t <= ax.t + 2 * bl + 1e-6) return true;
      }
      return false;
    }
    cand.sort(function (x, y) { return x.h - y.h || (x.hold ? 0 : 1) - (y.hold ? 0 : 1); });
    cand.forEach(function (cd) {
      if (cd.hold) {
        var a = cd.hold, hend = a.t + s.holdLen * bl;
        if (hend < tm.duration - 0.6 && free(hend) && a.pair && free(a.pair.t + s.holdLen * bl) && !clash(a.t, hend, a.lane, a)) {
          a.end = hend; a.hold = true; a.pair.end = a.pair.t + s.holdLen * bl;
        }
      } else if (!clash(cd.note.t, cd.note.end, cd.note.lane)) kept.push(cd.note);
    });
    var notes = calls.concat(kept).map(function (n) {
      var o: any = { t: n.t, end: n.end, lane: n.lane, mine: n.mine, beat: n.beat };
      if (n.kind) o.kind = n.kind;
      return o;
    });
    notes.sort(function (x, y) { return x.t - y.t || (x.mine ? 1 : 0) - (y.mine ? 1 : 0) || x.lane - y.lane; });
    var heads = notes.filter(function (n) { return n.mine && n.kind !== 'bomb'; }).length;
    return { song: si, tier: ti, seed: sd, timing: tm, notes: notes, heads: heads, placed: placed };
  }

  /* eventsForSong(song, notes, seed?, intro?): everything buildScore renders, from the same notes the player sees. */
  function eventsForSong(x: any, notes: ChartNote[], seed?: number, intro?: number) {
    var s = songOf(x), tm = songTiming(s), bl = tm.beat, intr = intro === undefined ? INTRO : intro;
    var si = SONGS.indexOf(s), key = null;
    if (si >= 0 && notes) {
      key = si + '|' + (seed || 0) + '|' + intr + '|' + notesSignature(notes);
      var memoEv = memoGet(evByKey, key);
      if (memoEv) return memoEv;
    }
    var p0 = -intr - 4 * bl, i: number, k: number, beats: any[] = [], calls: any[] = [], items: any[] = [], cues: any[] = [], perc: any[] = [], bass: any[] = [];
    for (i = -4; i < 0; i++) beats.push({ t: i * bl, barStart: i === -4, secStart: false, countIn: true });
    var total = Math.floor(tm.duration / bl + 1e-6), secAt: any = { 0: 1 };
    tm.returns.forEach(function (r: number) { secAt[Math.round(r / bl)] = 1; });
    for (k = 0; k < total; k++) beats.push({ t: k * bl, barStart: k % 4 === 0, secStart: !!secAt[k], sec: 0 });
    tm.boxes.forEach(function (b: any, n: number) {
      cues.push({ t: b.at, kind: 'entry', sec: n }); cues.push({ t: b.ret, kind: 'return', sec: n });
    });
    for (var n of notes) {
      if (!n.mine) calls.push({ t: n.t, lane: n.lane });
      else if (n.kind) items.push({ t: n.t, lane: n.lane, kind: n.kind });
    }
    var bars = s.bars;
    for (var br = 0; br < bars; br++) {
      for (i = 0; i < s.perc.length; i++) {
        var pp = s.perc[i];
        perc.push({ t: (br * 4 + pp[0]) * bl, kind: pp[1], f: pp[2], a: pp[3], d: pp[4] });
      }
      var root = s.bass.roots[br % s.bass.roots.length];
      for (i = 0; i < s.bass.pat.length; i++) {
        bass.push({ t: (br * 4 + s.bass.pat[i][0]) * bl, f: root, d: s.bass.pat[i][1] * bl, a: s.bass.amp, k: s.bass.decay });
      }
    }
    var ev = { round: s.id ? SONGS.indexOf(s) : 0, song: SONGS.indexOf(s), p0: p0, songLen: tm.duration, seed: seed || 0,
      beats: beats, calls: calls, cues: cues, items: items, perc: perc, bass: bass, voice: s.voice };
    if (key) { evKeyByObj.set(ev, key); memoSet(evByKey, key, ev, EV_MEMO_MAX); }
    return ev;
  }

  /* Content caches: startSong rebuilds the notes array, loopBack re-enters startScore
     every 8 beats, and retries switch songs. The signature covers every field buildScore
     reads from notes, so equal charts share the events object and rendered PCM without
     re-stringifying or rebuilding. Keys are (song, seed, intro, notes) for events and
     (events key, sr) for PCM. */
  var evByKey = new Map();        /* content key -> events object, LRU */
  var scoreByKey = new Map();    /* content key -> built score, LRU */
  var evKeyByObj = new WeakMap();/* events object -> its content key */
  var sigByNotes = new WeakMap();/* notes array -> chart signature */
  var EV_MEMO_MAX = 16, SCORE_MEMO_MAX = 8;

  function notesSignature(notes: ChartNote[]) {
    var sig = sigByNotes.get(notes);
    if (sig !== undefined) return sig;
    var h1 = 0x811c9dc5, h2 = 0x9e3779b1;
    function mix(v: number) {
      h1 = Math.imul(h1 ^ v, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ v, 2246822519) >>> 0;
    }
    mix(notes.length);
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      mix(Math.round(n.t * 1e6));
      mix(Math.round(n.end * 1e6));
      mix(n.lane + 1);
      mix(n.mine ? 0x100 : 0);
      if (n.kind) { for (var c = 0; c < n.kind.length; c++) mix(n.kind.charCodeAt(c) + 1); }
      else mix(0);
    }
    sig = (h1 >>> 0).toString(16) + '-' + (h2 >>> 0).toString(16);
    sigByNotes.set(notes, sig);
    return sig;
  }

  function memoGet(map: Map<any, any>, key: string): any {
    var v = map.get(key);
    if (v !== undefined) { map.delete(key); map.set(key, v); }
    return v;
  }

  function memoSet(map: Map<any, any>, key: string, val: any, max: number) {
    if (map.has(key)) map.delete(key);
    map.set(key, val);
    if (map.size > max) map.delete(map.keys().next().value);
  }

  function buildScore(sampleRate: number, ev: any) {
    var evKey = evKeyByObj.get(ev);
    var cacheKey = evKey === undefined ? sampleRate + '|' + JSON.stringify(ev) : evKey + '|' + sampleRate;
    var cached = memoGet(scoreByKey, cacheKey);
    if (cached) return cached;

    var p0 = ev.p0;
    var endT = ev.songLen + 0.5;
    var len = Math.max(sampleRate, Math.ceil((endT - p0) * sampleRate));
    var pcm = new Float32Array(len);

    /* Subtle two-bar bass phrase floor (continuous low slope <= 0.002/sample, peak <= 0.055 so
       no false pre-onset crosses the detector threshold before scheduled transients). Song
       arrangements (ev.bass) replace it with plucked notes of the same bounded amplitude. */
    var bassRoots = [73.42, 82.41, 98.0, 87.31]; /* D2, E2, G2, F2 */
    var i: number, bIdx: number;
    var bars = ev.beats.filter(function (beat) { return beat.t >= 0 && beat.barStart; });
    var bar = 0, bassPhase = 0, radians = 2 * Math.PI / sampleRate;
    var invSr = 1 / sampleRate;
    if (ev.bass) {
      var att = Math.ceil(0.008 * sampleRate), invAtt = 1 / att;
      for (var bn of ev.bass) {
        var bi = Math.round((bn.t - p0) * sampleRate), bLen = Math.min(len - bi, Math.max(att + 1, Math.floor(bn.d * sampleRate)));
        var w = 2 * Math.PI * bn.f * invSr, cw = Math.cos(w), sw = Math.sin(w), sn = 0, cs = 1;
        var envStep = Math.exp(-bn.k * invSr), bEnv = bn.a;
        for (var q = 0; q < bLen; q++) {
          var rel = q < att ? q * invAtt : 1;
          var tail = bLen - q;
          if (tail < att) rel *= tail * invAtt;
          pcm[bi + q] += (sn * 0.8 + (2 * sn * cs) * 0.2) * rel * bEnv;
          var nsn = sn * cw + cs * sw;
          cs = cs * cw - sn * sw;
          sn = nsn;
          bEnv *= envStep;
        }
      }
    } else for (i = 0; i < len; i++) {
      var t = p0 + i * invSr;
      if (t < 0) continue;
      while (bar + 1 < bars.length && t >= bars[bar + 1].t) bar++;
      bassPhase += radians * bassRoots[(bar >> 1) & 3];
      var env = Math.min(1, t * 8) * Math.min(1, Math.max(0, (ev.songLen - t) * 4));
      pcm[i] = Math.sin(bassPhase) * 0.048 * env;
    }

    var maxVoiceLen = Math.ceil(0.055 * sampleRate);
    var voiceCache = new Map();
    function getVoice(kind: string, freq: number, decay: number): Float32Array {
      var vk = kind + '|' + freq + '|' + decay;
      var wave = voiceCache.get(vk);
      if (wave) return wave;
      wave = new Float32Array(maxVoiceLen);
      var envStep = Math.exp(-decay * invSr), e = 1;
      wave[0] = 1.0;
      if (kind === 'drum') {
        var fStep = Math.exp(-90 * invSr), fExp = 1, twoPi = 2 * Math.PI, phOff = Math.PI * 0.4;
        for (var k = 1; k < maxVoiceLen; k++) {
          e *= envStep; fExp *= fStep;
          wave[k] = Math.sin(twoPi * (freq + 45 * fExp) * (k * invSr) + phOff) * e;
        }
      } else if (kind === 'rim') {
        var w1 = 2 * Math.PI * freq * invSr, c1 = Math.cos(w1), s1 = Math.sin(w1), cs1 = 1, sn1 = 0;
        var w2 = 2 * Math.PI * (freq * 1.48) * invSr, c2 = Math.cos(w2), s2 = Math.sin(w2), cs2 = 1, sn2 = 0;
        for (var k = 1; k < maxVoiceLen; k++) {
          e *= envStep;
          var n1 = cs1 * c1 - sn1 * s1; sn1 = sn1 * c1 + cs1 * s1; cs1 = n1;
          var n2 = cs2 * c2 - sn2 * s2; sn2 = sn2 * c2 + cs2 * s2; cs2 = n2;
          wave[k] = (cs1 * 0.6 + cs2 * 0.4) * e;
        }
      } else if (kind === 'call') {
        var wc = 2 * Math.PI * freq * invSr, cc = Math.cos(wc), sc = Math.sin(wc), csc = 1, snc = 0;
        for (var k = 1; k < maxVoiceLen; k++) {
          e *= envStep;
          var nc = csc * cc - snc * sc; snc = snc * cc + csc * sc; csc = nc;
          wave[k] = csc * e;
        }
      } else {
        var wi = 2 * Math.PI * freq * invSr, ci = Math.cos(wi), si = Math.sin(wi), csi = 1, sni = 0;
        for (var k = 1; k < maxVoiceLen; k++) {
          e *= envStep;
          var ni = csi * ci - sni * si; sni = sni * ci + csi * si; csi = ni;
          wave[k] = (csi * 0.75 + (2 * csi * csi - 1) * 0.25) * e;
        }
      }
      voiceCache.set(vk, wave);
      return wave;
    }

    function addVoice(tEv: number, kind: string, freq: number, amp: number, decay: number) {
      var idx = Math.round((tEv - p0) * sampleRate);
      if (idx < 0 || idx >= len) return;
      var nSamp = len - idx;
      if (nSamp > maxVoiceLen) nSamp = maxVoiceLen;
      var wave = getVoice(kind, freq, decay);
      for (var k = 0; k < nSamp; k++) pcm[idx + k] += wave[k] * amp;
    }

    var vo = ev.voice, callFreqs = vo ? vo.callHz : [220, 293.66, 369.99, 440];
    var beats = ev.beats || [];
    for (bIdx = 0; bIdx < beats.length; bIdx++) {
      var b = beats[bIdx];
      var ampB = b.secStart ? 0.34 : b.barStart ? 0.28 : 0.19;
      var kk = vo ? vo.kick : [98, 82], rr = vo ? vo.rim : [1180, 940];
      addVoice(b.t, b.countIn ? 'rim' : 'drum', b.barStart ? kk[0] : kk[1], ampB, 145);
      if (!b.countIn) {
        addVoice(b.t, 'rim', b.barStart ? rr[0] : rr[1], b.barStart ? 0.14 : 0.09, 260);
      }
    }

    var cues = ev.cues || [];
    for (i = 0; i < cues.length; i++) {
      addVoice(cues[i].t, 'rim', cues[i].kind === 'entry' ? 740 : 1320, 0.26, 160);
    }

    var perc = ev.perc || [];
    for (i = 0; i < perc.length; i++) addVoice(perc[i].t, perc[i].kind, perc[i].f, perc[i].a, perc[i].d);

    var calls = ev.calls || [];
    for (i = 0; i < calls.length; i++) {
      var c = calls[i];
      addVoice(c.t, vo ? vo.callKind : 'call', callFreqs[(c.lane || 0) & 3], 0.21, 155);
    }

    var items = ev.items || [];
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      /* Soft sub-threshold pickup before off-grid items so ear reads anticipation
         without masking or pre-triggering the item onset window */
      if (it.t - 0.14 > p0) addVoice(it.t - 0.14, 'rim', 620, 0.022, 220);
      addVoice(it.t, 'item', it.kind === 'bomb' ? 310 : (vo ? vo.itemHz : 880), 0.27, 150);
    }

    for (i = 0; i < len; i++) {
      if (pcm[i] > 0.95) pcm[i] = 0.95;
      else if (pcm[i] < -0.95) pcm[i] = -0.95;
    }

    var val = { pcm: pcm, sr: sampleRate, p0: p0, songLen: ev.songLen, round: ev.round, seed: ev.seed || 0, song: ev.song };
    memoSet(scoreByKey, cacheKey, val, SCORE_MEMO_MAX);
    return val;
  }

  /* Precompute one song's rendered score at the current chart/tier/seed/sample rate.
     Returns the built value; a warm call hits the cache and returns immediately. */
  function warmScore(songIndex: number, tierIndex: number, seed: number, sampleRate: number) {
    var si = Math.max(0, Math.min(SONGS.length - 1, songIndex | 0));
    var ti = Math.max(0, Math.min(THR.length - 1, tierIndex | 0));
    var sd = +seed || 0;
    var notes = chartForSong(si, ti, sd).notes;
    return buildScore(sampleRate, eventsForSong(si, notes, sd, INTRO));
  }

  NEU.merchantScore = { buildScore: buildScore, warmScore: warmScore, eventsForRound: eventsForRound, eventsForSong: eventsForSong, chartForSong: chartForSong,
                        songTiming: songTiming, SONGS: SONGS, THR: THR, TIERS: TIERS, INTRO: INTRO, EASE_IN: EASE_IN };
})();
