/* tune.js — live tuning surface for the dev console.
   NEU.tune.table(path, obj) registers a live object; `tune <path> <value>`
   (dev console) sets a numeric leaf by dotted path; `tune dump` prints
   every table as JSON for paste-back. Sliders are a future slice. */
(function () {
  var NEU: any = window.NEU = window.NEU || {};
  var tables: any = {};
  function findTable(path) {
    var best = '', k;
    for (k in tables) {
      if ((path === k || path.indexOf(k + '.') === 0) && k.length > best.length) best = k;
    }
    return best;
  }
  function resolve(path) {
    var s = String(path || ''), tk = findTable(s), cur: any, parts, i;
    if (tk) {
      cur = tables[tk];
      if (s === tk) return cur;
      parts = s.slice(tk.length + 1).split('.');
    } else {
      cur = tables;
      parts = s.split('.');
    }
    for (i = 0; i < parts.length; i++) {
      if (cur == null || typeof cur !== 'object') return null;
      cur = cur[parts[i]];
    }
    return cur;
  }
  function setLeaf(path, value) {
    var s = String(path || ''), tk = findTable(s), cur: any, parts, i;
    if (tk && s !== tk) {
      cur = tables[tk];
      parts = s.slice(tk.length + 1).split('.');
    } else {
      parts = s.split('.');
      if (parts.length < 2) return false;
      cur = tables;
    }
    for (i = 0; i < parts.length - 1; i++) {
      if (cur == null || typeof cur !== 'object') return false;
      cur = cur[parts[i]];
    }
    if (cur == null || typeof cur !== 'object') return false;
    var n = Number(value);
    cur[parts[parts.length - 1]] = isNaN(n) ? value : n;
    return true;
  }
  var charMsOverride: any = null;
  function currentCharMs() {
    if (charMsOverride !== null) return charMsOverride;
    var v = NEU.save && NEU.save.flag ? NEU.save.flag('opt_textSpeed') : null;
    if (v === 'instant') return 0;
    if (v === 'fast') return 14;
    if (v === 'slow') return 90;
    return (NEU.settings && NEU.settings.textSlow) ? 84 : 42;
  }
  function applyCharMs(v) {
    v = Math.max(0, Math.min(120, Number(v)));
    if (!isFinite(v)) return;
    charMsOverride = v === 42 ? null : v;
    var tier = v <= 7 ? 'instant' : v <= 28 ? 'fast' : v > 87 ? 'slow' : 'standard';
    if (NEU.settings) NEU.settings.textSlow = (tier === 'standard' && v > 63);
    if (NEU.save && NEU.save.flag) {
      var cur = NEU.save.flag('opt_textSpeed') || 'standard';
      if (cur !== tier) NEU.save.flag('opt_textSpeed', tier);
    }
  }
  if (NEU.juice && NEU.juice.tiers) tables.hits = NEU.juice.tiers;
  tables.text = {
    get charMs() { return currentCharMs(); },
    set charMs(v) { applyCharMs(v); }
  };
  NEU.tune = {
    tables: tables,
    table: function (path, obj) { tables[path] = obj; return obj; },
    get: resolve,
    set: setLeaf,
    dump: function () {
      var out = {};
      for (var k in tables) out[k] = tables[k];
      return JSON.stringify(out);
    },
    paths: function () { return Object.keys(tables); }
  };
})();
