/* merchant-score.ts — pure deterministic PCM soundtrack & timeline events for the Merchant fight.
   Zero DOM dependencies so Node tests can verify every onset against <2 ms sample precision. */
(function () {
  'use strict';
  var g: any = typeof window !== 'undefined' ? window : globalThis;
  var NEU = g.NEU = g.NEU || {};

  var BPM = [104, 122, 140];
  var CHARTS = [
    [[0, 0], [1, 1], [2, 2], [3, 3], [4, 0, 2], [6, 1], [6, 2], [7, 3]],
    [[0, 3], [0.5, 2], [1, 1], [2, 0, 1], [2.5, 3], [3, 2], [4, 3], [4.5, 3], [5, 1], [6, 2], [7, 0]],
    [[0, 0], [0.5, 1], [1, 2], [1.5, 3], [2, 3], [2.5, 2], [3, 1], [3.5, 0],
     [4, 0], [4.5, 2], [5, 1], [5.5, 3], [6, 2], [6.5, 0, 1.5], [7, 3], [7.5, 1]]
  ];
  var SECTIONS = 4, SONG = 104, DODGE = 8, EASE_IN = 0.6, EASE_OUT = 0.45, INTRO = 2.4;
  var SEC = [0, 26, 52, 78];
  var BREAK_RAW = [14, 40, 66, 92];
  var ITEMS: any[] = [
    [0.55, 1, 'bomb'], [7, 0, 'coin'], [8.2, 2, 'potion'], [9.4, 3, 'axe'],
    [10.6, 0, 'mushroom'], [11.8, 1, 'recall'],
    [33, 0, 'coin'], [34.2, 1, 'bomb'], [35.4, 2, 'potion'], [36.6, 3, 'axe'],
    [59, 1, 'mushroom'], [60.5, 2, 'recall'], [62, 0, 'coin'],
    [85, 3, 'axe'], [86.5, 1, 'bomb'], [88, 0, 'potion'], [103.6, 0, 'coin'],
    [24.5, 3, 'mushroom'], [31, 1, 'mushroom'], [38, 2, 'mushroom'],
    [53.5, 0, 'mushroom'], [80, 2, 'mushroom'], [89.5, 1, 'mushroom']
  ];

  function barOf(s: number) { return 4 * 60 / BPM[Math.min(s, BPM.length - 1)]; }
  var BREAK_AT: number[] = [];
  for (var bs = 0; bs < BREAK_RAW.length; bs++) {
    BREAK_AT.push(SEC[bs] + Math.round((BREAK_RAW[bs] - SEC[bs]) / barOf(bs)) * barOf(bs));
  }
  var RETURN_AT: number[] = [];
  for (var ri = 0; ri < BREAK_AT.length; ri++) {
    var rend = BREAK_AT[ri] + DODGE + EASE_OUT;
    RETURN_AT.push(SEC[ri] + Math.ceil((rend - SEC[ri]) / barOf(ri)) * barOf(ri));
  }

  function p0Of(round: number) {
    var b0 = BPM[Math.min(Math.max(0, round | 0), BPM.length - 1)];
    return -INTRO - 4 * 60 / b0;
  }

  function eventsForRound(round: number, notes?: any[], seed?: number) {
    var r = Math.max(0, Math.min(2, round | 0));
    var bStart = 60 / BPM[r];
    var p0 = p0Of(r);
    var beats: any[] = [];
    var calls: any[] = [];
    var cues: any[] = [];
    var items: any[] = [];
    var i: number, s: number, k: number;

    /* Count-in ticks before beat 0: 4 beats (-4.. -1) */
    for (i = -4; i < 0; i++) {
      beats.push({ t: i * bStart, barStart: i === -4, secStart: false, countIn: true });
    }

    if (r === 0) {
      /* Sectioned 104s song */
      for (s = 0; s < SECTIONS; s++) {
        var bl = 60 / BPM[Math.min(s, BPM.length - 1)];
        var sEnd = s === SECTIONS - 1 ? SONG : SEC[s + 1];
        var nBeats = Math.floor((sEnd - SEC[s]) / bl + 1e-6);
        for (k = 0; k < nBeats; k++) {
          var bt = SEC[s] + k * bl;
          if (bt > SONG - 0.02) break;
          beats.push({ t: bt, barStart: (k % 4) === 0, secStart: k === 0, sec: s });
        }
      }
      for (s = 0; s < SECTIONS; s++) {
        cues.push({ t: BREAK_AT[s], kind: 'entry', sec: s });
        cues.push({ t: RETURN_AT[s], kind: 'return', sec: s });
      }
      for (i = 0; i < ITEMS.length; i++) {
        items.push({ t: ITEMS[i][0], lane: ITEMS[i][1], kind: ITEMS[i][2] });
      }
    } else {
      /* Rounds 1 & 2 follow constant BPM[r] across CHARTS[r] (+ response span) */
      var ch = CHARTS[r];
      var totalBeats = 12;
      for (k = 0; k < ch.length; k++) totalBeats = Math.max(totalBeats, ch[k][0] + 4 + (ch[k][2] || 0));
      var dur = Math.ceil(totalBeats / 4) * 4 * bStart + 0.5;
      for (k = 0; k * bStart < dur - 0.02; k++) {
        beats.push({ t: k * bStart, barStart: (k % 4) === 0, secStart: k === 0, sec: 0 });
      }
    }

    /* Merchant calls from chart notes (or synthetic pattern if notes omitted in Node test) */
    if (notes && notes.length) {
      for (i = 0; i < notes.length; i++) {
        if (!notes[i].mine) calls.push({ t: notes[i].t, lane: notes[i].lane });
      }
    } else if (r === 0) {
      for (s = 0; s < SECTIONS; s++) {
        var bl0 = 60 / BPM[Math.min(s, 2)];
        var span0 = (s === SECTIONS - 1 ? SONG : SEC[s + 1]) - SEC[s];
        var tot0 = Math.floor(span0 / bl0 + 1e-6);
        var ch0 = CHARTS[Math.min(s, 2)];
        for (k = 0; k < tot0 - 4; k += (s === 0 ? 2 : 1.5)) {
          var tt = SEC[s] + k * bl0;
          if (tt >= BREAK_AT[s] - EASE_IN - 0.3 && tt <= RETURN_AT[s] + 0.3) continue;
          if ((k % 4) === 0 || ch0.length) calls.push({ t: tt, lane: (Math.floor(k * 2) + s) & 3 });
        }
      }
    } else {
      var chR = CHARTS[r];
      for (k = 0; k < chR.length; k++) {
        calls.push({ t: chR[k][0] * bStart, lane: chR[k][1] });
      }
    }

    var songLen = r === 0 ? SONG : Math.max(8, (beats.length ? beats[beats.length - 1].t + bStart : 12));
    return { round: r, p0: p0, songLen: songLen, seed: seed || 0, beats: beats, calls: calls, cues: cues, items: items };
  }

  /* Cache ONLY the current chart buffer for reuse on retry with matching (round, seed, sr) */
  var cached: any = null;

  function buildScore(round: number, sr: number, events?: any) {
    var sampleRate = sr || 44100;
    var ev = events || eventsForRound(round, []);
    var cacheKey = ev.round + '|' + (ev.seed || 0) + '|' + sampleRate + '|' + (ev.calls ? ev.calls.length : 0);
    if (cached && cached.key === cacheKey) return cached.val;

    var p0 = ev.p0;
    var endT = ev.songLen + 0.5;
    var len = Math.max(sampleRate, Math.ceil((endT - p0) * sampleRate));
    var pcm = new Float32Array(len);

    /* Subtle two-bar bass phrase floor (continuous low slope <= 0.002/sample, peak <= 0.055 so
       no false pre-onset crosses the detector threshold before scheduled transients) */
    var bassRoots = [73.42, 82.41, 98.0, 87.31]; /* D2, E2, G2, F2 */
    var i: number, bIdx: number;
    var bStartRate = 60 / BPM[Math.min(ev.round, BPM.length - 1)];
    for (i = 0; i < len; i++) {
      var t = p0 + i / sampleRate;
      if (t < 0) continue;
      var barPos = Math.floor(t / (4 * bStartRate)) % 4;
      var freq = bassRoots[(barPos < 0 ? 0 : barPos) & 3];
      var env = Math.min(1, t * 8) * Math.min(1, Math.max(0, (ev.songLen - t) * 4));
      pcm[i] = Math.sin(2 * Math.PI * freq * t) * 0.048 * env;
    }

    function addVoice(tEv: number, kind: string, freq: number, amp: number, decay: number) {
      var idx = Math.round((tEv - p0) * sampleRate);
      if (idx < 0 || idx >= len) return;
      var nSamp = Math.min(len - idx, Math.ceil(0.055 * sampleRate));
      /* First sample guarantees clean positive/negative impulse step at exact sample idx;
         short fast decay ensures subsequent events >= 20 ms later see a clean quiet floor. */
      for (var k = 0; k < nSamp; k++) {
        var dt = k / sampleRate;
        var e = Math.exp(-dt * decay);
        var w: number;
        if (kind === 'drum') {
          w = (k === 0 ? 1.0 : Math.sin(2 * Math.PI * (freq + 45 * Math.exp(-dt * 90)) * dt + Math.PI * 0.4));
        } else if (kind === 'rim') {
          w = (k === 0 ? 1.0 : Math.cos(2 * Math.PI * freq * dt) * 0.6 + Math.cos(2 * Math.PI * (freq * 1.48) * dt) * 0.4);
        } else if (kind === 'call') {
          w = k === 0 ? 1.0 : Math.cos(2 * Math.PI * freq * dt);
        } else {
          w = k === 0 ? 1.0 : Math.cos(2 * Math.PI * freq * dt) * 0.75 + Math.cos(2 * Math.PI * (freq * 2) * dt) * 0.25;
        }
        pcm[idx + k] += w * amp * e;
      }
    }

    var callFreqs = [220, 293.66, 369.99, 440];
    var beats = ev.beats || [];
    for (bIdx = 0; bIdx < beats.length; bIdx++) {
      var b = beats[bIdx];
      var ampB = b.secStart ? 0.34 : b.barStart ? 0.28 : 0.19;
      addVoice(b.t, b.countIn ? 'rim' : 'drum', b.barStart ? 98 : 82, ampB, 145);
      if (!b.countIn) {
        addVoice(b.t, 'rim', b.barStart ? 1180 : 940, b.barStart ? 0.14 : 0.09, 260);
      }
    }

    var cues = ev.cues || [];
    for (i = 0; i < cues.length; i++) {
      addVoice(cues[i].t, 'rim', cues[i].kind === 'entry' ? 740 : 1320, 0.26, 160);
    }

    var calls = ev.calls || [];
    for (i = 0; i < calls.length; i++) {
      var c = calls[i];
      addVoice(c.t, 'call', callFreqs[(c.lane || 0) & 3], 0.21, 155);
    }

    var items = ev.items || [];
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      /* Soft sub-threshold pickup before off-grid items so ear reads anticipation
         without masking or pre-triggering the item onset window */
      if (it.t - 0.14 > p0) addVoice(it.t - 0.14, 'rim', 620, 0.022, 220);
      addVoice(it.t, 'item', it.kind === 'bomb' ? 310 : 880, 0.27, 150);
    }

    for (i = 0; i < len; i++) {
      if (pcm[i] > 0.95) pcm[i] = 0.95;
      else if (pcm[i] < -0.95) pcm[i] = -0.95;
    }

    var val = { pcm: pcm, sr: sampleRate, p0: p0, songLen: ev.songLen, round: ev.round, seed: ev.seed || 0 };
    cached = { key: cacheKey, val: val };
    return val;
  }

  NEU.merchantScore = { buildScore: buildScore, eventsForRound: eventsForRound, p0Of: p0Of };
})();
