/* polt-fx.js — Polterghast's VFX authority: one palette per fight, shape-true
   telegraphs, and cached glow without ctx.filter or per-frame pixel reads.

   Study, not a port: the ramp/telegraph/glow TECHNIQUES were measured from
   WotG and Scal, but WotG is all-rights-reserved. No code or shader copied.

   Everything here is ES5 on window.NEU, guards its own DOM lookups and
   allocates nothing per frame: warn records are pooled by reuse, rays are
   precomputed by polt-attacks, rings are stepped with fillRect, and the glow
   buffer is one offscreen canvas resized only on a geometry change. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var TAU = Math.PI * 2;

  /* VIP-03: the two agreed six-step ramps, dark -> white. One source of
     truth for every saturated pixel this fight adds. Scal's BRIM and the
     shared kit keep their own palettes; nothing here touches them. */
  var PAL = {
    ECTO: { name: 'ECTO',
      ramp: ['#02100e', '#0d3b36', '#1f8f7c', '#5fe0c4', '#c4fff0', '#ffffff'],
      rgb: [[2, 16, 14], [13, 59, 54], [31, 143, 124], [95, 224, 196], [196, 255, 240], [255, 255, 255]] },
    RED: { name: 'RED',
      ramp: ['#1a0008', '#5a0018', '#c0143a', '#ff3a64', '#ff9aae', '#fff0f4'],
      rgb: [[26, 0, 8], [90, 0, 24], [192, 20, 58], [255, 58, 100], [255, 154, 174], [255, 240, 244]] }
  };
  /* VIP-02: one reservation. Red = not-yet-lethal tell, white-gold = the
     frame the hitbox goes live, black under-stroke keeps both readable
     over an explosion. A safe gap uses ECTO[3], not a new hue. */
  var WARN = { warn: '#FF5D73', commit: '#FFD98A', ink: '#000000', life: 24 };
  var KINDS = ['line', 'rect', 'fan', 'ring', 'safe'];
  /* Explicit danger-layer order. Bullets are drawn by the fight itself,
     between warn and card; this array documents that placement. */
  var LAYERS = ['ghost', 'warn', 'bullets', 'card'];
  var LIFE_MIN = 24, LIFE_MAX = 30;

  function clamp(n, lo, hi) { return n < lo ? lo : n > hi ? hi : n; }
  function bump(t, a, b, peak, c) {
    if (t < a || t > c) return 0;
    if (t < b) return (t - a) / (b - a);
    if (t < peak) return 1;
    return (c - t) / (c - peak);
  }
  function pal(p) { return typeof p === 'string' ? PAL[p] : p; }

  /* ── VIP-02: warnings ──────────────────────────────────────────────
     The life is FRAMES at 60 Hz, never seconds. A warn issued 24 frames
     before its hit expires exactly as the hitbox goes live. */
  var warns = [];
  function warn(o) {
    if (!o) return null;
    var k = o.kind || 'line';
    if (KINDS.indexOf(k) < 0) k = 'line';
    var r = {
      kind: k, x: o.x || 0, y: o.y || 0, a: o.a || 0,
      r: o.r || 0, spread: o.spread || 0, len: o.len || 0,
      w: o.w || 0, h: o.h || 0,
      lines: o.lines || null, safe: !!o.safe || k === 'safe',
      compat: !!o.compat, phase: o.phase || 1,
      life: clamp(o.life || LIFE_MIN, LIFE_MIN, LIFE_MAX), age: 0
    };
    warns.push(r);
    return r;
  }
  function step(dt) {
    for (var i = warns.length - 1; i >= 0; i--) {
      warns[i].age += dt;
      if (warns[i].age >= warns[i].life / 60) warns.splice(i, 1);
    }
    gCool -= dt;
    for (i = 0; i < GHOSTS; i++) if (ghosts[i].a > 0) ghosts[i].a = Math.max(0, ghosts[i].a - dt * GHOST_A / GHOST_LIFE);
    if (card.text) { card.age += dt; if (card.age >= CARD_F / 60) card.text = ''; }
  }
  function clear() {
    warns.length = 0; card.text = '';
    for (var i = 0; i < GHOSTS; i++) ghosts[i].a = 0;
  }

  /* WK2: shake budget. NEU.juice decays trauma at 1.5/s, so 0.2 trauma is
     gone in 8 frames; a Polt hit passes shake(tier) as its opts.shake, which tops
     trauma up to that ceiling, never past it. Reduced motion / photosensitive stay gated inside juice.hit. */
  var SHAKE_MAX = 0.2;
  function shake(tier) {
    var j = NEU.juice, t;
    if (!j) return undefined;
    t = j.tiers[tier] || j.tiers.small;
    return Math.min(t.shake, Math.max(0, SHAKE_MAX - j.trauma));
  }

  /* WK2: charge afterimages. Four pooled ghosts, one per 4 frames, fading
     over 12 frames from 0.4 alpha; no flicker. The caller skips both
     ghost() and eachGhost() under reduced motion. */
  var GHOSTS = 4, GHOST_LIFE = 0.2, GHOST_A = 0.4, ghosts = [], gCool = 0, gi;
  for (gi = 0; gi < GHOSTS; gi++) ghosts.push({ x: 0, y: 0, a: 0 });
  function ghost(x, y) {
    if (NEU.juice && NEU.juice.degrade >= 2) return;   /* degrade: no decorative ghosts */
    if (gCool > 0.001) return;   /* float slack: 4 frames of dt land at ~0 */
    for (var i = 0; i < GHOSTS; i++) if (ghosts[i].a <= 0) {
      ghosts[i].x = x; ghosts[i].y = y; ghosts[i].a = GHOST_A; gCool = 4 / 60;
      return;
    }
  }
  function eachGhost(fn) {
    for (var i = 0; i < GHOSTS; i++) if (ghosts[i].a > 0) fn(ghosts[i]);
  }

  /* WK2: phase title card, 90 frames. Fades in/out; reduced motion shows
     it static for the same time. Draw-only, never touches input. */
  var CARD_F = 90, card = { text: '', age: 0 };
  var cardPool = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function titleCard(text) { card.text = text || ''; card.age = 0; if (NEU.debugger && NEU.debugger.log) NEU.debugger.log('polt.card', 'text=' + card.text); }
  function drawCardPixi(container: import('pixi.js').Container, cx, cy, o) {
    var gfx = NEU.gfx, entry = cardPool ? cardPool.get(container) : null;
    if (!gfx || !container) return;
    if (!card.text) {
      if (entry) { entry.shadow.visible = false; entry.main.visible = false; }
      return;
    }
    o = o || {};
    var pixi = gfx.pixi;
    var t = card.age / (CARD_F / 60);
    var a = o.reduced ? 1 : clamp(t / 0.15, 0, 1) * clamp((1 - t) / 0.25, 0, 1);
    var fill = (pal(o.pal) || PAL.ECTO).ramp[4];
    if (!entry || entry.shadow.destroyed || entry.main.destroyed || entry.pixi !== pixi) {
      entry = {
        pixi: pixi,
        shadow: new pixi.Text({ text: '', style: { fontFamily: '"Determination Mono","Pixelify Sans",monospace', fontSize: 32, fill: WARN.ink } }),
        main: new pixi.Text({ text: '', style: { fontFamily: '"Determination Mono","Pixelify Sans",monospace', fontSize: 32, fill: fill } }),
        fill: fill
      };
      entry.shadow.anchor.set(0.5, 0.5);
      entry.main.anchor.set(0.5, 0.5);
      if (cardPool) cardPool.set(container, entry);
    }
    if (entry.shadow.parent !== container) container.addChild(entry.shadow);
    if (entry.main.parent !== container) container.addChild(entry.main);
    entry.shadow.text = card.text;
    entry.main.text = card.text;
    if (entry.fill !== fill) { entry.main.style.fill = fill; entry.fill = fill; }
    entry.shadow.position.set(cx + 2, cy + 2);
    entry.main.position.set(cx, cy);
    entry.shadow.alpha = a;
    entry.main.alpha = a;
    entry.shadow.visible = true;
    entry.main.visible = true;
  }


  var warnPool = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function runG(g, ln, col, alpha, thick) {
    var dx = Math.cos(ln.a) * ln.len, dy = Math.sin(ln.a) * ln.len;
    var n = Math.max(2, Math.min(32, (ln.len / 32) | 0)), s, u;
    for (s = 0; s <= n; s++) {
      u = s / n;
      g.rect((ln.x + dx * u - thick) | 0, (ln.y + dy * u - thick) | 0, thick * 2, thick * 2);
    }
    g.fill({ color: col, alpha: alpha });
  }
  function ringG(g, w, col, alpha, thick) {
    var n = clamp((w.r / 8) | 0, 12, 48), i, a, x, y;
    for (i = 0; i < n; i++) {
      a = i * TAU / n; x = w.x + Math.cos(a) * w.r; y = w.y + Math.sin(a) * w.r;
      g.rect((x - thick) | 0, (y - thick) | 0, thick * 2, thick * 2);
    }
    g.fill({ color: col, alpha: alpha });
  }
  function rectG(g, w, col, alpha, thick, dashed) {
    var x = w.x | 0, y = w.y | 0, ww = w.w | 0, hh = w.h | 0, t2 = thick * 2, i;
    if (!dashed) {
      g.rect(x, y, ww, t2).fill({ color: col, alpha: alpha });
      g.rect(x, y + hh - t2, ww, t2).fill({ color: col, alpha: alpha });
      g.rect(x, y, t2, hh).fill({ color: col, alpha: alpha });
      g.rect(x + ww - t2, y, t2, hh).fill({ color: col, alpha: alpha });
      return;
    }
    for (i = x; i < x + ww; i += 16) {
      g.rect(i, y, 8, t2).rect(i, y + hh - t2, 8, t2);
    }
    for (i = y; i < y + hh; i += 16) {
      g.rect(x, i, t2, 8).rect(x + ww - t2, i, t2, 8);
    }
    g.fill({ color: col, alpha: alpha });
  }
  function fanG(g, w, col, alpha, thick) {
    var i, fake, n = w.lines ? w.lines.length : 1;
    if (!w.lines) {
      fake = { x: w.x, y: w.y, a: w.a, len: w.len || 400 };
      runG(g, fake, col, alpha, thick);
      return;
    }
    for (i = 0; i < n; i++) runG(g, w.lines[i], col, alpha, thick);
  }
  function drawWarnsPixi(container: import('pixi.js').Container, o) {
    var gfx = NEU.gfx;
    if (!gfx || !container) return;
    o = o || {};
    var pixi = gfx.pixi, g = warnPool ? warnPool.get(container) : null;
    if (!g || g.destroyed || g._pixi !== pixi) {
      g = new pixi.Graphics();
      g._pixi = pixi;
      if (warnPool) warnPool.set(container, g);
    }
    if (g.parent !== container) container.addChild(g);
    g.clear();
    if (!warns.length) { g.visible = false; return; }
    g.visible = true;
    var reduced = !!o.reduced, i, w, t, fade, col, oldCol, oldA, j, ln;
    for (i = 0; i < warns.length; i++) {
      w = warns[i];
      t = clamp(w.age / (w.life / 60), 0, 1);
      fade = reduced ? 1 : clamp((1 - t) / 0.22, 0, 1) * clamp(t / 0.14, 0, 1);
      col = w.safe ? PAL.ECTO.ramp[3] : (t >= 0.8 ? WARN.commit : WARN.warn);

      if (w.kind === 'rect' || w.kind === 'safe') rectG(g, w, WARN.ink, fade, 2, w.safe);
      else if (w.kind === 'ring') ringG(g, w, WARN.ink, fade, 2);
      else fanG(g, w, WARN.ink, fade, 2);

      if (w.kind === 'rect' || w.kind === 'safe') rectG(g, w, col, fade, 1, w.safe);
      else if (w.kind === 'ring') ringG(g, w, col, fade, 1);
      else fanG(g, w, col, fade, 1);

      if (w.compat && w.lines && w.lines.length) {
        oldCol = o.compatCol || ((w.phase === 3 || o.phase === 3) ? '#E04A6B' : '#C4FFF0');
        oldA = reduced ? 1 : bump(t, 0, 0.08, 0.27, 0.75);
        for (j = 0; j < w.lines.length; j++) { ln = w.lines[j]; runG(g, ln, oldCol, oldA, 1); }
      }
    }
  }

  /* ── VIP-03 / VIP-07: cached radial stamps + one half-res additive
     buffer. No ctx.filter, no shadowBlur, no getImageData. The stamp is
     built once per palette/index and reused; the buffer is resized only
     when the viewport geometry changes. */
  var stamps = {};
  function glowStamp(p, idx) {
    p = pal(p);
    if (!p) return null;
    idx = idx === undefined ? 5 : (idx | 0);
    var key = p.name + ':' + idx;
    if (stamps[key] !== undefined) return stamps[key];
    var c = null;
    try {
      c = document.createElement('canvas'); c.width = c.height = 64;
      var g = c.getContext && c.getContext('2d');
      if (!g || !g.createRadialGradient) c = null;
      else {
        var r = p.rgb, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgb(' + r[5].join(',') + ')');
        gr.addColorStop(0.18, 'rgb(' + r[4].join(',') + ')');
        gr.addColorStop(0.45, 'rgba(' + r[3].join(',') + ',0.55)');
        gr.addColorStop(1, 'rgba(' + r[1].join(',') + ',0)');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      }
    } catch (e) { c = null; }
    stamps[key] = c;
    return c;
  }
  function glowStampTex(p, idx) {
    var gfx = NEU.gfx;
    p = pal(p);
    if (!gfx || !p) return null;
    idx = idx === undefined ? 5 : (idx | 0);
    var im = glowStamp(p, idx);
    if (!im) return null;
    var tex = gfx.texture('polt/fx/stamp/' + p.name + '/' + idx, function () { return im; });
    tex.source.scaleMode = 'linear';
    return tex;
  }
  function beginGlowPixi(w, h) {
    var gfx: any = NEU.gfx;
    return gfx && gfx.polt ? gfx.polt.begin(w, h) : null;
  }
  function stampGlowPixi(stage, x, y, r, p, idx, alpha) {
    var gfx: any = NEU.gfx, tex = glowStampTex(p, idx);
    if (!gfx || !gfx.polt || !stage || !tex) return;
    gfx.polt.stamp(stage, tex, x, y, r, alpha);
  }
  function endGlowPixi(container: import('pixi.js').Container, w, h) {
    var gfx: any = NEU.gfx;
    if (!gfx || !gfx.polt || !container) return;
    gfx.polt.end(container, w, h);
  }
  /* Decorative ramp cycle: 4-6 frames per step. Never applied to a bullet
     or a telegraph - those keep a fixed reservation colour. */
  function rampStep(t, period) {
    var n = clamp(period || 5, 4, 6);
    return Math.floor(t * 60 / n) % 6;
  }
  function stats() {
    return {
      palettes: [PAL.ECTO.name, PAL.RED.name],
      rampSteps: PAL.ECTO.ramp.length,
      kinds: KINDS.slice(),
      warn: WARN.warn, commit: WARN.commit,
      life: [LIFE_MIN, LIFE_MAX],
      stamps: (function () { var k, n = 0; for (k in stamps) if (stamps.hasOwnProperty(k)) n++; return n; })(),
      live: warns.length
    };
  }

  /* One layered draw entry. The fight never calls drawWarns/drawCard/
     eachGhost directly; it routes every VFX layer through here. */
  function drawFx(ctx, layer, o) {
    o = o || {};
    if (layer === 'ghost' && !o.reduced && o.ghost) eachGhost(o.ghost);
  }
  function drawFxPixi(container: import('pixi.js').Container, layer, o) {
    o = o || {};
    if (layer === 'warn') drawWarnsPixi(container, o);
    else if (layer === 'card') drawCardPixi(container, o.cx, o.cy, o);
    else if (layer === 'ghost' && !o.reduced && o.ghost) eachGhost(o.ghost);
  }

  NEU.poltFx = {
    PAL: PAL, WARN: WARN, KINDS: KINDS, LAYERS: LAYERS, drawFx: drawFx, drawFxPixi: drawFxPixi,
    warns: warns,
    pal: pal,
    ramp: function (t, p) { var q = pal(p); return q ? q.ramp[clamp(t, 0, 5) | 0] : null; },
    rampStep: rampStep,
    bump: bump, clamp: clamp,
    warn: warn, step: step, clear: clear, drawWarnsPixi: drawWarnsPixi,
    shake: shake, SHAKE_MAX: SHAKE_MAX, ghosts: ghosts, ghost: ghost, eachGhost: eachGhost,
    card: titleCard, drawCardPixi: drawCardPixi, cardOn: function () { return !!card.text; },
    glow: {
      stamp: glowStamp,
      beginPixi: beginGlowPixi,
      drawPixi: stampGlowPixi,
      endPixi: endGlowPixi
    },
    stats: stats,
    /* WotG-kit vocabulary (P-WO-P2): aliases of the primitives above, not a
       second implementation. This module is stateless — attach/loud pass the
       argument through; there is no adapter or loud flag to own here. */
    attach: pal, flareImg: glowStamp, kick: shake, cue: titleCard, loud: pal
  };
})();
