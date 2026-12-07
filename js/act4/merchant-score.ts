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
    var beat = 60 / timing.bpm[round];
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
        var sectionBeat = 60 / timing.bpm[Math.min(s, timing.bpm.length - 1)];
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

  /* Cache ONLY the current chart buffer for reuse on retry with matching (round, seed, sr) */
  var cached: any = null;

  function buildScore(sampleRate: number, ev: ReturnType<typeof eventsForRound>) {
    var cacheKey = sampleRate + '|' + JSON.stringify(ev);
    if (cached && cached.key === cacheKey) return cached.val;

    var p0 = ev.p0;
    var endT = ev.songLen + 0.5;
    var len = Math.max(sampleRate, Math.ceil((endT - p0) * sampleRate));
    var pcm = new Float32Array(len);

    /* Subtle two-bar bass phrase floor (continuous low slope <= 0.002/sample, peak <= 0.055 so
       no false pre-onset crosses the detector threshold before scheduled transients) */
    var bassRoots = [73.42, 82.41, 98.0, 87.31]; /* D2, E2, G2, F2 */
    var i: number, bIdx: number;
    var bars = ev.beats.filter(function (beat) { return beat.t >= 0 && beat.barStart; });
    var bar = 0, bassPhase = 0, radians = 2 * Math.PI / sampleRate;
    for (i = 0; i < len; i++) {
      var t = p0 + i / sampleRate;
      if (t < 0) continue;
      while (bar + 1 < bars.length && t >= bars[bar + 1].t) bar++;
      bassPhase += radians * bassRoots[(bar >> 1) & 3];
      var env = Math.min(1, t * 8) * Math.min(1, Math.max(0, (ev.songLen - t) * 4));
      pcm[i] = Math.sin(bassPhase) * 0.048 * env;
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

  NEU.merchantScore = { buildScore: buildScore, eventsForRound: eventsForRound };
})();
