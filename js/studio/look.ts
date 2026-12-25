/* look.ts — Tab B of the studio: `look` (whole-game night grade + this place's light/weather/grade)
   and `feel` (~35 live gameplay & hit-feel numbers through NEU.tune). */
(function () {
  'use strict';
  var NEU: any = window.NEU = window.NEU || {};
  var S: any = NEU.studio;
  if (!S) return;

  var SHIPPED_MOOD: any = { keep: 1, dark: 0.90, fight: 0.54, lines: 1080, fightLines: 1080 };
  var SHIPPED_RAMP = [
    [0, 0, 0.004], [0.063, 0.055, 0.098], [0.128, 0.107, 0.194], [0.228, 0.196, 0.324],
    [0.374, 0.332, 0.486], [0.564, 0.518, 0.656], [0.800, 0.762, 0.832], [0.958, 0.935, 0.906]
  ];
  var DARKER_RAMP = [
    [0, 0, 0.003], [0.040, 0.034, 0.068], [0.088, 0.074, 0.140], [0.165, 0.140, 0.245],
    [0.280, 0.248, 0.375], [0.440, 0.400, 0.520], [0.660, 0.620, 0.700], [0.860, 0.840, 0.820]
  ];
  var WEATHERS = ['', 'woods', 'dust', 'drizzle', 'storm', 'sparkle', 'heat', 'steam'];
  var FLOORS = ['grass', 'flag', 'wet', 'cobble', 'plank', 'checker', 'sand', 'metal'];

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function r3(n) { return Math.round(Number(n) * 1000) / 1000; }
  function hexByte(v) { var n = clamp(Math.round(v), 0, 255); return (n < 16 ? '0' : '') + n.toString(16); }
  function rgbToHex(rgb) {
    if (!rgb || rgb.length < 3) return '#000000';
    return '#' + hexByte(rgb[0] * 255) + hexByte(rgb[1] * 255) + hexByte(rgb[2] * 255);
  }
  function hexToRgb01(hex) {
    var s = String(hex || '#000000').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16);
    if (isNaN(n)) return [0, 0, 0];
    return [r3(((n >> 16) & 255) / 255), r3(((n >> 8) & 255) / 255), r3((n & 255) / 255)];
  }
  function normHex(h) {
    var s = String(h || '#000000').trim();
    if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : '#000000';
  }
  function sameJson(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  /* ── section: mood (whole-game night grade + pixelation) ──────── */
  function uRampArr() {
    var G = NEU.gfx;
    return G && G.grade && G.grade.resources && G.grade.resources.fu && G.grade.resources.fu.uniforms
      ? G.grade.resources.fu.uniforms.uRamp : null;
  }
  function getMoodStop(i) {
    var u = uRampArr();
    if (!u) return SHIPPED_RAMP[i].slice();
    return [r3(u[i * 3]), r3(u[i * 3 + 1]), r3(u[i * 3 + 2])];
  }
  function setMoodStop(i, val) {
    var u = uRampArr();
    if (!u || i < 0 || i > 7) return;
    var rgb = val == null ? SHIPPED_RAMP[i] : typeof val === 'string' ? hexToRgb01(val) : val;
    if (!rgb || rgb.length < 3) return;
    u[i * 3] = Number(rgb[0]) || 0;
    u[i * 3 + 1] = Number(rgb[1]) || 0;
    u[i * 3 + 2] = Number(rgb[2]) || 0;
  }
  var MOOD_NAMES: any = {
    keep: 'colour kept', dark: 'darkness', fight: 'darkness in fights',
    lines: 'pixel size (1080/lines)', fightLines: 'pixel size in fights (1080/fightLines)'
  };
  S.conv.px = { out: function (lines) { return Math.round((1080 / Math.max(1, lines)) * 100) / 100; }, to: function (px) { return Math.max(45, Math.round(1080 / clamp(Number(px) || 1, 1, 24))); } };
  S.conv.neg = { out: function (v) { return -Number(v); }, to: function (v) { return -Number(v); } };
  S.section('mood', {
    get: function (k) {
      if (k.indexOf('ramp.') === 0) return getMoodStop(parseInt(k.slice(5), 10));
      return NEU.gfx && NEU.gfx.mood ? NEU.gfx.mood[k] : SHIPPED_MOOD[k];
    },
    apply: function (map) {
      var G = NEU.gfx;
      if (!G || !G.mood) return;
      Object.keys(map).forEach(function (k) {
        var v = map[k];
        if (k in SHIPPED_MOOD) {
          G.mood[k] = v == null ? SHIPPED_MOOD[k] : Number(v);
        } else if (k.indexOf('ramp.') === 0) {
          setMoodStop(parseInt(k.slice(5), 10), v);
        } else if (k === 'ramp' && Array.isArray(v)) {
          for (var i = 0; i < 8; i++) setMoodStop(i, v.length === 24 ? [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]] : v[i]);
        }
      });
      if (G.grade && G.grade.resources && G.grade.resources.fu) G.grade.resources.fu.update();
      if (G.repaint) G.repaint();
    },
    name: function (k) {
      if (MOOD_NAMES[k]) return 'whole game ' + MOOD_NAMES[k];
      if (k.indexOf('ramp.') === 0) return 'whole game night colour ' + (parseInt(k.slice(5), 10) + 1);
      return 'whole game ' + k;
    }
  });

  /* ── section: zone (per-place light, floor, weather, ramp, grade) ─ */
  var ZONE_NAMES: any = {
    ambient: 'room light', night: 'shadow colour', warm: 'lamp warmth', weather: 'weather',
    floor: 'floor style', moon: 'moonlight', sky: 'starry sky',
    'grade.tint': 'tint colour', 'grade.amt': 'tint strength', 'grade.desat': 'fade colour',
    'grade.gain': 'brightness', 'grade.lift': 'lift shadows'
  };
  function shippedZone(zName) {
    var L = NEU.engineLook;
    return (L && L.shippedZones && L.shippedZones[zName]) || null;
  }
  function zoneRampBase(zName) {
    var L = NEU.engineLook, s0 = shippedZone(zName);
    if (s0 && s0.ramp) return s0.ramp;
    if (zName === 'dad' && L && L.shippedZones && L.shippedZones.home && L.shippedZones.home.ramp) return L.shippedZones.home.ramp;
    return ['#0A0A0B', '#1E1E23', '#34313B', '#4C4554', '#675B6A', '#807180'];
  }
  function ensureZoneRamp(zName, z) {
    if (!z.ramp) z.ramp = zoneRampBase(zName).slice();
    return z.ramp;
  }
  function ensureZoneGrade(zName, z) {
    if (!z.grade) {
      var s0 = shippedZone(zName), g0 = (s0 && s0.grade) || { tint: '#000000', amt: 0, desat: 0, gain: 1, lift: 0 };
      z.grade = { tint: g0.tint, amt: g0.amt, desat: g0.desat, gain: g0.gain, lift: g0.lift };
    }
    return z.grade;
  }
  S.section('zone', {
    get: function (full) {
      var dot = full.indexOf('.'), name = full.slice(0, dot), f = full.slice(dot + 1), L = NEU.engineLook, z = L && L.zones && L.zones[name];
      if (!z) return null;
      if (f === 'night' || f === 'warm') return normHex(z[f]);
      if (f === 'moon' || f === 'sky') return !!z[f];
      if (f === 'weather') return z.weather || null;
      if (f.indexOf('ramp.') === 0) return normHex((z.ramp || zoneRampBase(name))[+f.slice(5)]);
      if (f.indexOf('grade.') === 0) { var g = ensureZoneGrade(name, z); return f === 'grade.tint' ? normHex(g.tint) : g[f.slice(6)]; }
      return z[f];
    },
    apply: function (map) {
      var L = NEU.engineLook;
      if (!L || !L.zones) return;
      var touched: any = {}, any = false;
      Object.keys(map).forEach(function (full) {
        var dot = full.indexOf('.');
        if (dot <= 0) return;
        var zName = full.slice(0, dot), field = full.slice(dot + 1), z = L.zones[zName], s0 = shippedZone(zName), v = map[full];
        if (!z) return;
        touched[zName] = 1; any = true;
        if (field === 'weather') {
          z.weather = v || null;
        } else if (field === 'ambient') {
          z.ambient = v == null ? (s0 ? s0.ambient : 0.7) : Number(v);
        } else if (field === 'night' || field === 'warm' || field === 'floor') {
          z[field] = v == null ? (s0 ? s0[field] : z[field]) : String(v);
        } else if (field === 'moon' || field === 'sky') {
          z[field] = v == null ? !!(s0 && s0[field]) : !!v;
        } else if (field.indexOf('ramp.') === 0) {
          var idx = parseInt(field.slice(5), 10), rp = ensureZoneRamp(zName, z), rb = zoneRampBase(zName);
          if (idx >= 0 && idx < 6) rp[idx] = v == null ? rb[idx] : String(v);
        } else if (field === 'ramp' && Array.isArray(v) && v.length === 6) {
          z.ramp = v.slice();
        } else if (field.indexOf('grade.') === 0) {
          var gf = field.slice(6), gr = ensureZoneGrade(zName, z), g0 = (s0 && s0.grade) || { tint: '#000000', amt: 0, desat: 0, gain: 1, lift: 0 };
          if (gf === 'tint') gr.tint = v == null ? g0.tint : String(v);
          else if (gf in g0) gr[gf] = v == null ? g0[gf] : Number(v);
        } else if (field === 'grade' && v && typeof v === 'object') {
          var gg = ensureZoneGrade(zName, z);
          Object.keys(v).forEach(function (gk) { gg[gk] = v[gk]; });
        }
      });
      if (!any) return;
      var zs = Object.keys(touched);
      if (L.invalidate) L.invalidate(zs.length === 1 ? zs[0] : undefined);
      if (NEU.gfx && NEU.gfx.repaint) NEU.gfx.repaint();
    },
    name: function (full) {
      var dot = full.indexOf('.');
      if (dot <= 0) return full;
      var zName = full.slice(0, dot), field = full.slice(dot + 1);
      if (ZONE_NAMES[field]) return zName + ': ' + ZONE_NAMES[field];
      if (field.indexOf('ramp.') === 0) return zName + ': palette colour ' + (parseInt(field.slice(5), 10) + 1);
      return zName + ': ' + field;
    }
  });

  /* ── section: tune (gameplay feel through NEU.tune) ───────────── */
  var shippedTune: any = {};
  var TUNE_GROUPS = [
    { id: 'walk', title: 'walking', items: [
      { key: 'walk.speed', label: 'walk speed', min: 40, max: 240, step: 4 },
      { key: 'walk.accel', label: 'speed-up', min: 200, max: 3000, step: 50 },
      { key: 'walk.friction', label: 'stopping grip', min: 200, max: 3500, step: 50 },
      { key: 'walk.camFollow', label: 'camera follow', min: 1, max: 30, step: 0.5 },
      { key: 'walk.camLead', label: 'camera lead', min: 0, max: 48, step: 1 }
    ] },
    { id: 'plat', title: 'side-view jumping', note: 'For mountain and side-view stages. Dungeon movement is locked to recorded runs.', items: [
      { key: 'plat.run', label: 'run speed', min: 80, max: 360, step: 5 },
      { key: 'plat.runAccel', label: 'run speed-up', min: 400, max: 5000, step: 100 },
      { key: 'plat.air', label: 'air steering', min: 0.1, max: 1.2, step: 0.05 },
      { key: 'plat.jump', label: 'jump height', min: 80, max: 420, step: 5, neg: true },
      { key: 'plat.varJump', label: 'jump hold (s)', min: 0.05, max: 0.45, step: 0.01 },
      { key: 'plat.grav', label: 'gravity', min: 600, max: 3600, step: 50 },
      { key: 'plat.coyote', label: 'ledge grace (s)', min: 0, max: 0.3, step: 0.01 },
      { key: 'plat.dash', label: 'dash speed', min: 200, max: 900, step: 20 }
    ] },
    { id: 'hits.small', title: 'light hits', hit: 'small', items: [
      { key: 'hits.small.shake', label: 'screen shake', min: 0, max: 1, step: 0.02 },
      { key: 'hits.small.stop', label: 'freeze (s)', min: 0, max: 0.3, step: 0.005 },
      { key: 'hits.small.flash', label: 'screen flash', min: 0, max: 0.3, step: 0.01 },
      { key: 'hits.small.parts', label: 'sparks', min: 0, max: 80, step: 1 }
    ] },
    { id: 'hits.medium', title: 'medium hits', hit: 'medium', items: [
      { key: 'hits.medium.shake', label: 'screen shake', min: 0, max: 1, step: 0.02 },
      { key: 'hits.medium.stop', label: 'freeze (s)', min: 0, max: 0.3, step: 0.005 },
      { key: 'hits.medium.flash', label: 'screen flash', min: 0, max: 0.3, step: 0.01 },
      { key: 'hits.medium.parts', label: 'sparks', min: 0, max: 80, step: 1 }
    ] },
    { id: 'hits.large', title: 'heavy hits', hit: 'large', items: [
      { key: 'hits.large.shake', label: 'screen shake', min: 0, max: 1, step: 0.02 },
      { key: 'hits.large.stop', label: 'freeze (s)', min: 0, max: 0.3, step: 0.005 },
      { key: 'hits.large.flash', label: 'screen flash', min: 0, max: 0.3, step: 0.01 },
      { key: 'hits.large.parts', label: 'sparks', min: 0, max: 80, step: 1 }
    ] },
    { id: 'hits.huge', title: 'boss hits', hit: 'huge', items: [
      { key: 'hits.huge.shake', label: 'screen shake', min: 0, max: 1, step: 0.02 },
      { key: 'hits.huge.stop', label: 'freeze (s)', min: 0, max: 0.3, step: 0.005 },
      { key: 'hits.huge.flash', label: 'screen flash', min: 0, max: 0.3, step: 0.01 },
      { key: 'hits.huge.parts', label: 'sparks', min: 0, max: 80, step: 1 }
    ] },
    { id: 'dungeon', title: 'dungeon', items: [
      { key: 'dungeon.playerHp', label: 'player hearts', min: 1, max: 12, step: 1 },
      { key: 'dungeon.hurtInv', label: 'mercy time (s)', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'dungeon.foeSpeed', label: 'enemy speed', min: 0.25, max: 2.5, step: 0.05 },
      { key: 'dungeon.foeHp', label: 'enemy health', min: 0.5, max: 3, step: 0.25 },
      { key: 'dungeon.foeFire', label: 'enemy fire', min: 0.3, max: 2.5, step: 0.05 }
    ] },
    { id: 'text', title: 'text speed', talk: true, items: [
      { key: 'text.charMs', label: 'letter ms', min: 0, max: 90, step: 2, hint: '0 shows the line at once; smaller is faster' }
    ] }
  ];
  var TUNE_LABELS: any = {};
  TUNE_GROUPS.forEach(function (g) {
    g.items.forEach(function (it) { TUNE_LABELS[it.key] = g.title + ': ' + it.label; });
  });

  function captureShippedTune(k) {
    if (!(k in shippedTune) && NEU.tune && NEU.tune.get) {
      var cur = NEU.tune.get(k);
      if (cur != null && typeof cur !== 'object') shippedTune[k] = cur;
    }
  }
  S.section('tune', {
    get: function (k) { return NEU.tune && NEU.tune.get ? NEU.tune.get(k) : null; },
    apply: function (map) {
      if (!NEU.tune || !NEU.tune.get || !NEU.tune.set) return;
      Object.keys(map).forEach(function (k) {
        if (NEU.tune.get(k) === null) return;
        captureShippedTune(k);
        var v = map[k];
        if (v == null && k in shippedTune) v = shippedTune[k];
        if (v != null) NEU.tune.set(k, v);
      });
      if (NEU.gfx && NEU.gfx.repaint) NEU.gfx.repaint();
    },
    name: function (k) { return TUNE_LABELS[k] ? TUNE_LABELS[k] + ' (' + k + ')' : k; }
  });

  /* ── helpers for controls ─────────────────────────────────────── */
  function pixelBinding(key) {
    return {
      section: 'mood', key: key, conv: 'px',
      get: function () {
        var m = NEU.gfx && NEU.gfx.mood;
        var lines = m ? m[key] : SHIPPED_MOOD[key];
        return Math.round((1080 / Math.max(1, lines)) * 100) / 100;
      },
      set: function (px) {
        var m = NEU.gfx && NEU.gfx.mood;
        if (!m) return;
        var toLines = Math.max(45, Math.round(1080 / clamp(Number(px) || 1, 1, 24)));
        S.commit('mood', [{ key: key, from: m[key], to: toLines }]);
      }
    };
  }
  function rampGradient(hexes) {
    var stops = hexes.map(function (c, i) {
      var p = Math.round((i / Math.max(1, hexes.length - 1)) * 100);
      return c + ' ' + p + '%';
    });
    return 'linear-gradient(90deg,' + stops.join(',') + ')';
  }
  function currentZoneName() {
    var E = NEU.engine, L = NEU.engineLook, P = NEU.plat;
    var ez = E && E.running && E.zone ? E.zone() : null;
    if (ez && L && L.zones && L.zones[ez]) return ez;
    if (P && P.running && P.running() && P.level0 && P.level0()) {
      var tz = P.level0().tileset;
      if (tz && L && L.zones && L.zones[tz]) return tz;
    }
    return null;
  }
  function applyMoodPreset(targetMood, targetRamp) {
    var G = NEU.gfx;
    if (!G || !G.mood) return;
    var entries: any[] = [];
    Object.keys(targetMood).forEach(function (k) {
      entries.push({ key: k, from: G.mood[k], to: targetMood[k] });
    });
    if (targetRamp) {
      for (var i = 0; i < 8; i++) entries.push({ key: 'ramp.' + i, from: getMoodStop(i), to: targetRamp[i] });
    }
    S.commit('mood', entries);
    S.refresh();
  }
  function isMoodPreset(targetMood, targetRamp) {
    var G = NEU.gfx;
    if (!G || !G.mood) return false;
    var keys = Object.keys(targetMood);
    for (var i = 0; i < keys.length; i++) {
      if (Math.abs(Number(G.mood[keys[i]]) - Number(targetMood[keys[i]])) > 0.005) return false;
    }
    if (targetRamp) {
      for (var j = 0; j < 8; j++) {
        var cur = getMoodStop(j), t = targetRamp[j];
        if (Math.abs(cur[0] - t[0]) > 0.005 || Math.abs(cur[1] - t[1]) > 0.005 || Math.abs(cur[2] - t[2]) > 0.005) return false;
      }
    }
    return true;
  }
  function resetSectionPrefix(sec, prefix) {
    var c = S.config && S.config.changes && S.config.changes[sec];
    if (!c) return;
    var entries: any[] = [];
    Object.keys(c).forEach(function (k) {
      if (!prefix || k.indexOf(prefix) === 0) entries.push({ key: k, from: c[k].to, to: c[k].from });
    });
    if (entries.length) { S.commit(sec, entries); S.refresh(); }
  }
  function hasChanges(sec, prefix?) {
    var c = S.config && S.config.changes && S.config.changes[sec];
    if (!c) return false;
    return Object.keys(c).some(function (k) { return !prefix || k.indexOf(prefix) === 0; });
  }
  function shippedHint(sec, key, live, displayFn?) {
    var orig = S.original(sec, key, live);
    if (sameJson(orig, live)) return null;
    var shown = displayFn ? displayFn(orig) : orig;
    return 'shipped: ' + (shown === null ? 'none' : shown);
  }

  /* ── tab: look ────────────────────────────────────────────────── */
  var lastZone: any = null, watchT: any = 0;
  S.tab({
    id: 'look', label: 'look', sections: ['mood', 'zone'],
    enter: function () {
      lastZone = currentZoneName();
      clearInterval(watchT);
      watchT = setInterval(function () {
        var z = currentZoneName();
        if (z !== lastZone) { lastZone = z; S.refresh(); }
      }, 400);
    },
    leave: function () { clearInterval(watchT); watchT = 0; },
    draw: function (el) {
      var G = NEU.gfx, L = NEU.engineLook, h = S.h;
      el.appendChild(S.title('whole game'));
      if (!G || !G.mood) {
        el.appendChild(S.note('Graphics are still starting up.'));
      } else {
        var noDark = { keep: 1, dark: 0, fight: 0 };
        var darker = { keep: 0.75, dark: 1, fight: 0.72 };
        el.appendChild(h('div', { 'class': 'st-list' }, [
          S.button('shipped', function () { applyMoodPreset(SHIPPED_MOOD, SHIPPED_RAMP); }, isMoodPreset(SHIPPED_MOOD, SHIPPED_RAMP)),
          S.button('no darkness', function () { applyMoodPreset(noDark, SHIPPED_RAMP); }, isMoodPreset(noDark, null)),
          S.button('darker', function () { applyMoodPreset(darker, DARKER_RAMP); }, isMoodPreset(darker, DARKER_RAMP))
        ]));
        el.appendChild(S.slider('colour kept', S.bind('mood', 'keep', function () { return G.mood.keep; }), 0, 1.5, 0.02,
          shippedHint('mood', 'keep', G.mood.keep)));
        el.appendChild(S.slider('darkness', S.bind('mood', 'dark', function () { return G.mood.dark; }), 0, 1, 0.02,
          shippedHint('mood', 'dark', G.mood.dark)));
        el.appendChild(S.slider('fight dark', S.bind('mood', 'fight', function () { return G.mood.fight; }), 0, 1, 0.02,
          shippedHint('mood', 'fight', G.mood.fight)));
        el.appendChild(S.slider('pixel size', pixelBinding('lines'), 1, 12, 0.5,
          shippedHint('mood', 'lines', G.mood.lines, function (ln) { return Math.round((1080 / ln) * 100) / 100; }) || 'bigger is chunkier'));
        el.appendChild(S.slider('fight pixels', pixelBinding('fightLines'), 1, 12, 0.5,
          shippedHint('mood', 'fightLines', G.mood.fightLines, function (ln) { return Math.round((1080 / ln) * 100) / 100; })));

        var nightHexes: string[] = [];
        for (var ni = 0; ni < 8; ni++) nightHexes.push(rgbToHex(getMoodStop(ni)));
        var nightStrip = h('div', { 'aria-label': 'night ramp preview',
          style: 'height:18px;border:1px solid #5C5C70;margin:8px 0 4px;background:' + rampGradient(nightHexes) });
        var nightRow = h('div', { style: 'display:flex;gap:4px;margin:0 0 6px' });
        var makeNightPicker = function (idx) {
          var sw = h('input', {
            type: 'color', value: nightHexes[idx],
            title: 'night colour ' + (idx + 1) + ' of 8',
            'aria-label': 'night colour ' + (idx + 1),
            style: 'flex:1;min-width:0;width:auto;height:28px;padding:2px',
            oninput: function () {
              nightHexes[idx] = sw.value;
              nightStrip.style.background = rampGradient(nightHexes);
              S.commit('mood', [{ key: 'ramp.' + idx, from: getMoodStop(idx), to: hexToRgb01(sw.value) }]);
            }
          });
          return sw;
        };
        for (var nj = 0; nj < 8; nj++) nightRow.appendChild(makeNightPicker(nj));
        el.appendChild(S.note('night colours (black to white)'));
        el.appendChild(nightStrip);
        el.appendChild(nightRow);
      }

      var zName = currentZoneName();
      el.appendChild(S.title(zName ? 'this place (' + zName + ')' : 'this place'));
      if (!zName || !L || !L.zones || !L.zones[zName]) {
        el.appendChild(S.note('Open a walking room or dungeon stage to edit that place\'s light, floor and weather.'));
        return;
      }
      var z = L.zones[zName], zp = zName + '.';
      if (hasChanges('zone', zp)) {
        el.appendChild(h('div', { 'class': 'st-list' }, [
          S.button('back to shipped (' + zName + ')', function () { resetSectionPrefix('zone', zp); })
        ]));
      }
      el.appendChild(S.slider('room light', S.bind('zone', zp + 'ambient', function () { return z.ambient; }), 0, 1.5, 0.02,
        shippedHint('zone', zp + 'ambient', z.ambient)));
      el.appendChild(S.color('shadow colour', S.bind('zone', zp + 'night', function () { return normHex(z.night); }),
        shippedHint('zone', zp + 'night', normHex(z.night))));
      el.appendChild(S.color('lamp warmth', S.bind('zone', zp + 'warm', function () { return normHex(z.warm); }),
        shippedHint('zone', zp + 'warm', normHex(z.warm))));
      el.appendChild(S.select('weather', S.bind('zone', zp + 'weather', function () { return z.weather || null; }), WEATHERS,
        shippedHint('zone', zp + 'weather', z.weather || null)));

      var customFloor = false;
      if (NEU.engine && NEU.engine.running && NEU.engine.api && NEU.engine.api.ents) {
        var ents = NEU.engine.api.ents() || [];
        customFloor = ents.some(function (e) { return !e.dead && /floor$/.test(e.t); });
      }
      el.appendChild(S.select('floor style', S.bind('zone', zp + 'floor', function () { return z.floor; }), FLOORS,
        shippedHint('zone', zp + 'floor', z.floor) || (customFloor ? 'used by tile-baked rooms in this place' : null)));
      el.appendChild(S.check('moonlight', S.bind('zone', zp + 'moon', function () { return !!z.moon; }),
        shippedHint('zone', zp + 'moon', !!z.moon)));
      el.appendChild(S.check('starry sky', S.bind('zone', zp + 'sky', function () { return !!z.sky; }),
        shippedHint('zone', zp + 'sky', !!z.sky)));

      var zRampSrc = z.ramp || zoneRampBase(zName);
      var zHexes = zRampSrc.map(normHex);
      var zStrip = h('div', { 'aria-label': 'place palette preview',
        style: 'height:18px;border:1px solid #5C5C70;margin:8px 0 4px;background:' + rampGradient(zHexes) });
      var zRow = h('div', { style: 'display:flex;gap:4px;margin:0 0 6px' });
      var makeZonePicker = function (idx) {
        var sw = h('input', {
          type: 'color', value: zHexes[idx],
          title: 'place colour ' + (idx + 1) + ' of 6',
          'aria-label': 'place colour ' + (idx + 1),
          style: 'flex:1;min-width:0;width:auto;height:28px;padding:2px',
          oninput: function () {
            var rp = ensureZoneRamp(zName, z), prev = normHex(rp[idx]);
            zHexes[idx] = sw.value;
            zStrip.style.background = rampGradient(zHexes);
            S.commit('zone', [{ key: zp + 'ramp.' + idx, from: prev, to: sw.value }]);
          }
        });
        return sw;
      };
      for (var zi = 0; zi < 6; zi++) zRow.appendChild(makeZonePicker(zi));
      el.appendChild(S.note('place palette (dark to light)'));
      el.appendChild(zStrip);
      el.appendChild(zRow);

      var gr = ensureZoneGrade(zName, z);
      el.appendChild(S.note('place colour tint'));
      el.appendChild(S.color('tint colour', S.bind('zone', zp + 'grade.tint', function () { return normHex(gr.tint); }),
        gr.amt ? shippedHint('zone', zp + 'grade.tint', normHex(gr.tint)) : 'shows once tint strength is above 0'));
      el.appendChild(S.slider('tint strength', S.bind('zone', zp + 'grade.amt', function () { return gr.amt; }), 0, 1, 0.02,
        shippedHint('zone', zp + 'grade.amt', gr.amt)));
      el.appendChild(S.slider('fade colour', S.bind('zone', zp + 'grade.desat', function () { return gr.desat; }), 0, 1, 0.02,
        shippedHint('zone', zp + 'grade.desat', gr.desat)));
      el.appendChild(S.slider('brightness', S.bind('zone', zp + 'grade.gain', function () { return gr.gain; }), 0.2, 2, 0.02,
        shippedHint('zone', zp + 'grade.gain', gr.gain)));
      el.appendChild(S.slider('lift shadows', S.bind('zone', zp + 'grade.lift', function () { return gr.lift; }), -0.3, 0.3, 0.01,
        shippedHint('zone', zp + 'grade.lift', gr.lift)));
    }
  });

  /* ── tab: feel ────────────────────────────────────────────────── */
  function testHit(tier) {
    var J = NEU.juice;
    if (!J || !J.hit) return;
    var t = J.hit(tier);
    if (!J.burst || !t || !t.parts) return;
    var E = NEU.engine, P = NEU.plat;
    if (E && E.running && E.api && E.debug) {
      var pl = E.api.player, cam = E.debug.cam, sc = E.debug.scale || 3;
      J.burst(Math.round((pl.x - cam.x) * sc), Math.round((pl.y - 8 - cam.y) * sc), t.parts, '#B892FF');
    } else if (P && P.running && P.running() && P.hero) {
      var h = P.hero();
      J.burst(h.x, h.y - 11, t.parts, '#B892FF');
    } else {
      J.burst(Math.round((innerWidth - S.width) / 2), Math.round(innerHeight / 2), t.parts, '#B892FF');
    }
    if (NEU.gfx && NEU.gfx.repaint) NEU.gfx.repaint();
  }
  function tuneBinding(it) {
    return {
      section: 'tune', key: it.key, conv: it.neg ? 'neg' : '',
      get: function () {
        var v = NEU.tune && NEU.tune.get ? NEU.tune.get(it.key) : 0;
        if (v == null) return 0;
        return it.neg ? -Number(v) : Number(v);
      },
      set: function (uiVal) {
        if (!NEU.tune || !NEU.tune.get) return;
        captureShippedTune(it.key);
        var rawFrom = NEU.tune.get(it.key);
        var rawTo = it.neg ? -Number(uiVal) : Number(uiVal);
        S.commit('tune', [{ key: it.key, from: rawFrom, to: rawTo }]);
      }
    };
  }

  S.tab({
    id: 'feel', label: 'feel', sections: ['tune'],
    draw: function (el) {
      var h = S.h;
      if (!NEU.tune || !NEU.tune.get) {
        el.appendChild(S.note('Tuning is not ready yet.'));
        return;
      }
      if (hasChanges('tune')) {
        el.appendChild(h('div', { 'class': 'st-list' }, [
          S.button('all feel back to shipped', function () { resetSectionPrefix('tune', ''); })
        ]));
      }
      TUNE_GROUPS.forEach(function (g: any) {
        var avail = g.items.filter(function (it) { return NEU.tune.get(it.key) !== null; });
        if (!avail.length) return;
        el.appendChild(S.title(g.title));
        if (g.note) el.appendChild(S.note(g.note));
        var actions: any[] = [];
        if (g.hit) actions.push(S.button('test ' + g.title.slice(0, -1), function () { testHit(g.hit); }));
        if (g.talk) actions.push(S.button('test dialogue', function () {
          if (NEU.talk) NEU.talk(['* testing how fast these words appear on screen.'], 'sans');
        }));
        actions.push(S.button('back to shipped', function () { resetSectionPrefix('tune', g.id + '.'); }));
        el.appendChild(h('div', { 'class': 'st-list' }, actions));
        avail.forEach(function (it) {
          var raw = NEU.tune.get(it.key);
          var sh = shippedHint('tune', it.key, raw, it.neg ? function (v) { return -Number(v); } : null);
          el.appendChild(S.slider(it.label, tuneBinding(it), it.min, it.max, it.step, sh || it.hint || null));
        });
      });
    }
  });
})();
