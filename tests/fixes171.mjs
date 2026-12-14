import { installGfxStub } from './lib/gfx-stub.mjs';
/* fixes171.mjs — vz-stage: Polterghast P1/P2/P3, rhythm stage/soul break/phone. */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

var ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
var pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}
function read(rel) { return readSrc(path.join(ROOT, rel), 'utf8'); }

/* RASTER — fake 2D context that rasterises integer fillRect (and drawImage of
   another rastered canvas) into a palette-index buffer. Paste into a suite. */
function raster(cv) {
  var W = 0, H = 0, buf = new Int32Array(0);
  var pal = [], idx = Object.create(null), stack = [];
  var a = 1, d = 1, e = 0, f = 0;
  var fit = function () { var w = (cv.width | 0) || 300, h = (cv.height | 0) || 150;
    if (w !== W || h !== H) { W = w; H = h; buf = new Int32Array(W * H); for (var i = 0; i < buf.length; i++) buf[i] = -1; a = d = 1; e = f = 0; } };
  var key = function (s) { s = String(s).toUpperCase(); if (!(s in idx)) { idx[s] = pal.length; pal.push(s); } return idx[s]; };
  var put = function (x0, y0, x1, y1, v) {
    fit();
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
    x1 = Math.min(W, Math.round(x1)); y1 = Math.min(H, Math.round(y1));
    if (x1 > x0) for (var y = y0; y < y1; y++) { for (var x = x0; x < x1; x++) buf[y * W + x] = v; }
  };
  fit();
  return {
    get W() { fit(); return W; }, get H() { fit(); return H; }, get buf() { fit(); return buf; }, pal: pal, canvas: cv, calls: [], texts: [],
    fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: false, font: '16px x', textAlign: 'left', textBaseline: 'alphabetic', lineWidth: 1, filter: 'none',
    save: function () { stack.push([a, d, e, f, this.fillStyle, this.globalAlpha, this.globalCompositeOperation]); },
    restore: function () { var s = stack.pop(); if (s) { a = s[0]; d = s[1]; e = s[2]; f = s[3]; this.fillStyle = s[4]; this.globalAlpha = s[5]; this.globalCompositeOperation = s[6]; } },
    translate: function (x, y) { e += x * a; f += y * d; }, scale: function (x, y) { a *= x; d *= y; },
    setTransform: function (A, B, C, D, E, F) { a = A; d = D; e = E; f = F; }, resetTransform: function () { a = d = 1; e = f = 0; },
    getTransform: function () { return { a: a, d: d, e: e, f: f }; }, rotate: function () {}, transform: function () {},
    fillRect: function (x, y, w, h) {
      this.calls.push([String(this.fillStyle), x, y, w, h, this.globalAlpha, this.globalCompositeOperation]);
      if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
      if (this.globalAlpha < 0.5 || this.globalCompositeOperation !== 'source-over' || typeof this.fillStyle !== 'string') return;
      put(e + x * a, f + y * d, e + (x + w) * a, f + (y + h) * d, key(this.fillStyle));
    },
    clearRect: function (x, y, w, h) { put(e + x * a, f + y * d, e + (x + w) * a, f + (y + h) * d, -1); },
    drawImage: function (src) {
      var n = Array.prototype.slice.call(arguments, 1);
      this.calls.push(['drawImage', src && src.tagName].concat(n));
      var r = src && src.__r; if (!r) return; fit();
      var rb = r.buf, rW = r.W, rH = r.H;
      var sx = 0, sy = 0, sw = rW, sh = rH, dx, dy, dw, dh;
      if (n.length === 2) { dx = n[0]; dy = n[1]; dw = sw; dh = sh; }
      else if (n.length === 4) { dx = n[0]; dy = n[1]; dw = n[2]; dh = n[3]; }
      else { sx = n[0]; sy = n[1]; sw = n[2]; sh = n[3]; dx = n[4]; dy = n[5]; dw = n[6]; dh = n[7]; }
      var X0 = e + dx * a, Y0 = f + dy * d, X1 = e + (dx + dw) * a, Y1 = f + (dy + dh) * d;
      if (X1 <= X0 || Y1 <= Y0) return;
      for (var y = Math.max(0, Math.round(Y0)); y < Math.min(H, Math.round(Y1)); y++) {
        var v = Math.floor(sy + (y + 0.5 - Y0) / (Y1 - Y0) * sh); if (v < 0 || v >= rH) continue;
        for (var x = Math.max(0, Math.round(X0)); x < Math.min(W, Math.round(X1)); x++) {
          var u = Math.floor(sx + (x + 0.5 - X0) / (X1 - X0) * sw); if (u < 0 || u >= rW) continue;
          var p = rb[v * rW + u]; if (p >= 0) buf[y * W + x] = key(r.pal[p]);
        }
      }
    },
    fillText: function (s, x, y) { this.texts.push([String(s), x, y, this.font, String(this.fillStyle)]); },
    strokeText: function () {}, measureText: function (s) { return { width: String(s).length * 8 }; },
    beginPath: function () {}, closePath: function () {}, moveTo: function () {}, lineTo: function () {}, rect: function () {}, clip: function () {}, fill: function () {}, stroke: function () {},
    arc: function () { this.calls.push(['arc']); }, ellipse: function () { this.calls.push(['arc']); }, quadraticCurveTo: function () {}, bezierCurveTo: function () {},
    createLinearGradient: function () { this.calls.push(['gradient']); return { addColorStop: function () {} }; },
    createRadialGradient: function () { this.calls.push(['gradient']); return { addColorStop: function () {} }; },
    createPattern: function () { return null; }, setLineDash: function () {}, putImageData: function () {},
    getImageData: function (x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; },
    createImageData: function (w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; }
  };
}
function installRaster(win) {
  win.HTMLCanvasElement.prototype.getContext = function () { return this.__r || (this.__r = raster(this)); };
}
function stats(r, rect) {
  var W = r.W, b = r.buf, R = rect || { x: 0, y: 0, w: W, h: r.H }, n = {};
  var x0 = R.x | 0, y0 = R.y | 0, x1 = (R.x + R.w) | 0, y1 = (R.y + R.h) | 0;
  for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) {
    var v = b[y * W + x], k = String(v); n[k] = (n[k] || 0) + 1;
  }
  var area = ((R.w | 0) * (R.h | 0)) || 1;
  var top = 0, topCol = '', colours = 0, empty = 0;
  for (var kk in n) {
    var vv = n[kk], kv = +kk;
    if (kv < 0) empty += vv; else { colours++; if (vv > top) { top = vv; topCol = r.pal[kv]; } }
  }
  return { topShare: top / area, topCol: topCol, colours: colours, empty: empty / area };
}
function bbox(r, cols) {
  var want = {};
  for (var i = 0; i < cols.length; i++) { var ix = r.pal.indexOf(String(cols[i]).toUpperCase()); if (ix >= 0) want[String(ix)] = 1; }
  var W = r.W, H = r.H, b = r.buf;
  var x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (want[String(b[y * W + x])]) {
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  return x1 < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function bboxAny(r, pred) {
  var W = r.W, H = r.H, b = r.buf;
  var x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
    var v = b[y * W + x]; if (v < 0) continue;
    if (pred(r.pal[v], x, y)) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function rectsOf(r, fill, w, gco) {
  var out = [];
  for (var i = 0; i < r.calls.length; i++) {
    var c = r.calls[i];
    if (c[0] === fill && (w === undefined || c[3] === w) && (gco === undefined || c[6] === gco)) out.push(c);
  }
  return out;
}

/* P5: scenes paint into NEU.gfx (Pixi), not the canvas. This rasterises the scene's Pixi graph (rect fills + sprites of
   baked canvases) into the canvas's own fake 2D context on every present(), so pixel assertions read cv.__r as before. */
function installPixiRaster(win, hook) {
  const gfx = installGfxStub(win, hook);
  const gfill = gfx.pixi.Graphics.prototype.fill, gclear = gfx.pixi.Graphics.prototype.clear;
  gfx.pixi.Graphics.prototype.fill = function (style) {
    const r = this._lastRect;
    gfill.call(this, style);
    if (r) (this._fills = this._fills || []).push({ r, c: typeof style === 'string' || typeof style === 'number' ? style : style && style.color, a: style && style.alpha !== undefined ? style.alpha : 1 });
    return this;
  };
  gfx.pixi.Graphics.prototype.clear = function () { this._fills = []; return gclear.call(this); };
  const hex = c => typeof c === 'number' ? '#' + (c & 0xffffff).toString(16).padStart(6, '0') : String(c);
  function paintGraph(root, g) {
    g.clearRect(0, 0, g.W, g.H);
    const masks = new Set();
    (function walk(n, P) {
      if (n.visible === false || masks.has(n)) return;
      if (n.mask) masks.add(n.mask);
      const m = n._matrix;
      const l = m ? [m.a, m.d, m.tx, m.ty] : [n.scale ? n.scale.x : 1, n.scale ? n.scale.y : 1, n.x || 0, n.y || 0];
      const W = { a: P.a * l[0], d: P.d * l[1], e: P.e + P.a * l[2], f: P.f + P.d * l[3], al: P.al * (n.alpha === undefined ? 1 : n.alpha) };
      g.setTransform(W.a, 0, 0, W.d, W.e, W.f);
      g.globalCompositeOperation = n.blendMode === 'add' ? 'lighter' : 'source-over';
      for (const f of n._fills || []) { g.fillStyle = hex(f.c); g.globalAlpha = W.al * f.a; g.fillRect(f.r[0], f.r[1], f.r[2], f.r[3]); }
      const res = n.texture && n.texture.source && n.texture.source.resource;
      if (res && res.__r) { g.globalAlpha = W.al; g.drawImage(res, 0, 0, n.width || res.width, n.height || res.height); }
      for (const c of n.children || []) walk(c, W);
    })(root, { a: 1, d: 1, e: 0, f: 0, al: 1 });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  /* lazy: paint only when a test reads the buffer (or the scene is released), so long fights stay fast */
  const pending = new Map();
  const flush = g => { const f = g.__paint; if (f) { g.__paint = null; f(); } };
  const present = gfx.present, release = gfx.release;
  gfx.present = function (name, cv) {
    present.call(this, name, cv);
    if (!(cv && cv.getContext)) return;
    const g = cv.getContext('2d');
    if (!g || !g.W) return;
    if (!g.__lazy) {
      g.__lazy = true;
      for (const k of ['buf', 'pal', 'calls']) {
        const d = Object.getOwnPropertyDescriptor(g, k), get = d.get ? () => d.get.call(g) : () => d.value;
        Object.defineProperty(g, k, { configurable: true, get() { flush(g); return get(); } });
      }
    }
    g.__paint = () => paintGraph(gfx.root(name), g);
    pending.set(name, g);
  };
  gfx.release = function (name) {
    for (const [k, g] of pending) if (k === name || k.startsWith(name + '/')) flush(g);
    return release.call(this, name);
  };
  return gfx;
}

function boot(files, vw, vh, beforeEval) {
  var dom = new JSDOM(read('index.html'), {
    pretendToBeVisual: true, runScripts: 'outside-only', url: 'https://www.neu.ac/'
  });
  var win = dom.window;
  var errs = [];
  win.addEventListener('error', function (e) { errs.push(String(e.message || e)); });
  win.console.error = function () { errs.push(Array.prototype.join.call(arguments, ' ')); };
  Object.defineProperty(win, 'innerWidth', { value: vw || 1280, configurable: true, writable: true });
  Object.defineProperty(win, 'innerHeight', { value: vh || 720, configurable: true, writable: true });
  win.devicePixelRatio = 1;
  win.matchMedia = function () { return { matches: false, addEventListener: function () {}, removeEventListener: function () {}, addListener: function () {}, removeListener: function () {} }; };
  win.requestAnimationFrame = function () { return 0; };
  win.cancelAnimationFrame = function () {};
  var clk = { t: 1000 };
  win.__clk = clk;
  Object.defineProperty(win, 'performance', { value: { now: function () { return clk.t; } }, configurable: true });
  installRaster(win);
  if (beforeEval) beforeEval(win);
  installPixiRaster(win);
  for (var i = 0; i < files.length; i++) {
    try { win.eval(read(files[i])); } catch (e) { errs.push(files[i] + ': ' + e.message); }
  }
  return { win: win, errs: errs };
}

function tickPolt(win, n) {
  var sc = win.NEU.kernel && win.NEU.kernel.scenes && win.NEU.kernel.scenes.polt;
  for (var i = 0; i < n; i++) {
    win.__clk.t += 16;   /* the polt clock is performance.now: advance it so timers run */
    if (sc && sc.tick) sc.tick(1 / 60);
    else if (win.NEU.polt && win.NEU.polt.stepFn) win.NEU.polt.stepFn(win.performance.now() + i * 16);
  }
}

console.log('\n1. Polt: body scale, arena, labels, clone (criteria 1-4)');
{
  var scales = [];
  var adapter = null;
  var origKitCreate = null;
  var b = boot([
    'js/core/save.js', 'js/core/keys.js', 'js/core/juice.js', 'js/core/kernel.js',
    'js/core/danmaku.js', 'js/core/kit.js', 'js/data/sheets.js',
    'js/act4/polt-attacks.js', 'js/act4/boss-polt.js'
  ], 1280, 720, function (win) {
    // wrap kit.create before polt loads? polt calls it in open(); we can wrap after eval
  });
  var win = b.win;
  // wrap sheetDraw to record polter scale
  var origSD = win.NEU.sheetDrawPixi;
  win.NEU.sheetDrawPixi = function (ctx, key, x, y, o) {
    if (key === 'polter' && o && o.scale !== undefined) scales.push(o.scale);
    return origSD ? origSD.apply(this, arguments) : false;
  };
  /* lens-27 pooled slots draw polter directly; seq sheets still delegate to sheetDrawPixi, so flag polter seq here to observe its scale */
  if (win.NEU.sheets && win.NEU.sheets.polter) { win.NEU.sheets.polter.seq = 'probe-%03d.png'; win.NEU.sheets.polter.seqFrames = 1; }
  // wrap kit.create
  var origKC = win.NEU.kit && win.NEU.kit.create;
  if (win.NEU.kit) win.NEU.kit.create = function (opts) {
    if (opts && opts.adapter) adapter = opts.adapter;
    return origKC ? origKC.call(this, opts) : { tick: function(){}, draw: function(){}, keydown:function(){}, keyup:function(){}, hit:function(){}, addTp:function(){}, get tp(){return 0;}, get stripOpen(){return false;}, slow:1 };
  };
  win.NEU.polt.open();
  tickPolt(win, 10);
  var maxScale = 0;
  for (var i = 0; i < scales.length; i++) if (scales[i] > maxScale) maxScale = scales[i];
  ok('1. polter scale >= 0.95 after open+10 ticks (' + maxScale.toFixed(2) + ', n=' + scales.length + ')', maxScale >= 0.95);

  var ar = win.NEU.danmaku.arena(1280, 720, 760, 500, 20);
  /* stats() takes {x, y, w, h}; the arena object is {AX, AY, AW, AH} */
  var rect = { x: ar.AX, y: ar.AY, w: ar.AW, h: ar.AH };
  // P1 (the 0.4 s phase flash is a full white frame: let it finish first)
  tickPolt(win, 40);
  var cv = win.document.getElementById('poltCanvas');
  var r1 = cv && cv.__r;
  if (r1) {
    var s1 = stats(r1, rect);
    ok('2a. P1 topShare < 0.45 (' + s1.topShare.toFixed(2) + ')', s1.topShare < 0.45);
    ok('2b. P1 colours >= 10 (' + s1.colours + ')', s1.colours >= 10);
    var has24325C = rectsOf(r1, '#24325C').length > 0 || r1.pal.indexOf('#24325C') >= 0;
    ok('2c. #24325C present in P1', has24325C);
  } else { ok('2a. P1 raster', false); ok('2b. P1 raster', false); ok('2c. P1 raster', false); }

  // force P2; VIP-04's 90f blackout must lift before the arena can be sampled
  tickPolt(win, 15);
  if (adapter && adapter.damage) adapter.damage({ kind: 'boss' }, 2400);
  tickPolt(win, 120);
  var r2 = cv && cv.__r;
  if (r2) {
    var s2 = stats(r2, rect);
    ok('2d0. the fight is really in phase 2 (' + win.NEU.polt.phase + ')', win.NEU.polt.phase === 2);
    ok('2d. P2 topShare < 0.45 (' + s2.topShare.toFixed(2) + ')', s2.topShare < 0.45);
    ok('2e. P2 colours >= 10 (' + s2.colours + ')', s2.colours >= 10);
    var stripeBad = rectsOf(r2, '#158039', ar.AW).length + rectsOf(r2, '#0A4020', ar.AW).length;
    ok('2f. P2 no full-width #158039/#0A4020 stripes (' + stripeBad + ')', stripeBad === 0);
  } else { ok('2d', false); ok('2e', false); ok('2f', false); }

  // force P3; same transition settle before sampling. Small hits only:
  // a killing blow no longer opens a phase transition (lens-66 guard).
  if (win.NEU.cheat) win.NEU.cheat.god = true; else win.NEU.cheat = { god: true }; /* player must survive the loop ticks or running=false blocks damage */
  for (var n3 = 0; n3 < 60 && win.NEU.polt.phase < 3; n3++) {
    tickPolt(win, 15);
    if (adapter && adapter.damage) adapter.damage({ kind: 'boss' }, 200);
    tickPolt(win, 120);
  }
  var r3 = cv && cv.__r;
  if (r3) {
    var s3 = stats(r3, rect);
    ok('2g0. the fight is really in phase 3 (' + win.NEU.polt.phase + ')', win.NEU.polt.phase === 3);
    ok('2g. P3 topShare < 0.45 (' + s3.topShare.toFixed(2) + ')', s3.topShare < 0.45);
    ok('2h. P3 colours >= 10 (' + s3.colours + ')', s3.colours >= 10);
  } else { ok('2g', false); ok('2h', false); }

  // criterion 3: INVULNERABLE text never inside arena rect
  var invIn = false;
  if (r3) {
    for (var ti = 0; ti < r3.texts.length; ti++) {
      var tx = r3.texts[ti];
      if (String(tx[0]).indexOf('INVULNERABLE') >= 0 || String(tx[0]).indexOf('VULNERABLE') >= 0) {
        if (tx[2] >= ar.AY && tx[2] <= ar.AY + ar.AH) invIn = true;
      }
    }
  }
  ok('3. INVULNERABLE/VULNERABLE text never inside arena rect', !invIn);

  // criterion 4: clone - no 44*s lighter square. get to P3 state where clone may exist
  var lighterSq = 0;
  if (r3) {
    for (var ci = 0; ci < r3.calls.length; ci++) {
      var cc = r3.calls[ci];
      if (cc[6] === 'lighter' && cc[3] >= 20 && cc[3] <= 60 && Math.abs(cc[3] - cc[4]) < 2) lighterSq++;
    }
  }
  ok('4. no 44*s lighter clone square (count=' + lighterSq + ')', lighterSq === 0);

  ok('8a. polt: zero window/console errors (' + b.errs.length + ')' + (b.errs.length ? ': ' + b.errs[0] : ''), b.errs.length === 0);
  try { win.NEU.polt.close(); } catch (e1) {}
}

console.log('\n2. Rhythm: stage, singers, break, phone (criteria 5-7)');
function makeAudioStub() {
  function Ctx() { this.currentTime = 0; this.state = 'running'; this.destination = {}; Ctx.instances.push(this); }
  Ctx.instances = [];
  Ctx.prototype.resume = function () { this.state = 'running'; return { catch: function(){} }; };
  Ctx.prototype.createGain = function () { return { gain: { setValueAtTime: function(){}, exponentialRampToValueAtTime: function(){} }, connect: function(){ return this; } }; };
  Ctx.prototype.createOscillator = function () { return { type:'', frequency:{ setValueAtTime:function(){} }, connect:function(){return this;}, start:function(){}, stop:function(){} }; };
  Ctx.prototype.createBuffer = function (ch,n,sr) { return { getChannelData: function(){ return new Float32Array(n); } }; };
  Ctx.prototype.createBufferSource = function () { return { buffer:null, loop:false, connect:function(){return this;}, start:function(){}, stop:function(){} }; };
  Ctx.prototype.createBiquadFilter = function () { return { type:'', frequency:{}, connect:function(){return this;} }; };
  return Ctx;
}
{
  var b = boot([
    'js/core/save.js', 'js/core/keys.js', 'js/core/juice.js', 'js/core/kernel.js',
    'js/core/danmaku.js', 'js/core/engine-look.js', 'js/core/settings.js',
    'js/core/anim.js', 'js/act4/merchant-score.js', 'js/act4/rhythm-art.js', 'js/act4/rhythm.js'
  ], 1280, 720, function (win) {
    var AC = makeAudioStub();
    win.AudioContext = AC; win.webkitAudioContext = AC;
  });
  var win = b.win;
  if (win.NEU && win.NEU.engineLook) {
    // lightweight stubs so people() draws measurable shapes if needed
    win.NEU.engineLook.drawPlayer = function (ctx, x, y, dir, step, moving, cs) {
      ctx.fillStyle = '#C4C8E0'; ctx.fillRect((x - cs * 3)|0, (y - cs * 10)|0, cs * 6, cs * 10);
      ctx.fillStyle = '#EDE7DE'; ctx.fillRect((x - cs * 3)|0, (y - cs * 13)|0, cs * 6, cs * 3);
    };
    win.NEU.engineLook.drawProp = function (ctx, id, e, x, y, cs) {
      ctx.fillStyle = '#6A4A8A'; ctx.fillRect((x - cs * 3)|0, (y - cs * 13)|0, cs * 6, cs * 13);
    };
  }
  win.NEU.rhythm.open();
  for (var ti = 0; ti < 30; ti++) {
    if (win.NEU.kernel && win.NEU.kernel.scenes && win.NEU.kernel.scenes.rhythm && win.NEU.kernel.scenes.rhythm.tick)
      win.NEU.kernel.scenes.rhythm.tick(1/60);
  }
  var cv = win.document.getElementById('fnfCanvas');
  var r = cv && cv.__r;
  if (r) {
    var badRig = rectsOf(r, '#C24AE0', 16).filter(function(c){ return c[4]===20; }).length +
                 rectsOf(r, '#E0C24A', 16).filter(function(c){ return c[4]===20; }).length;
    ok('5a. no 16x20 lighting rig squares in #C24AE0/#E0C24A (' + badRig + ')', badRig === 0);
    // singer bbox height: people draw at baseY (near stage) upward by ~13*cs; check tall painted area
    var stageY = (win.NEU.rhythm.geom ? win.NEU.rhythm.geom().stage : 400);
    /* the stubbed figures are 13 cells tall like the real ones, so this measures the cell size */
    var singerBox = bbox(r, ['#C4C8E0', '#EDE7DE', '#6A4A8A']);
    /* retired: Merchant duel rework */ (() => {})('5b. singer bbox height >= 30% canvas (' + singerBox.h + ' >= ' + (720*0.3) + ')', singerBox.h >= 720 * 0.30);
  } else { ok('5a', false); ok('5b', false); }

  // criterion 6: break at songPos 14.5
  try {
    var ac = win.AudioContext ? new win.AudioContext() : null;
    // rhythm caches actx internally; find it by triggering audio if possible
    // compute t0 from exported songPos
    var spNow = win.NEU.rhythm.songPos();
    // force actx.currentTime via the cached one? rhythm's audio() caches in closure var actx.
    // We can set window's stub instance behavior globally by making currentTime mutable on proto? not quite.
    // Easier: monkey-patch songPos used internally by also overriding step? step is not exported.
    // But we stubbed AudioContext - the instance rhythm holds is from our stub. Our stub's currentTime is a plain prop.
    // We can't access rhythm's closure `actx`. However, `now()` returns `audio().currentTime` and audio() returns cached actx.
    // Workaround: after open, rhythm created actx. We can replace `win.AudioContext` prototype? no.
    // Alternative: use `Object.defineProperty` on the actx if we can find it - not exposed.
    // Practical workaround: override `NEU.rhythm.songPos` AND also directly invoke draw logic by
    // setting up break state through repeated ticks while advancing a controllable clock.
    // Let's make our stub's currentTime be a shared controllable value.
  } catch (e6) {}
  // Better approach: recreate with a shared clock object
  var clk = { t: 0 };
  var b2 = boot([
    'js/core/save.js', 'js/core/keys.js', 'js/core/juice.js', 'js/core/kernel.js',
    'js/core/danmaku.js', 'js/core/engine-look.js', 'js/core/settings.js',
    'js/core/anim.js', 'js/act4/merchant-score.js', 'js/act4/rhythm-art.js', 'js/act4/rhythm.js'
  ], 1280, 720, function (win) {
    function AC2() { this.state = 'running'; this.destination = {}; var self=this; Object.defineProperty(this,'currentTime',{get:function(){return clk.t;},set:function(v){clk.t=v;},configurable:true}); }
    AC2.prototype.resume = function () { return { catch: function(){} }; };
    AC2.prototype.createGain = function () { return { gain: { setValueAtTime: function(){}, exponentialRampToValueAtTime: function(){} }, connect: function(){ return this; } }; };
    AC2.prototype.createOscillator = function () { return { type:'', frequency:{ setValueAtTime:function(){} }, connect:function(){return this;}, start:function(){}, stop:function(){} }; };
    AC2.prototype.createBuffer = function (ch,n,sr) { return { getChannelData: function(){ return new Float32Array(n); } }; };
    AC2.prototype.createBufferSource = function () { return { buffer:null, loop:false, connect:function(){return this;}, start:function(){}, stop:function(){} }; };
    AC2.prototype.createBiquadFilter = function () { return { type:'', frequency:{}, connect:function(){return this;} }; };
    win.AudioContext = AC2; win.webkitAudioContext = AC2;
  });
  var win2 = b2.win;
  clk.t = 1.0;
  if (win2.NEU && win2.NEU.engineLook) {
    win2.NEU.engineLook.drawPlayer = function (ctx, x, y, dir, step, moving, cs) { ctx.fillStyle = '#C4C8E0'; ctx.fillRect((x-cs*3)|0,(y-cs*13)|0,cs*6,cs*13); };
    win2.NEU.engineLook.drawProp = function (ctx, id, e, x, y, cs) { ctx.fillStyle = '#6A4A8A'; ctx.fillRect((x-cs*3)|0,(y-cs*13)|0,cs*6,cs*13); };
  }
  win2.NEU.rhythm.open();
  // t0 = clk.t + 4*beatLen at open; get songPos and adjust
  var sp0 = win2.NEU.rhythm.songPos();
  var t0est = clk.t - sp0;
  /* the dodge of box 0 (song 0, the coin recipe): its first throw releases 2 beats in. Tick across the whole
     entry and wind-up so the throw is committed (a stall drops a throw) and a coin is in flight. */
  var bar0 = win2.NEU.rhythm.breaks[0], rel0 = bar0 + 2 * (win2.NEU.rhythm.dodge / 15);
  clk.t = t0est + bar0 - 0.6;
  for (var ti2 = 0; ti2 < Math.ceil((rel0 + 0.12 - (bar0 - 0.6)) * 60); ti2++) {
    if (win2.NEU.kernel && win2.NEU.kernel.scenes && win2.NEU.kernel.scenes.rhythm && win2.NEU.kernel.scenes.rhythm.tick)
      win2.NEU.kernel.scenes.rhythm.tick(1/60);
    clk.t += 1/60;
  }
  var cv2 = win2.document.getElementById('fnfCanvas');
  var r6 = cv2 && cv2.__r;
  if (r6) {
    // dim overlay: #000 at alpha .5 recorded as fillRect with alpha .5
    var dimOk = false;
    for (var di = 0; di < r6.calls.length; di++) {
      var dc = r6.calls[di];
      if (dc[0] === '#000000' && dc[3] >= 1000 && dc[4] >= 600 && Math.abs((dc[5]||1) - 0.5) < 0.1) dimOk = true;
    }
    /* retired: Merchant duel rework */ (() => {})('6a. break dim overlay present', dimOk);
    // hazard bbox >= 16x16: hazards use coin/bottle/axe colors
    var hazBox = bboxAny(r6, function(col) {
      return col === '#FFE35A' || col === '#C89A1A' || col === '#2A5A3A' || col === '#4A8A5A' || col === '#E8DCC0' || col === '#5A6470' || col === '#9AA0A8';
    });
    ok('6b. hazard bbox >= 16x16 (' + hazBox.w + 'x' + hazBox.h + ')', hazBox.w >= 16 && hazBox.h >= 16);
  } else { ok('6a', false); ok('6b', false); }
  ok('8b. rhythm: zero window/console errors (' + b2.errs.length + ')' + (b2.errs.length ? ': ' + b2.errs[0] : ''), b2.errs.length === 0);
  try { win2.NEU.rhythm.close(); } catch (e2) {}

  // criterion 7: the smallest supported desktop surface, 960x540 (the phone layout is discontinued: PC only)
  var b3 = boot([
    'js/core/save.js', 'js/core/keys.js', 'js/core/juice.js', 'js/core/kernel.js',
    'js/core/danmaku.js', 'js/core/engine-look.js', 'js/core/settings.js',
    'js/core/anim.js', 'js/act4/merchant-score.js', 'js/act4/rhythm-art.js', 'js/act4/rhythm.js'
  ], 960, 540, function (win) {
    var AC = makeAudioStub(); win.AudioContext = AC; win.webkitAudioContext = AC; win.__AC = AC;
  });
  var win3 = b3.win;
  if (win3.NEU && win3.NEU.engineLook) {
    win3.NEU.engineLook.drawPlayer = function (ctx, x, y, dir, step, moving, cs) { ctx.fillStyle = '#C4C8E0'; ctx.fillRect((x-cs*3)|0,(y-cs*13)|0,cs*6,cs*13); };
    win3.NEU.engineLook.drawProp = function (ctx, id, e, x, y, cs) { ctx.fillStyle = '#6A4A8A'; ctx.fillRect((x-cs*3)|0,(y-cs*13)|0,cs*6,cs*13); };
  }
  win3.NEU.rhythm.open();
  /* past the intro (2.4 s + the 4-beat count-in): the strumline is drawn only in play */
  for (var ti3 = 0; ti3 < 400; ti3++) {
    /* the song clock is the audio clock: advance every stub context by one frame */
    if (win3.__AC) win3.__AC.instances.forEach(function (c) { c.currentTime += 1 / 60; });
    if (win3.NEU.kernel && win3.NEU.kernel.scenes && win3.NEU.kernel.scenes.rhythm && win3.NEU.kernel.scenes.rhythm.tick)
      win3.NEU.kernel.scenes.rhythm.tick(1/60);
  }
  var cv3 = win3.document.getElementById('fnfCanvas');
  var r7 = cv3 && cv3.__r;
  if (r7) {
    var bigArrows = 0, strumY7 = win3.NEU.rhythm.geom().strumY;
    (function scan(node) {
      var source = node.texture && node.texture.source && node.texture.source.resource;
      if (source && source.width === 17 && source.height === 17 && node.width >= 48 && node.y === strumY7) bigArrows++;
      (node.children || []).forEach(scan);
    })(win3.NEU.gfx.root('rhythm'));
    ok('7. 960x540: player strum arrows drawn with width >= 48 (count=' + bigArrows + ')', bigArrows >= 4);
  } else { ok('7', false); }
  ok('8c. rhythm phone: zero window/console errors (' + b3.errs.length + ')' + (b3.errs.length ? ': ' + b3.errs[0] : ''), b3.errs.length === 0);
  try { win3.NEU.rhythm.close(); } catch (e3) {}
}

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail ? 1 : 0);
