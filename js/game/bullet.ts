/* bullet.js — the room behind the door.
   ───────────────────────────────────────────────────────────────────
   A timed encounter, Undertale's box with Calamity's feel: the
   thing at the far end is the clock, and its boss bar is the timer
   draining. Three short phases, each announced in the box
   before it fires:

     1  the voice      rings and aimed shots, red soul
     2  blue           your soul turns BLUE (gravity): bones along the
                       floor to jump, blasters from above to step out
                       of, and the electric one — stay on the ground in
                       its beam and it charges what you carry
     3  the last six   a spiral, walls with one gap, blasters, aimed

   Movement, dash (X), the HUD and the
   screen-reader line all come from danmaku.js, shared with the bosses.
   Bullets spawn OUTSIDE the box and are culled well beyond it, so
   nothing ever pops into existence on top of you. Shift focuses:
   slower, and the true hitbox shows.                                  */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};

  var wrap = document.getElementById('bh');
  var cv: any   = document.getElementById('bhCanvas');
  if (!wrap || !cv) { NEU.bullet = { open: function () {}, close: function () {} }; return; }
  var ctx = cv.getContext ? cv.getContext('2d') : null;
  if (!ctx) { NEU.bullet = { open: function () {}, close: function () {} }; return; }

  var msg  = document.getElementById('bhMsg');
  var duration: any = document.getElementById('bhDuration');

  /* The result popup: a big rainbow card with the seconds survived on a win,
     a plain one with the seconds that were left to win on a death. Built
     here (inside #bh, so no new z-index) and never takes a click or a key. */
  var pop = document.createElement('div');
  pop.id = 'bhPop'; pop.className = 'bh__pop'; pop.hidden = true;
  pop.setAttribute('aria-hidden', 'true');   /* announce() already says it */
  pop.style.pointerEvents = 'none';
  wrap.appendChild(pop);
  function hidePop() { pop.hidden = true; if (msg) msg.classList.remove('is-low'); }
  function showPop(win, secs) {
    pop.className = 'bh__pop ' + (win ? 'bh__pop--win' : 'bh__pop--lose');
    /* centre the card in the arena, not at a viewport percentage where it
       straddles the top frame line; tighten the pixel font's wide cells so
       "29.6 s" no longer reads as "29. 6 s". */
    if (AH > 0) pop.style.top = ((AY + AH / 2) | 0) + 'px';
    pop.innerHTML = '<b class="bh__pop-t">' + (win ? 'you made it' : 'so close') + '</b> ' +
      '<b class="bh__pop-n" style="letter-spacing:-.06em">' + secs.toFixed(1) + ' s</b> ' +
      '<span class="bh__pop-s">' + (win ? 'survived the whole clock' : 'left to win') + '</span>';
    if (NEU.glyph) {
      var title = pop.querySelector('.bh__pop-t');
      NEU.glyph.put(title, win ? 'check' : 'cross', title.textContent);
      pop.querySelector('.bh__pop-s').classList.add('glyph__copy');
    }
    pop.hidden = false;
    if (msg) msg.classList.add('is-low');
  }

  /* dm.hud keeps #bhLive on HP and phase; the death and the end lines
     are written here, after it, so they are the last thing said. */
  var live = document.getElementById('bhLive');
  function announce(s) { if (live) live.textContent = s; }

  var dm = NEU.danmaku;
  var SURVIVE   = 30;          // seconds
  var VLEN      = 20;          // Act III's seeded plan keeps its twenty seconds
  var WALL_TELE = 0.45, WALL_CELLS = 16;
  var LULL = 0.6;
  var PLAYER_R  = dm.soul.R;   // the TRUE hitbox
  var MAX_B     = 700;
  var BL_HALF = 24; // was 17, matches visual beam width at game scale
  /* Charge cell, per stage (0 while charge < 50, 1 after): a hit in the
     core adds gain (+perfect in the centre third), a miss in the beam
     fizzes, and the cell drains every second. Stage 1 is tighter. */
  var CELL = { gain: [0.55, 0.4], core: [13, 8], drain: [0.04, 0.08], perfect: 0.12, fizz: 0.2 };
  var BORDER = 4;              // Undertale's white box edge
  var TELE = 1.0;              // a phase's line shows this long before it fires

  /* PAL is the room's palette, in one place. A visual pass restyles it;
     every draw call below reads from it. Values are the shipped look. */
  var PAL = { bg: 'rgba(8,8,11,0.92)', box: '#FFFFFF', inner: '#000000',
              bone: '#FFFFFF', blaster: '#FFFFFF', elecCore: '#CFF3FF',
              ui: '#EDE7DE', lilac: '#B892FF', blood: '#E24A6A', dim: '#8A8598',
              soul: '#E23B55', void_: '#08080B', elec: '#4FC3F7',
              panel: '#1B1B24', slot: '#22222E', full: '#7BE38A', meter: '#5CF08C' };
  /* Act III's variant: a warm amber console screen, so the room reads as
     a different visit and the strong blue blaster is the one cold thing
     in it. Every bullet colour is >= 4.5:1 on `inner` (fixes68 variant, fixes919 both). */
  var PAL_II = PAL, PAL_III = {
              bg: 'rgba(18,9,4,0.94)', box: '#FFB547', inner: '#0E0805',
              bone: '#FFE2B0', blaster: '#FFE2B0', elecCore: '#D6E8FF',
              ui: '#F6E6C8', lilac: '#FF9F43', blood: '#FF5D73', dim: '#D9A066',
              soul: '#E23B55', void_: '#0E0805', elec: '#2E8BFF',
              panel: '#24170F', slot: '#2E1F14', full: '#7BE38A', meter: '#FFC447' };
  var FONT = '16px "Determination Mono","Pixelify Sans",monospace';

  /* Each phase: where it starts, the soul it wants, its line, and its
     emitters [kind, every]. Emitters drift out of sync on purpose —
     synchronised ones make corridors you can stand in forever. */
  var PHASES = [
    { at: 0,  mode: 'red',  line: '* thirty seconds. that\'s the whole ask.',
      em: [['ring', 1.30], ['aimed', 0.95]] },
    { at: 9,  mode: 'blue', line: '* your SOUL is blue now. stay on the ground.',
      em: [['bone', 0.86], ['blaster', 2.2], ['elec', 2.1]] },
    { at: 19, mode: 'red',  line: '* it is still aiming.',
      em: [['spiral', 0.10], ['wall', 3.2], ['blaster', 3.1], ['aimed', 1.4]] },
    /* the 4th: the 3rd's spiral, a touch faster (third element = spin step) */
    { at: 25, mode: 'red',  line: '* the last few seconds. stay in the open.',
      em: [['spiral', 0.08, 0.374], ['wall', 2.3], ['aimed', 0.9]] }
  ];

  /* Undertale's blaster: 6 frames of 43x57, mouth down. 0 = charging,
     1-3 = opening, 4/5 alternate while it fires. The electric one is a
     blue-tinted copy made once the sheet loads, and keeps the bolt on
     its brow so it reads without colour too. */
  var GB_W = 43, GB_H = 57;
  var gb = null, gbBlue = null, gbTint = '';
  function sheet() {
    if (!gb) { gb = new Image(); gb.src = 'img/act4/undertale/gasterblaster.png'; }
    if (gbTint !== PAL.elec && gb.complete && gb.naturalWidth) {
      gbTint = PAL.elec;
      gbBlue = document.createElement('canvas');
      gbBlue.width = gb.naturalWidth; gbBlue.height = gb.naturalHeight;
      var g = gbBlue.getContext && gbBlue.getContext('2d');
      if (g) {
        g.drawImage(gb, 0, 0);
        g.globalCompositeOperation = 'source-atop';
        g.globalAlpha = 0.6; g.fillStyle = PAL.elec;
        g.fillRect(0, 0, gbBlue.width, gbBlue.height);
      }
    }
  }
  var BOLT = [
    '..##.',
    '.##..',
    '####.',
    '.##..',
    '.#...'
  ];
  var BOLT_PAL = { '#': '#FFF06A' };

  var blasters = [], bones = [], wallTelegraphs = [], grazeSparks = [];
  var BL_CHARGE = 0.85, BL_FIRE = 0.42;
  var AIM_TELE = 0.45, aims = [];
  /* The beam's ghost: the last TELE_LEAD s of the charge show the real
     beam's width as a soft fill, faded in, held, faded out right before
     it fires. Low alpha and one per blaster, so it never reads as a flash. */
  var TELE_LEAD = 0.45, TELE_FADE = 0.1, TELE_PEAK = 0.3;
  function teleAlpha(bt) {
    var u = bt - (BL_CHARGE - TELE_LEAD);
    if (u < 0 || bt >= BL_CHARGE) return 0;
    return TELE_PEAK * Math.min(1, u / TELE_FADE, (BL_CHARGE - bt) / TELE_FADE);
  }

  /* ── the electric blaster ─────────────────────────────────────────
     Its rule is INVERTED and that is the whole point: in the blue
     section it hurts you in the air and charges the console if you are
     on the ground. Charge survives between runs. */
  /* Read back from the save, so a full console is still full after a
     reload. A missing flag is undefined, and `| 0` makes that 0. */
  var charge = (NEU.save && NEU.save.flag('console_charge')) | 0, chargeFx = 0, emptyFx = 0;
  var cell = 0, cellLostAt = 0;
  function stage() { return charge >= 50 ? 1 : 0; }
  /* sans.js owns the console; this room only asks whether it is in
     your hands right now. */
  function carrying() { return !!(NEU.hasConsole && NEU.hasConsole()); }
  /* Only a full charge is written, and only as it arrives. A half charge
     is not kept: the console re-earns its battery on the next visit (the
     rule sans.js describes), and the objective's count is never lost, only
     reaching 100 writes the flag. fixes34 F5 pins this. */
  function keepCharge() {
    if (charge >= 100 && NEU.save) NEU.save.flag('console_charge', 100);
  }
  /* Pure: what one beam hit at `off` from its centre adds to the cell. */
  function coreGain(off, st) {
    var c = CELL.core[st];
    if (off >= c) return -CELL.fizz;
    return CELL.gain[st] + (off < c / 3 ? CELL.perfect : 0);
  }
  /* Pure: x of each interference spark for a lane. Stage 0 flanks the core
     at 22 px, stage 1 adds an outer pair at 29 px. None is inside the core. */
  function sparkCols(lane, st) {
    var c = CELL.core[st], d = st ? [9, 21] : [9], out = [];
    for (var i = 0; i < d.length; i++) out.push(lane - c - d[i], lane + c + d[i]);
    return out;
  }
  NEU.charge = function () { return charge; };
  NEU.devCharge = function (n) {
    charge = Math.max(0, Math.min(100, n | 0));
    keepCharge();
    if (NEU.quest) NEU.quest.bump('charge', charge / 50);
    if (NEU.tvState) NEU.tvState();
    return charge;
  };
  var dying = 0;
  var outroF = 0;                          // frames left in the win's shatter

  var running = false, won = false, chargeWon = false;
  /* Act III variant: a seeded plan of blocks, and the graze meter. */
  var variant = false, plan = null, planRng = null, qi = 0, attempt = 0;
  var meter = 0, lastGz = -9;
  var t = 0, hp = 3, maxHP = 3, inv = 0, last = 0;
  var iScale = 1;   /* tier i-frame scale: the timer runs at 1/iScale, the grant stays the shared IFRAMES */
  var F = dm.fight(0, 0), keys = {};
  var bullets = [], emitters = [], phase = 0, phaseAt = 0;
  var bulletDraw = [];
  /* VIP-12 z-sort: large and slow drawn first, small and fast on top.
     Squared speed keeps the order without a sqrt per bullet per frame. */
  function bulletZ(a, b) {
    var sa = a.vx * a.vx + a.vy * a.vy, sb = b.vx * b.vx + b.vy * b.vy;
    return b.r - a.r || sa - sb;
  }
  var AW = 0, AH = 0, AX = 0, AY = 0;     // box rect, canvas space
  var BAX = 0, BAW = 0;                    // the box's own rect, before the squeeze
  var transitionAt = -9, transitionUntil = -9;
  var cheat = '';                          // the 69420 buffer

  /* ── layout ─────────────────────────────────────────────────────── */
  function layout() {
    var dpr = Math.min(devicePixelRatio || 1, 2);
    var w: any = innerWidth, h = innerHeight;
    cv.width = (w * dpr) | 0; cv.height = (h * dpr) | 0;
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    var ar = dm.arena(w, h, 640, 360, 22);
    AW = ar.AW; AH = ar.AH; AX = ar.AX; AY = ar.AY;
    AY = Math.max(96, AY - 80) | 0; if (AY + AH > h - 184) AH = (h - 184 - AY) | 0;
    BAX = AX; BAW = AW; squeezeBox();
    F.x =Math.min(Math.max(F.x, AX + 12), AX + AW - 12);
    F.y = Math.min(Math.max(F.y, AY + 12), AY + AH - 12);
  }
  addEventListener('resize', function () { if (running) layout(); });

  /* Phase 4: the walls close in over 1.5 s, 6% a side, then hold. */
  function squeezeBox() {
    if (!running) return;                  // open() lays out before its plan exists
    var s = (phase && phase === table().length) ? Math.min(1, (t - phaseAt) / 1.5) : 0;
    var ease;
    if (reducedFx()) ease = s ? 1 : 0;
    else ease = 1 + 2.70158 * Math.pow(s - 1, 3) + 1.70158 * Math.pow(s - 1, 2);
    var ins = (BAW * 0.06 * ease) | 0; AX = BAX + ins; AW = BAW - ins * 2;
  }

  function add(x, y, vx, vy, r, c) { spot(x, y); dm.shot(bullets, x, y, vx, vy, r, c, 0, MAX_B); }

  /* Spawn markers: the first shot of each emitter leaves a 2px ring on the
     box's rim for 0.35 s, at its spawn point projected onto the rim. */
  var curE = null, marks = [], telegraphs = [], grazeFx = -9;
  function spot(x, y) {
    if (!curE || curE.shown) return;
    curE.shown = true;
    var cx = Math.min(Math.max(x, AX), AX + AW), cy = Math.min(Math.max(y, AY), AY + AH);
    var dl = cx - AX, dr = AX + AW - cx, dt = cy - AY, db = AY + AH - cy;
    var m = Math.min(dl, dr, dt, db), rx = cx, ry = cy;
    if (m === dl) rx = AX - BORDER / 2;
    else if (m === dr) rx = AX + AW + BORDER / 2;
    else if (m === dt) ry = AY - BORDER / 2;
    else ry = AY + AH + BORDER / 2;
    marks.push({ x: rx, y: ry, t0: t });
  }

  function prepareTelegraph(e, at, left?, angle?) {
    if (e.kind !== 'ring' && e.kind !== 'spiral' && e.kind !== 'bone') return;
    var w: any = { kind: e.kind, start: at - AIM_TELE, end: at };
    if (e.kind === 'ring') {
      w.x = AX + AW / 2; w.y = AY + AH / 2;
    } else if (e.kind === 'spiral') {
      w.x = AX + AW / 2; w.y = AY + AH / 2;
      w.angle = typeof angle === 'number' ? angle : e.ang + (e.spin || 0.42);
      w.arms = 2 + Math.round(rampAt(at) * 2);
    } else {
      w.left = typeof left === 'boolean' ? left : e.ang === 0;
      w.x = w.left ? AX : AX + AW;
    }
    telegraphs.push(w);
  }

  function drawTelegraphs() {
    telegraphs = telegraphs.filter(function (w) { return t < w.end; });
    for (var i = 0; i < telegraphs.length; i++) {
      var w: any = telegraphs[i], p = Math.min(1, Math.max(0, (t - w.start) / (w.end - w.start)));
      if (t < w.start) continue;
      ctx.save(); ctx.strokeStyle = PAL.ui; ctx.lineWidth = 2; ctx.globalAlpha = 0.3 + p * 0.55;
      if (w.kind === 'ring') {
        ctx.beginPath(); ctx.arc(w.x, w.y, 14, 0, Math.PI * 2); ctx.stroke();
      } else if (w.kind === 'spiral') {
        for (var r = 0; r < w.arms; r++) {
          var a = w.angle + r * (Math.PI * 2 / w.arms);
          ctx.beginPath(); ctx.moveTo(w.x, w.y);
          ctx.lineTo(w.x + Math.cos(a) * 28, w.y + Math.sin(a) * 28); ctx.stroke();
        }
      } else {
        ctx.beginPath(); ctx.moveTo(w.x - 7, AY + 2); ctx.lineTo(w.x + 7, AY + 2);
        ctx.moveTo(w.x - 7, AY + AH - 2); ctx.lineTo(w.x + 7, AY + AH - 2); ctx.stroke();
      }
      ctx.restore();
    }
  }
  function drawTelegraphsPixi(root) {
    var pixi = NEU.gfx.pixi;
    telegraphs = telegraphs.filter(function (w) { return t < w.end; });
    for (var i = 0; i < telegraphs.length; i++) {
      var w: any = telegraphs[i], p = Math.min(1, Math.max(0, (t - w.start) / (w.end - w.start)));
      if (t < w.start) continue;
      var g = new pixi.Graphics(), a = 0.3 + p * 0.55;
      if (w.kind === 'ring') {
        g.circle(w.x, w.y, 14);
      } else if (w.kind === 'spiral') {
        for (var r = 0; r < w.arms; r++) {
          var ang = w.angle + r * (Math.PI * 2 / w.arms);
          g.moveTo(w.x, w.y).lineTo(w.x + Math.cos(ang) * 28, w.y + Math.sin(ang) * 28);
        }
      } else {
        g.moveTo(w.x - 7, AY + 2).lineTo(w.x + 7, AY + 2)
         .moveTo(w.x - 7, AY + AH - 2).lineTo(w.x + 7, AY + AH - 2);
      }
      g.stroke({ color: PAL.ui, alpha: a, width: 2 });
      root.addChild(g);
    }
  }

  /* Difficulty: 0 at the start, 1 at the end. Endless keeps climbing —
     the curve is the content once there is no finish line. */
  /* The run's length: Act III's plan is twenty seconds, the room is thirty. */
  function span() { return variant ? VLEN : SURVIVE; }
  function durationText() { return variant ? 'twenty seconds' : 'thirty seconds'; }
  function rampAt(at) { return endless ? Math.min(2.4, at / SURVIVE) : Math.min(1, at / span()); }
  function ramp() { return rampAt(t); }
  function planReleaseAt(at) {
    var start = 0, pause = reducedFx() ? 0 : LULL;
    for (var i = 0; i < plan.phases.length && plan.phases[i].at <= at; i++) start = plan.phases[i].at;
    return Math.max(at, start + pause);
  }

  /* Endless loops the three phases every twenty seconds. */
  function phaseFor() {
    var lt = endless ? t % SURVIVE : t, p = 0;
    var T = table();
    for (var i = 0; i < T.length; i++) if (lt >= T[i].at) p = i;
    return p + 1;
  }
  function table() { return variant ? plan.phases : PHASES; }
  function enterPhase(n) {
    var P = table()[n - 1];
    phase = n; phaseAt = t; transitionAt = t;
    transitionUntil = t + (reducedFx() ? 0 : LULL);
    for (var wi = 0; wi < wallTelegraphs.length; wi++)
      if (wallTelegraphs[wi].at < transitionUntil + WALL_TELE)
        wallTelegraphs[wi].at = transitionUntil + WALL_TELE;
    dm.soulMode(F, P.mode);
    emitters = []; aims = [];
    if (!variant) telegraphs = [];
    for (var i = 0; i < (P.em || []).length; i++) {
      var e = { kind: P.em[i][0], every: P.em[i][1], next: t + Math.max(TELE, AIM_TELE) + i * 0.3, ang: 0,
                spin: P.em[i][2], shown: false };
      emitters.push(e);
      prepareTelegraph(e, e.next);
    }
    /* The short phase pause gives the next pattern room to read. */
    if (n > 1 && NEU.juice) NEU.juice.hit('small');
    /* A boundary is a clean slate: no bullet from the old pattern survives,
       and the soul gets the shared ~2 s i-frame window to read the new one.
       enterPhase(1) also runs on every begin(), so a death restarts fair. */
    bullets = [];
    /* A real phase boundary (not the opening) extends to the shared ~2 s
       window. Delta form keeps IFRAMES/PHASE_IFRAMES the only authorities;
       the opening keeps its tier-scaled IFRAMES so every difficulty reads. */
    if (n > 1) inv += Math.max(0, (dm.PHASE_IFRAMES || 2) / iScale - inv);
  }

  /* ── Act III variant: the plan ────────────────────────────────────
     A seeded timeline of blocks. Each block owns its own stretch of
     time and the next starts after it ends, so a blue blaster's beam
     can never land inside a bone run. The seed is the attempt count:
     each retry deals the middle blocks in a new order.
     Escalation: a red warm-up, a blue middle (pair, bone run, a plain
     blaster), a faster blue last-but-one (triple, pair), and a short
     red final pattern to the twenty-second mark. */
  var VGAP = 0.3, GRAZE_R = dm.GRAZE_R || 7, GRAZE_GAIN = 4, GRAZE_GAP = 0.4;
  var PULSE_R = 72, pulseAt = -9;
  var VBLOCK = {
    ring:    { dur: 2.4, at: [0.5, 1.8], kind: 'ring' },
    aimed:   { dur: 2.4, at: [0.5, 1.1, 1.7, 2.3], kind: 'aimed' },
    pair:    { dur: 2.4, at: [0.4, 0.9], kind: 'elec' },
    bone:    { dur: 4.5, at: [0.4, 1, 1.6, 2.2], kind: 'bone' },
    blaster: { dur: 2.0, at: [0.6], kind: 'blaster' },
    triple:  { dur: 3.0, at: [0.4, 0.9, 1.4], kind: 'elec' }
  };
  function rng(seed) {
    var s = (seed * 7919 + 13) % 233280;
    return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  }
  function wallRandom() { return variant && planRng ? planRng() : Math.random(); }
  function shuffle(list, r) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = (r() * (i + 1)) | 0, x = a[i];
      a[i] = a[j]; a[j] = x;
    }
    return a;
  }
  function buildPlan(seed) {
    var r = rng(seed), at = 0, events = [], phases = [];
    var LINES = ['* twenty seconds. it will not be quiet.',
                 '* your SOUL is blue. the electric one wants a charge.',
                 '* faster. the bones do not wait for you.',
                 '* the last few seconds. stay in the open.'];
    function blocks(names) {
      for (var i = 0; i < names.length; i++) {
        var B = VBLOCK[names[i]], o = { kind: B.kind, ang: 0 };
        for (var j = 0; j < B.at.length; j++)
          events.push({ t: at + B.at[j], e: o, blk: names[i], start: at, end: at + B.dur });
        at += B.dur + VGAP;
      }
    }
    phases.push({ at: 0, mode: 'red', line: LINES[0], em: [] });
    blocks(shuffle(['ring', 'aimed'], r).slice(0, 1));
    phases.push({ at: at, mode: 'blue', line: LINES[1], em: [] });
    blocks(shuffle(['pair', 'bone', 'blaster'], r));
    phases.push({ at: at, mode: 'blue', line: LINES[2], em: [] });
    blocks(shuffle(['triple', 'pair'], r));
    phases.push({ at: at, mode: 'red', line: LINES[3], em: [] });
    var fin = { kind: 'spiral', ang: 0 }, wall = { kind: 'wall', ang: 0 };
    events.push({ t: at + 0.6, e: wall, blk: 'final', start: at, end: VLEN });
    for (var s = at + 0.2; s < VLEN - 0.2; s += 0.4)
      events.push({ t: s, e: fin, blk: 'final', start: at, end: VLEN });
    return { phases: phases, events: events };
  }

  /* A blaster lines up on an edge, offset from where you are RIGHT NOW,
     so standing still is punished but the charge leaves time to move. */
  function blaster(elec, horiz, spread) {
    var bl: any = { horiz: horiz, t: 0, elec: elec, took: false };
    var off = (Math.random() - 0.5) * spread;
    if (horiz) {
      bl.lane = Math.min(Math.max(F.y + off, AY + 34), AY + AH - 34);
      bl.from = Math.random() < 0.5 ? 'l' : 'r';
    } else {
      bl.lane = Math.min(Math.max(F.x + off, AX + 34), AX + AW - 34);
      bl.from = (F.mode === 'blue' || Math.random() < 0.5) ? 't' : 'b';
    }
    spot(horiz ? (bl.from === 'l' ? AX : AX + AW) : bl.lane, horiz ? bl.lane : (bl.from === 't' ? AY : AY + AH));
    /* Interference sparks flank the core while you charge: only the core
       is safe. Stage 1 sparks land late, so you must already be settled. */
    if (elec && carrying() && charge < 100) {
      var st = stage(), cols = sparkCols(bl.lane, st), vy = AH / (BL_CHARGE * (st ? 0.75 : 1));
      for (var i = 0; i < cols.length; i++)
        if (cols[i] > AX + 4 && cols[i] < AX + AW - 4) add(cols[i], AY + 4, 0, vy, 3, '#FFF06A');
    }
    blasters.push(bl);
  }

  function fire(e) {
    var k = ramp();
    var cx = AX + AW / 2, cy = AY + AH / 2;

    if (e.kind === 'ring') {
      var n = 10 + Math.round(k * 12);
      var sp = 78 + k * 52;
      e.ang += 0.31;
      for (var i = 0; i < n; i++) {
        var a = e.ang + i * (Math.PI * 2 / n);
        add(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14,
            Math.cos(a) * sp, Math.sin(a) * sp, 4, PAL.lilac);
      }
    } else if (e.kind === 'aimed') {
      /* From a random edge point, spread around you: what stops you
         parking in a corner. */
      var side = (Math.random() * 4) | 0, sx, sy;
      if (side === 0) { sx = AX + Math.random() * AW; sy = AY - 16; }
      else if (side === 1) { sx = AX + AW + 16; sy = AY + Math.random() * AH; }
      else if (side === 2) { sx = AX + Math.random() * AW; sy = AY + AH + 16; }
      else { sx = AX - 16; sy = AY + Math.random() * AH; }
      var base = Math.atan2(F.y - sy, F.x - sx);
      var kk = Math.min(k, 1.6);
      var cnt = 2 + Math.round(kk * 3), spd = 120 + kk * 104;
      spot(sx, sy);
      aims.push({ sx: sx, sy: sy, base: base, cnt: cnt, spd: spd, t0: t });
    } else if (e.kind === 'spiral') {
      e.ang += e.spin || 0.42;
      var arms = 2 + Math.round(k * 2), s2 = 96 + k * 44;
      for (var m = 0; m < arms; m++) {
        var a2 = e.ang + m * (Math.PI * 2 / arms);
        add(cx, cy, Math.cos(a2) * s2, Math.sin(a2) * s2, 3, PAL.blood);
      }
    } else if (e.kind === 'blaster') {
      /* Blue: only from above, so the floor stays yours. */
      blaster(false, F.mode !== 'blue' && Math.random() < 0.5, 110);
    } else if (e.kind === 'elec') {
      if (charge >= 100) return;          // nothing left to charge
      blaster(true, false, 80);
    } else if (e.kind === 'bone') {
      /* Undertale's blue-soul bone: slides along the floor, jump it. */
      var left = (e.ang = 1 - e.ang) === 1;
      spot(left ? AX - 8 : AX + AW + 8, AY + AH);
      bones.push({ x: left ? AX - 8 : AX + AW + 8, vx: (left ? 1 : -1) * (180 + k * 72),
                   h: 18 + ((Math.random() * 12) | 0) });
    } else if (e.kind === 'wall') {
      /* The ghost and the delayed wall share this exact gap and direction. */
      wallTelegraphs.push({ at: t + WALL_TELE, e: e, vertical: wallRandom() < 0.5,
                            gap: 3 + ((wallRandom() * 10) | 0),
                            fromStart: wallRandom() < 0.5, speed: 104 + k * 46 });
    }
  }

  /* VIP-12: a wall's safe gap is at least 56 px wide at the current arena
     size, even when one grid cell is narrower. One authority, read by both
     the warning outline and the wall itself. */
  function wallGap(vertical, gap) {
    var step = (vertical ? AW : AH) / WALL_CELLS;
    var span = Math.max(1, Math.ceil(56 / step));
    return { from: Math.min(gap, WALL_CELLS - span), span: span, step: step };
  }

  function spawnWall(w) {
    var g = wallGap(w.vertical, w.gap), step = g.step;
    curE = w.e;
    for (var q = 0; q < WALL_CELLS; q++) {
      if (q >= g.from && q < g.from + g.span) continue;
      if (w.vertical) {
        add(AX + q * step, w.fromStart ? AY - 14 : AY + AH + 14,
            0, w.fromStart ? w.speed : -w.speed, 4, PAL.dim);
      } else {
        add(w.fromStart ? AX - 14 : AX + AW + 14, AY + q * step,
            w.fromStart ? w.speed : -w.speed, 0, 4, PAL.dim);
      }
    }
    curE = null;
  }

  /* One hit, from anything. Dash i-frames count. Returns true on death. */
  function hitPlayer(dx, dy) {
    if (inv > 0 || F.dashI > 0 || (NEU.cheat && NEU.cheat.god)) return false;   /* dev `god on` (dev.js) */
    hp--; inv = dm.IFRAMES || 1.15;
    if (cell > 0) { cell = 0; cellLostAt = performance.now(); if (NEU.juice) NEU.juice.burst(F.x, F.y, 12, PAL.elec, 160); }
    dm.hurt(F, F.x, F.y - 12);
    /* MEDIUM: felt, but never enough to make the pattern unreadable on
       the frame you most need to read it. Leans the way the hit went. */
    if (NEU.juice) { NEU.juice.hit('medium', { dx: dx, dy: dy }); NEU.juice.burst(F.x, F.y, 10, PAL.soul); }
    if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
    if (hp <= 0) { startDeath(); return true; }
    return false;
  }

  /* ── loop ─────────────────────────────────────────────────────────*/
  /* frame time of the last heartbeat (sfx.heart). begin() puts it back to
     -Infinity, so a new run's first beat is not held up by the last one. */
  var beatAt = -Infinity;
  /* Bot tier only: greedy 0.32 s lookahead dodge. Deterministic: no RNG, ties
     keep the soul still. It dodges the electric blaster too, so it never charges:
     bounded runs only, the endless console run stays hand-played. */
  var AUTO = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  function autoKeys() {
    var blue = F.mode === 'blue', sp = F.speed || dm.SPEED, best = 0, bc = 1e9, d, s, i;
    for (d = 0; d < (blue ? 3 : 9); d++) {
      var ix = AUTO[d][0], iy = blue ? 0 : AUTO[d][1];
      var c = Math.abs(F.x + ix * sp * 0.32 - AX - AW / 2) * 0.002 + Math.abs(F.y + iy * sp * 0.32 - AY - AH / 2) * 0.002;
      for (s = 1; s <= 5; s++) {
        var u = s * 0.08;
        var px = Math.min(Math.max(F.x + ix * sp * u, AX + 7), AX + AW - 7);
        var py = Math.min(Math.max(F.y + iy * sp * u, AY + 7), AY + AH - 7);
        for (i = 0; i < bullets.length; i++) {
          var bb = bullets[i], m = bb.r + PLAYER_R + 16;
          var ex = bb.x + bb.vx * u - px, ey = bb.y + bb.vy * u - py;
          if (ex * ex + ey * ey < m * m) c += 4 + 10 * (1 - Math.sqrt(ex * ex + ey * ey) / m);
        }
        for (i = 0; i < blasters.length; i++) {
          var bl: any = blasters[i], at = bl.t + u;
          if (at < BL_CHARGE - 0.1 || at > BL_CHARGE + BL_FIRE) continue;
          if (Math.abs((bl.horiz ? py : px) - bl.lane) < BL_HALF + PLAYER_R + 6) c += 10;
        }
      }
      if (c < bc - 1e-9) { bc = c; best = d; }
    }
    var k = { left: AUTO[best][0] < 0, right: AUTO[best][0] > 0, up: blue ? F.vy < 0 && !F.ground : AUTO[best][1] < 0, down: !blue && AUTO[best][1] > 0 };
    if (blue && F.ground) for (i = 0; i < bones.length; i++) {
      var bo = bones[i], dx = bo.x - F.x;
      if (dx * bo.vx < 0 && Math.abs(dx) < Math.abs(bo.vx) * 0.32 + 14) k.up = true;
    }
    return k;
  }
  function step(now) {
    if (!running) return;
    if (!NEU.kernel) requestAnimationFrame(step);

    var dt = Math.max(0, Math.min(0.033, (now - last) / 1000)); last = now;
    if (NEU.juice && NEU.juice.frozen()) { draw(); return; }
    t += dt;
    if (phaseFor() !== phase) enterPhase(phaseFor());
    squeezeBox();

    dm.move(F, !endless && NEU.boss && NEU.boss.tier === 'bot' ? autoKeys() : keys, dt, { AX: AX, AY: AY, AW: AW, AH: AH });
    dm.tick(F, dt, null);
    var bdt = dt * dm.slow(F);           // adrenaline's first beat slows the room

    if (variant) {
      while (qi < plan.events.length) {
        var ev = plan.events[qi];
        if (t < transitionUntil || t < ev.releaseAt) break;
        curE = ev.e; fire(curE); qi++; curE = null;
      }
    }
    if (t >= transitionUntil) {
      for (var i = 0; i < emitters.length; i++) {
        var e = emitters[i];
        if (t >= e.next) {
          e.next = t + e.every; curE = e; fire(e); curE = null;
          if (e.kind === 'ring' || e.kind === 'bone') prepareTelegraph(e, e.next);
        }
      }
      var kw = [];
      for (var wi = 0; wi < wallTelegraphs.length; wi++) {
        if (t >= wallTelegraphs[wi].at) spawnWall(wallTelegraphs[wi]);
        else kw.push(wallTelegraphs[wi]);
      }
      wallTelegraphs = kw;
    }

    var ka = [];
    for (var ai = 0; ai < aims.length; ai++) {
      var a = aims[ai];
      if (t < transitionUntil) { ka.push(a); continue; }
      if (t - a.t0 < AIM_TELE) { ka.push(a); continue; }
      for (var j = 0; j < a.cnt; j++) {
        var o = (j - (a.cnt - 1) / 2) * 0.17;
        add(a.sx, a.sy, Math.cos(a.base + o) * a.spd, Math.sin(a.base + o) * a.spd, 4, PAL.ui);
      }
    }
    aims = ka;

    if (inv > 0) inv -= dt / iScale;
    bullets = dm.step(bullets, bdt, { AX: AX, AY: AY, AW: AW, AH: AH });
    var b = dm.hits(bullets, F.x, F.y, PLAYER_R);
    if (b && hitPlayer(b.vx, b.vy)) return;
    /* graze: a bullet that passes close without touching fills the meter */
    for (var g = 0; g < bullets.length; g++) {
      var gbl = bullets[g];
      if (gbl.gz) continue;
      var gd = Math.sqrt((gbl.x - F.x) * (gbl.x - F.x) + (gbl.y - F.y) * (gbl.y - F.y)) - gbl.r;
      if (gd >= PLAYER_R && gd < PLAYER_R + GRAZE_R) { gbl.gz = true; grazed(); }
    }

    var floor = AY + AH, kbo = [];
    for (var n = 0; n < bones.length; n++) {
      var bo = bones[n];
      bo.x += bo.vx * bdt;
      if (bo.x < AX - 20 || bo.x > AX + AW + 20) continue;
      kbo.push(bo);
      if (Math.abs(F.x - bo.x) < 4 + PLAYER_R && F.y + PLAYER_R > floor - bo.h &&
          hitPlayer(bo.vx, 0)) return;
    }
    bones = kbo;

    var kb = [];
    for (var q = 0; q < blasters.length; q++) {
      var bl: any = blasters[q];
      bl.t += bdt;
      if (bl.t > BL_CHARGE + BL_FIRE) continue;
      kb.push(bl);
      if (bl.t <= BL_CHARGE) continue;
      var off = bl.horiz ? Math.abs(F.y - bl.lane) : Math.abs(F.x - bl.lane);
      if (off >= BL_HALF + PLAYER_R) continue;
      if (!bl.elec) { if (hitPlayer(0, 0)) return; continue; }
      if (bl.took) continue;
      /* On the ground is safe AND is what charges it — but only what
         you actually brought in with you. */
      var held = F.ground;
      if (held && carrying()) {
        bl.took = true;
        var gn = coreGain(off, stage());
        cell = Math.max(0, cell + gn);
        if (NEU.juice && gn > 0) {
          var perfect = gn > CELL.gain[stage()];
          NEU.juice.hit('small', { colour: PAL.elec });
          NEU.juice.burst(F.x, F.y, perfect ? 10 : 6, perfect ? '#FFF06A' : PAL.elecCore, 120);
        }
        if (cell >= 1) {
          cell = 0;
          charge = Math.min(100, charge + 50);
          keepCharge();
          chargeFx = performance.now();
          if (NEU.juice) {
            if (charge >= 100) {
              NEU.juice.hit('huge', { colour: PAL.full }); NEU.juice.burst(F.x, F.y, 44, PAL.full, 240);
              for (var fy = 0.25; fy < 1; fy += 0.25) NEU.juice.burst(bl.lane, AY + AH * fy, 8, PAL.elecCore, 120);
            } else { NEU.juice.hit('large', { colour: '#4FC3F7' }); NEU.juice.burst(F.x, F.y, 26, PAL.elec, 190); }
          }
          if (NEU.quest) NEU.quest.bump('charge', charge / 50);
          if (NEU.tvState) NEU.tvState();
          /* console/charge run: full battery completes it (no timer) */
          if (endless && charge >= 100) { chargeWon = true; finish(true); return; }
        }
        if (gn < 0 && NEU.juice) NEU.juice.hit('tick');
      } else if (held) {
        /* Safe, but nothing happens. Said out loud, because "stood on
           the ground and got no charge" otherwise reads as a bug. */
        bl.took = true;
        emptyFx = performance.now();
      } else if (inv <= 0 && F.dashI <= 0) {
        bl.took = true;
        if (hitPlayer(0, 0)) return;
      }
    }
    blasters = kb;
    if (cell > 0) cell = Math.max(0, cell - CELL.drain[stage()] * bdt);

    /* One hit from death, the soul beats about once a second. */
    if (hp === 1 && t - beatAt >= 0.9) {
      beatAt = t;
      if (NEU.sfx && NEU.sfx.heart) NEU.sfx.heart();
    }
    if (!endless && t >= span()) { finish(true); return; }
    draw();
  }

  /* ── drawing ──────────────────────────────────────────────────────*/
  function box() {
    ctx.fillStyle = PAL.bg;
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    ctx.fillStyle = PAL.box;
    ctx.fillRect(AX - BORDER, AY - BORDER, AW + BORDER * 2, AH + BORDER * 2);
    ctx.fillStyle = PAL.inner;
    ctx.fillRect(AX, AY, AW, AH);
  }

  /* What you brought in with you: a small handheld with its battery,
     above the box's top-left corner where it cannot read as a bullet.
     Drawn even at 0% — an empty battery is information. */
  function drawCarried() {
    ctx.font = FONT; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    var x = BAX, y = AY - BORDER - 34;
    if (!carrying()) {
      if (emptyFx && performance.now() - emptyFx < 2200) {
        ctx.fillStyle = PAL.dim;
        if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'battery', x, y + 3);
        else ctx.fillText('nothing on you to charge', x, y + 6);
      }
      return;
    }
    var w: any = 74, h = 26;
    ctx.fillStyle = '#1B1B24'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = PAL.elec; ctx.fillRect(x, y, w, 2);
    ctx.fillStyle = '#0B0B10'; ctx.fillRect(x + 12, y + 5, w - 24, h - 10);
    ctx.fillStyle = '#2A2A38';
    ctx.fillRect(x + 2, y + 4, 8, h - 8);
    ctx.fillRect(x + w - 10, y + 4, 8, h - 8);
    /* Red under 50: the dock wants 100 and half is a fail state. */
    var iw = w - 28, ih = h - 14, ix = x + 14, iy = y + 7;
    ctx.fillStyle = '#22222E'; ctx.fillRect(ix, iy, iw, ih);
    /* Two cells, one per stage. The current one fills by `cell` and pulses
       at 2 Hz; a lost cell jitters and outlines red for 400 ms. */
    var half = (iw / 2) | 0, now = performance.now(), jit = 0;
    if (cellLostAt && now - cellLostAt < 400 && !reducedFx())
      jit = Math.round(Math.sin((now - cellLostAt) * 0.09) * 3);
    for (var i = 0; i < 2; i++) {
      var cur = i === stage() && charge < 100, sx = ix + i * half + (cur ? jit : 0);
      if (charge >= 50 * (i + 1)) {
        ctx.fillStyle = charge >= 100 ? PAL.full : PAL.elec;
        ctx.fillRect(sx, iy, half - 1, ih);
      } else if (cur) {
        ctx.fillStyle = cell < 0.34 ? PAL.blood : cell < 0.67 ? PAL.lilac : PAL.elecCore;
        ctx.fillRect(sx, iy, ((half - 1) * cell) | 0, ih);
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * Math.PI * 4);
        ctx.fillRect(sx, iy, half - 1, 2);
        ctx.globalAlpha = 1;
      }
      if (cur && jit) { ctx.strokeStyle = PAL.blood; ctx.strokeRect(sx + 0.5, iy + 0.5, half - 2, ih - 1); }
      if (!i) { ctx.fillStyle = PAL.panel; ctx.fillRect(ix + half - 1, iy, 1, ih); }
    }
    ctx.fillStyle = PAL.ui;
    if (charge < 100 && NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'ground', x + w - 24, y + 2);
    ctx.fillText(charge + '%' + (charge < 100 && !(NEU.glyph && NEU.glyph.compact()) ? '  stay on the ground in the blue one' : ''),
                 x + w + 8, y + 5, Math.max(40, AW - w - 8));
  }

  /* Graze feedback. The meter is the same in Act II and III; the outline
     flash is one short pulse per GRAZE_GAP (about 2.5 Hz at most) and is
     skipped under reduced motion or the no-flash setting. */
  function reducedFx() {
    return !!((NEU.motion && NEU.motion.reduced && NEU.motion.reduced()) ||
              (NEU.juice && NEU.juice.noFlash));
  }
  function grazed() {
    meter = Math.min(100, meter + GRAZE_GAIN);
    if (meter >= 100) pulse();
    grazeFx = t;
    var dirs = [[-2, -1], [1, -2], [2, 1]];
    if (!reducedFx()) for (var i = 0; i < dirs.length; i++)
      grazeSparks.push({ x: F.x | 0, y: F.y | 0, vx: dirs[i][0], vy: dirs[i][1], at: t });
    if (NEU.juice) NEU.juice.burst(F.x, F.y, 4, '#FFFFFF', 90);
    if (t - lastGz >= GRAZE_GAP) {
      lastGz = t;
      if (!reducedFx()) F.grazeFlashT = 0.12;
    }
  }
  /* A full meter clears the bullets around the soul, heals one HP. */
  function pulse() {
    meter = 0; pulseAt = t;
    var kept = [], gone = 0;
    for (var i = 0; i < bullets.length; i++) {
      var b = bullets[i];
      if (Math.sqrt((b.x - F.x) * (b.x - F.x) + (b.y - F.y) * (b.y - F.y)) >= PULSE_R) { kept.push(b); continue; }
      if (gone < 12 && NEU.juice) NEU.juice.burst(b.x, b.y, 3, b.c, 70);
      gone++;
    }
    bullets = kept;
    if (hp < maxHP) hp++;
    if (NEU.juice) NEU.juice.hit('small', { colour: PAL.meter });
  }
  function drawGraze() {
    var x = BAX + BAW - 120, y = AY - BORDER - 34;
    ctx.font = FONT; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.fillStyle = PAL.ui;
    if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'graze', x - 64, y + 1);
    else ctx.fillText('graze', x - 64, y + 4);
    ctx.fillStyle = PAL.slot; ctx.fillRect(x, y + 7, 100, 12);
    ctx.fillStyle = meter >= 100 || (meter >= 80 && !reducedFx() && ((t / 0.25) | 0) % 2) ? PAL.full : PAL.meter;
    ctx.fillRect(x, y + 7, meter, 12);
    if (t - grazeFx < 0.3) { ctx.fillStyle = '#FFFFFF'; ctx.fillText('+1', x + 104, y + 4); }
  }

  function drawBlaster(bl) {
    sheet();
    var s = AY > 150 ? 2 : 1;
    var reach = (GB_H * s / 2) | 0;
    var charging = bl.t < BL_CHARGE;
    /* slides in during the charge; held still under reduced motion */
    var slide = charging && !(NEU.settings && NEU.settings.reduced) ? ((1 - bl.t / BL_CHARGE) * 24) | 0 : 0;
    var x, y, rot;
    if (bl.horiz) {
      x = bl.from === 'l' ? AX - BORDER - reach - slide : AX + AW + BORDER + reach + slide;
      y = bl.lane | 0; rot = bl.from === 'l' ? -Math.PI / 2 : Math.PI / 2;
    } else {
      x = bl.lane | 0; rot = bl.from === 't' ? 0 : Math.PI;
      y = bl.from === 't' ? AY - BORDER - reach - slide : AY + AH + BORDER + reach + slide;
    }
    var ec = bl.elec ? PAL.elec : PAL.blaster;

    /* the look kit's halo on the muzzle: gathers while it charges, flares
       as it fires. Skipped under reduced motion / no-flash. */
    var EL = NEU.engineLook;
    if (EL && EL.glow && !reducedFx()) {
      var mx = bl.horiz ? (bl.from === 'l' ? AX : AX + AW) : bl.lane,
          my = bl.horiz ? bl.lane : (bl.from === 't' ? AY : AY + AH),
          gk = charging ? bl.t / BL_CHARGE * 0.5 : 1 - (bl.t - BL_CHARGE) / BL_FIRE;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      EL.glow(ctx, mx, my, BL_HALF * (charging ? 1.4 : 2.4), ec, Math.max(0.05, gk * 0.6));
      ctx.restore();
    }

    if (charging) {
      /* the telegraph line: an untelegraphed beam is unreadable */
      ctx.fillStyle = ec;
      ctx.globalAlpha = bl.elec ? 0.45 : 0.3;
      if (bl.horiz) ctx.fillRect(AX, (bl.lane - 1) | 0, AW, 2);
      else          ctx.fillRect((bl.lane - 1) | 0, AY, 2, AH);
      var ga = teleAlpha(bl.t);
      if (ga > 0) {
        ctx.globalAlpha = ga;                       // the beam's own footprint
        if (bl.horiz) ctx.fillRect(AX, (bl.lane - BL_HALF) | 0, AW, BL_HALF * 2);
        else          ctx.fillRect((bl.lane - BL_HALF) | 0, AY, BL_HALF * 2, AH);
        ctx.globalAlpha = Math.min(1, ga * 2.5);    // and its edges, crisper
        if (bl.horiz) { ctx.fillRect(AX, (bl.lane - BL_HALF) | 0, AW, 2); ctx.fillRect(AX, (bl.lane + BL_HALF - 2) | 0, AW, 2); }
        else          { ctx.fillRect((bl.lane - BL_HALF) | 0, AY, 2, AH); ctx.fillRect((bl.lane + BL_HALF - 2) | 0, AY, 2, AH); }
      }
      ctx.globalAlpha = 1;
      /* the jaws: they close from the beam's width onto the core */
      if (bl.elec && carrying() && charge < 100 && !bl.horiz) {
        var k = bl.t / BL_CHARGE, e = 1 - Math.pow(1 - k, 3), lane = bl.lane | 0, fl = AY + AH;
        var hw = (BL_HALF + (CELL.core[stage()] - BL_HALF) * e) | 0;
        ctx.fillStyle = PAL.elecCore;
        ctx.globalAlpha = Math.min(1, 0.35 + teleAlpha(bl.t) * 2);
        ctx.fillRect(lane - hw - 2, fl - 10, 2, 10);
        ctx.fillRect(lane + hw, fl - 10, 2, 10);
        ctx.fillRect(lane - hw, fl - 2, hw * 2, 2);
        ctx.globalAlpha = 1;
      }
    } else {
      var f = 1 - (bl.t - BL_CHARGE) / BL_FIRE;      // beam narrows as it dies
      var hh = (BL_HALF * f) | 0, core = Math.max(2, (hh / 1.5) | 0);
      ctx.fillStyle = ec;
      if (bl.horiz) ctx.fillRect(Math.min(x, AX), (bl.lane - hh) | 0, Math.max(x, AX + AW) - Math.min(x, AX), hh * 2);
      else          ctx.fillRect((bl.lane - hh) | 0, Math.min(y, AY), hh * 2, Math.max(y, AY + AH) - Math.min(y, AY));
      ctx.fillStyle = bl.elec ? PAL.elecCore : PAL.blaster;
      if (bl.horiz) ctx.fillRect(AX, (bl.lane - core / 2) | 0, AW, core);
      else          ctx.fillRect((bl.lane - core / 2) | 0, AY, core, AH);
    }

    var img = bl.elec ? gbBlue : gb;
    if (img && (img.width || img.naturalWidth)) {
      var ft = bl.t - BL_CHARGE;
      var fr = charging ? 0 : ft < 0.12 ? 1 + ((ft / 0.04) | 0) : 4 + (((ft / 0.06) | 0) % 2);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(rot);
      ctx.drawImage(img, fr * GB_W, 0, GB_W, GB_H, (-GB_W * s / 2) | 0, -reach, GB_W * s, GB_H * s);
      ctx.restore();
    }
    if (bl.elec) {
      /* the kit's cached sprite (feet-anchored: 5 rows * 3 = 15px) */
      if (NEU.engineLook && NEU.engineLook.stamp) NEU.engineLook.stamp(ctx, BOLT, BOLT_PAL, x, y + 8, 3);
      else dm.soul.stamp(ctx, BOLT, x, y, 3, '#FFF06A');
    }
  }

  function drawWallTelegraphs() {
    var keep = [];
    for (var i = 0; i < wallTelegraphs.length; i++) {
      var w: any = wallTelegraphs[i], left = WALL_TELE - (w.at - t);
      if (left < 0 || left >= WALL_TELE) continue;
      keep.push(w);
      var alpha = left < 0.15 ? 0.1 : left < 0.3 ? 0.18 : 0.28;
      var cw = (AW / WALL_CELLS) | 0, ch = (AH / WALL_CELLS) | 0;
      ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = PAL.dim;
      for (var q = 0; q < WALL_CELLS; q++) {
        if (w.vertical) ctx.fillRect((AX + q * AW / WALL_CELLS) | 0, w.fromStart ? AY : AY + AH - 4, cw, 4);
        else ctx.fillRect(w.fromStart ? AX : AX + AW - 4, (AY + q * AH / WALL_CELLS) | 0, 4, ch);
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = PAL.bone; ctx.lineWidth = 2;
      var gp = wallGap(w.vertical, w.gap), gs = Math.ceil(gp.step * gp.span);
      if (w.vertical) ctx.strokeRect((AX + gp.from * gp.step) | 0, w.fromStart ? AY - 1 : AY + AH - 3, gs, 6);
      else ctx.strokeRect(w.fromStart ? AX - 1 : AX + AW - 3, (AY + gp.from * gp.step) | 0, 6, gs);
      ctx.restore();
    }
    wallTelegraphs = keep;
  }

  function drawGrazeSparks() {
    var keep = [];
    ctx.fillStyle = PAL.ui;
    for (var i = 0; i < grazeSparks.length; i++) {
      var p = grazeSparks[i], age = t - p.at;
      if (age >= 0.28) continue;
      keep.push(p);
      ctx.fillRect((p.x + p.vx * age * 12) | 0, (p.y + p.vy * age * 12) | 0, 2, 2);
    }
    grazeSparks = keep;
  }

  function draw() {
    if (NEU.gfx && NEU.gfx.on('bullet')) { drawPixi(); return; }
    var w: any = innerWidth, h = innerHeight;
    var shook = NEU.juice ? NEU.juice.begin(ctx, w, h) : false;
    box();
    drawWallTelegraphs();
    if (phase && phase === table().length && t - phaseAt < 1.5) {
      /* the walls' final stop, telegraphed */
      ctx.fillStyle = PAL.box; ctx.globalAlpha = 0.35;
      ctx.fillRect(BAX + BAW * 0.06 - 1, AY, 2, AH);
      ctx.fillRect(BAX + BAW * 0.94 - 1, AY, 2, AH);
      ctx.globalAlpha = 1;
    }

    /* blasters first: their telegraph and beam must never hide a bullet */
    for (var q = 0; q < blasters.length; q++) drawBlaster(blasters[q]);

    /* VIP-12 z-order: decorative particles sit UNDER every hostile bullet.
       They move up here; the soul is drawn after the bullet pass. */
    if (NEU.juice) NEU.juice.drawParts(ctx, 1 / 60);
    drawGrazeSparks();

    var floor = AY + AH;
    ctx.save();                          // bones and bullets stay inside the box
    ctx.beginPath(); ctx.rect(AX, AY, AW, AH); ctx.clip();
    ctx.fillStyle = PAL.bone;
    for (var n = 0; n < bones.length; n++) {
      var bo = bones[n], bx = bo.x | 0;
      ctx.fillRect(bx - 3, floor - bo.h, 6, bo.h);
      ctx.fillRect(bx - 5, floor - bo.h, 10, 4);
    }

    /* aimed telegraph: rays from the edge point, growing, fading in and out */
    for (var ax = 0; ax < aims.length; ax++) {
      var ag = aims[ax], u = (t - ag.t0) / AIM_TELE;
      var al = Math.max(0, Math.min(u / 0.08, 1, 1 - (u - 0.27) / 0.48));
      var L = 60 + 140 * Math.min(1, u * 4);
      ctx.strokeStyle = PAL.ui; ctx.lineWidth = 2; ctx.globalAlpha = al * 0.5;
      for (var r = 0; r < ag.cnt; r++) {
        var ro = (r - (ag.cnt - 1) / 2) * 0.17, ra = ag.base + ro;
        ctx.beginPath(); ctx.moveTo(ag.sx, ag.sy);
        ctx.lineTo(ag.sx + Math.cos(ra) * L, ag.sy + Math.sin(ra) * L); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    drawTelegraphs();

    /* bullets: large/slow first, small/fast on top; the shared look gives
       each a dark plate and a pale core, so the hazard reads without hue. */
    bulletDraw.length = 0;
    for (var i = 0; i < bullets.length; i++) bulletDraw.push(bullets[i]);
    bulletDraw.sort(bulletZ);
    for (var bi = 0; bi < bulletDraw.length; bi++) dm.drawBullet(ctx, bulletDraw[bi]);
    ctx.restore();
    /* spawn markers, on the rim only */
    marks = marks.filter(function (m) { return t - m.t0 < 0.35; });
    if (marks.length) {
      ctx.save();
      ctx.beginPath(); ctx.rect(AX - BORDER, AY - BORDER, AW + BORDER * 2, AH + BORDER * 2);
      ctx.rect(AX, AY, AW, AH); ctx.clip('evenodd');
      ctx.strokeStyle = PAL.box; ctx.lineWidth = 2;
      for (var k = 0; k < marks.length; k++) {
        ctx.beginPath(); ctx.arc(marks[k].x, marks[k].y, 3, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
    dm.drawFX(ctx, F, inv * iScale);
    if (t - pulseAt < 0.3) {
      var pk = (t - pulseAt) / 0.3;
      ctx.globalAlpha = 1 - pk; ctx.lineWidth = 3; ctx.strokeStyle = PAL.meter;
      ctx.beginPath();
      ctx.arc(F.x, F.y, 12 + (PULSE_R - 12) * (1 - Math.pow(1 - pk, 3)), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    /* the charge arc: wraps the soul as the current cell fills */
    if (carrying() && cell > 0 && charge < 100) {
      ctx.save(); ctx.globalAlpha = 0.85; ctx.strokeStyle = PAL.elec; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(F.x, F.y, 9, -Math.PI / 2, -Math.PI / 2 + cell * Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    /* the phase's line, Undertale-style, inside the box */
    if (phase && t - phaseAt < TELE + 0.6) {
      ctx.font = FONT; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(table()[phase - 1].line, AX + 16, AY + 16, AW - 32);
    }
    if (phase && t - transitionAt < LULL) {
      ctx.font = FONT; ctx.textBaseline = 'top'; ctx.textAlign = 'center';
      ctx.fillStyle = PAL.ui;
      ctx.fillText((NEU.glyph && NEU.glyph.compact() ? '' : 'PHASE ') + phase, AX + AW / 2, AY - BORDER - 24);
      ctx.textAlign = 'left';
    }

    /* the win's soul ring: it grows out from the soul and fades */
    if (won && outroF > 0 && !reducedFx()) {
      var wk = 1 - outroF / 54;
      ctx.globalAlpha = 1 - wk; ctx.lineWidth = 4; ctx.strokeStyle = PAL.full;
      ctx.beginPath();
      ctx.arc(F.x, F.y, 10 + (AW / 2) * (1 - Math.pow(1 - wk, 3)), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (NEU.juice) { NEU.juice.end(ctx, shook);
                     NEU.juice.overlay(ctx, w, h); }

    /* The clock is the boss: its bar is the time left. Endless has no
       finish, so the bar drains with the difficulty and the name is
       the clock counting up. */
    dm.hud(ctx, F, { w: w, h: h, AY: AY, AH: AH,
                     name: endless ? t.toFixed(1) + 's, endless' : span() + 's',
                     hp: endless ? 1 - ramp() / 2.4 : span() - t,
                     max: endless ? 1 : span(),
                     ticks: endless ? null : table().slice(1).map(function (p) { return 1 - p.at / span(); }),
                     php: hp, pmax: maxHP, phase: phase, rage: 0, rageOn: false });
    drawCarried();
    drawGraze();

    /* the charge cutscene: centre screen, unmissable, ~1.6s */
    if (chargeFx && performance.now() - chargeFx < 1600) {
      var e2 = (performance.now() - chargeFx) / 1600;
      var bw2 = 210, bh2 = 96;
      var bx2 = ((w - bw2) / 2) | 0, by2 = ((h - bh2) / 2) | 0;
      ctx.globalAlpha = e2 > 0.8 ? (1 - e2) / 0.2 : 1;
      ctx.fillStyle = PAL.void_;  ctx.fillRect(bx2 - 10, by2 - 10, bw2 + 20, bh2 + 46);
      ctx.fillStyle = PAL.elec;
      ctx.fillRect(bx2 - 10, by2 - 10, bw2 + 20, 3);
      ctx.fillRect(bx2 - 10, by2 + bh2 + 33, bw2 + 20, 3);
      ctx.fillStyle = PAL.slot; ctx.fillRect(bx2, by2, bw2, bh2);
      ctx.fillStyle = PAL.elec;
      ctx.fillRect(bx2 + 6, by2 + 6, ((bw2 - 12) * (charge / 100) * Math.min(1, e2 * 3)) | 0, bh2 - 12);
      ctx.fillStyle = PAL.ui;
      ctx.font = FONT; ctx.textBaseline = 'top';
      ctx.textAlign = 'center';
      ctx.fillText((NEU.glyph && NEU.glyph.compact() ? '' : 'CHARGING  ') + charge + '%', w / 2, by2 + bh2 + 12);
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }
  }
  var bulletLayerParent = null, bulletLayer = null;
  function bulletTextPixi(root, text, x, y, col, ax?, maxW?) {
    var pixi = NEU.gfx.pixi;
    var tObj = new pixi.Text({
      text: text,
      style: { fontFamily: ['Determination Mono', 'Pixelify Sans', 'monospace'], fontSize: 16, fill: col }
    });
    tObj.anchor.set(ax || 0, 0);
    tObj.position.set(x, y);
    if (maxW && tObj.width > maxW) tObj.scale.x = maxW / tObj.width;
    root.addChild(tObj);
    return tObj;
  }
  function boxPixi(root) {
    var pixi = NEU.gfx.pixi, g = new pixi.Graphics();
    g.rect(0, 0, innerWidth, innerHeight).fill(PAL.bg);
    g.rect(AX - BORDER, AY - BORDER, AW + BORDER * 2, AH + BORDER * 2).fill(PAL.box);
    g.rect(AX, AY, AW, AH).fill(PAL.inner);
    root.addChild(g);
  }
  function drawCarriedPixi(root) {
    var pixi = NEU.gfx.pixi, x = BAX, y = AY - BORDER - 34;
    if (!carrying()) {
      if (emptyFx && performance.now() - emptyFx < 2200) {
        if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) NEU.glyph.drawPixi(root, 'battery', x, y + 3, PAL.dim);
        else bulletTextPixi(root, 'nothing on you to charge', x, y + 6, PAL.dim);
      }
      return;
    }
    var w: any = 74, h = 26, g = new pixi.Graphics();
    g.rect(x, y, w, h).fill('#1B1B24');
    g.rect(x, y, w, 2).fill(PAL.elec);
    g.rect(x + 12, y + 5, w - 24, h - 10).fill('#0B0B10');
    g.rect(x + 2, y + 4, 8, h - 8).rect(x + w - 10, y + 4, 8, h - 8).fill('#2A2A38');
    var iw = w - 28, ih = h - 14, ix = x + 14, iy = y + 7;
    g.rect(ix, iy, iw, ih).fill('#22222E');
    var half = (iw / 2) | 0, now = performance.now(), jit = 0;
    if (cellLostAt && now - cellLostAt < 400 && !reducedFx())
      jit = Math.round(Math.sin((now - cellLostAt) * 0.09) * 3);
    for (var i = 0; i < 2; i++) {
      var cur = i === stage() && charge < 100, sx = ix + i * half + (cur ? jit : 0);
      if (charge >= 50 * (i + 1)) {
        g.rect(sx, iy, half - 1, ih).fill(charge >= 100 ? PAL.full : PAL.elec);
      } else if (cur) {
        var cCol = cell < 0.34 ? PAL.blood : cell < 0.67 ? PAL.lilac : PAL.elecCore;
        var cw = ((half - 1) * cell) | 0;
        if (cw > 0) g.rect(sx, iy, cw, ih).fill(cCol);
        g.rect(sx, iy, half - 1, 2).fill({ color: cCol, alpha: 0.5 + 0.5 * Math.sin(t * Math.PI * 4) });
      }
      if (cur && jit) g.rect(sx + 0.5, iy + 0.5, half - 2, ih - 1).stroke({ color: PAL.blood, width: 1 });
      if (!i) g.rect(ix + half - 1, iy, 1, ih).fill(PAL.panel);
    }
    root.addChild(g);
    if (charge < 100 && NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) NEU.glyph.drawPixi(root, 'ground', x + w - 24, y + 2, PAL.ui);
    bulletTextPixi(root, charge + '%' + (charge < 100 && !(NEU.glyph && NEU.glyph.compact()) ? '  stay on the ground in the blue one' : ''),
                   x + w + 8, y + 5, PAL.ui, 0, Math.max(40, AW - w - 8));
  }
  function drawGrazePixi(root) {
    var pixi = NEU.gfx.pixi, x = BAX + BAW - 120, y = AY - BORDER - 34;
    if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) NEU.glyph.drawPixi(root, 'graze', x - 64, y + 1, PAL.ui);
    else bulletTextPixi(root, 'graze', x - 64, y + 4, PAL.ui);
    var g = new pixi.Graphics();
    g.rect(x, y + 7, 100, 12).fill(PAL.slot);
    if (meter > 0) {
      var mCol = meter >= 100 || (meter >= 80 && !reducedFx() && ((t / 0.25) | 0) % 2) ? PAL.full : PAL.meter;
      g.rect(x, y + 7, meter, 12).fill(mCol);
    }
    root.addChild(g);
    if (t - grazeFx < 0.3) bulletTextPixi(root, '+1', x + 104, y + 4, '#FFFFFF');
  }
  function drawBlasterPixi(root, bl) {
    sheet();
    var gfx = NEU.gfx, pixi = gfx.pixi, s = AY > 150 ? 2 : 1;
    var reach = (GB_H * s / 2) | 0, charging = bl.t < BL_CHARGE;
    var slide = charging && !(NEU.settings && NEU.settings.reduced) ? ((1 - bl.t / BL_CHARGE) * 24) | 0 : 0;
    var x, y, rot;
    if (bl.horiz) {
      x = bl.from === 'l' ? AX - BORDER - reach - slide : AX + AW + BORDER + reach + slide;
      y = bl.lane | 0; rot = bl.from === 'l' ? -Math.PI / 2 : Math.PI / 2;
    } else {
      x = bl.lane | 0; rot = bl.from === 't' ? 0 : Math.PI;
      y = bl.from === 't' ? AY - BORDER - reach - slide : AY + AH + BORDER + reach + slide;
    }
    var ec = bl.elec ? PAL.elec : PAL.blaster;
    var EL = NEU.engineLook;
    if (EL && EL.glow && !reducedFx() && dm.glowPixi) {
      var mx = bl.horiz ? (bl.from === 'l' ? AX : AX + AW) : bl.lane,
          my = bl.horiz ? bl.lane : (bl.from === 't' ? AY : AY + AH),
          gk = charging ? bl.t / BL_CHARGE * 0.5 : 1 - (bl.t - BL_CHARGE) / BL_FIRE;
      dm.glowPixi(root, mx, my, BL_HALF * (charging ? 1.4 : 2.4), ec, Math.max(0.05, gk * 0.6));
    }
    var g = new pixi.Graphics();
    if (charging) {
      var ta = bl.elec ? 0.45 : 0.3;
      if (bl.horiz) g.rect(AX, (bl.lane - 1) | 0, AW, 2).fill({ color: ec, alpha: ta });
      else          g.rect((bl.lane - 1) | 0, AY, 2, AH).fill({ color: ec, alpha: ta });
      var ga = teleAlpha(bl.t);
      if (ga > 0) {
        if (bl.horiz) g.rect(AX, (bl.lane - BL_HALF) | 0, AW, BL_HALF * 2).fill({ color: ec, alpha: ga });
        else          g.rect((bl.lane - BL_HALF) | 0, AY, BL_HALF * 2, AH).fill({ color: ec, alpha: ga });
        var ea = Math.min(1, ga * 2.5);
        if (bl.horiz) {
          g.rect(AX, (bl.lane - BL_HALF) | 0, AW, 2).rect(AX, (bl.lane + BL_HALF - 2) | 0, AW, 2).fill({ color: ec, alpha: ea });
        } else {
          g.rect((bl.lane - BL_HALF) | 0, AY, 2, AH).rect((bl.lane + BL_HALF - 2) | 0, AY, 2, AH).fill({ color: ec, alpha: ea });
        }
      }
      if (bl.elec && carrying() && charge < 100 && !bl.horiz) {
        var k = bl.t / BL_CHARGE, e = 1 - Math.pow(1 - k, 3), lane = bl.lane | 0, fl = AY + AH;
        var hw = (BL_HALF + (CELL.core[stage()] - BL_HALF) * e) | 0;
        g.rect(lane - hw - 2, fl - 10, 2, 10).rect(lane + hw, fl - 10, 2, 10).rect(lane - hw, fl - 2, hw * 2, 2)
         .fill({ color: PAL.elecCore, alpha: Math.min(1, 0.35 + teleAlpha(bl.t) * 2) });
      }
    } else {
      var f = 1 - (bl.t - BL_CHARGE) / BL_FIRE;
      var hh = (BL_HALF * f) | 0, core = Math.max(2, (hh / 1.5) | 0);
      if (hh > 0) {
        if (bl.horiz) g.rect(Math.min(x, AX), (bl.lane - hh) | 0, Math.max(x, AX + AW) - Math.min(x, AX), hh * 2).fill(ec);
        else          g.rect((bl.lane - hh) | 0, Math.min(y, AY), hh * 2, Math.max(y, AY + AH) - Math.min(y, AY)).fill(ec);
      }
      var cCol = bl.elec ? PAL.elecCore : PAL.blaster;
      if (bl.horiz) g.rect(AX, (bl.lane - core / 2) | 0, AW, core).fill(cCol);
      else          g.rect((bl.lane - core / 2) | 0, AY, core, AH).fill(cCol);
    }
    root.addChild(g);

    var img = bl.elec ? gbBlue : gb;
    if (img && (img.width || img.naturalWidth)) {
      var ft = bl.t - BL_CHARGE;
      var fr = charging ? 0 : ft < 0.12 ? 1 + ((ft / 0.04) | 0) : 4 + (((ft / 0.06) | 0) % 2);
      var texKey = 'bullet/gb/' + (bl.elec ? 'elec-' + gbTint : 'norm') + '/' + fr;
      var tex = gfx.texture(texKey, function () {
        var cv2 = document.createElement('canvas'); cv2.width = GB_W; cv2.height = GB_H;
        cv2.getContext('2d').drawImage(img, fr * GB_W, 0, GB_W, GB_H, 0, 0, GB_W, GB_H);
        return cv2;
      });
      tex.source.scaleMode = 'nearest';
      var bc = new pixi.Container();
      bc.position.set(x, y); bc.rotation = rot;
      var bsp = new pixi.Sprite(tex);
      bsp.position.set((-GB_W * s / 2) | 0, -reach);
      bsp.width = GB_W * s; bsp.height = GB_H * s;
      bc.addChild(bsp);
      root.addChild(bc);
    }
    if (bl.elec && dm.soul && dm.soul.stampPixi) dm.soul.stampPixi(root, BOLT, x, y, 3, '#FFF06A');
  }
  function drawWallTelegraphsPixi(root) {
    var pixi = NEU.gfx.pixi, keep = [];
    for (var i = 0; i < wallTelegraphs.length; i++) {
      var w: any = wallTelegraphs[i], left = WALL_TELE - (w.at - t);
      if (left < 0 || left >= WALL_TELE) continue;
      keep.push(w);
      var alpha = left < 0.15 ? 0.1 : left < 0.3 ? 0.18 : 0.28;
      var cw = (AW / WALL_CELLS) | 0, ch = (AH / WALL_CELLS) | 0;
      var g = new pixi.Graphics();
      for (var q = 0; q < WALL_CELLS; q++) {
        if (w.vertical) g.rect((AX + q * AW / WALL_CELLS) | 0, w.fromStart ? AY : AY + AH - 4, cw, 4);
        else g.rect(w.fromStart ? AX : AX + AW - 4, (AY + q * AH / WALL_CELLS) | 0, 4, ch);
      }
      g.fill({ color: PAL.dim, alpha: alpha });
      var gp = wallGap(w.vertical, w.gap), gs = Math.ceil(gp.step * gp.span);
      if (w.vertical) g.rect((AX + gp.from * gp.step) | 0, w.fromStart ? AY - 1 : AY + AH - 3, gs, 6);
      else g.rect(w.fromStart ? AX - 1 : AX + AW - 3, (AY + gp.from * gp.step) | 0, 6, gs);
      g.stroke({ color: PAL.bone, width: 2 });
      root.addChild(g);
    }
    wallTelegraphs = keep;
  }
  function drawGrazeSparksPixi(root) {
    var pixi = NEU.gfx.pixi, keep = [], g = new pixi.Graphics(), any = false;
    for (var i = 0; i < grazeSparks.length; i++) {
      var p = grazeSparks[i], age = t - p.at;
      if (age >= 0.28) continue;
      keep.push(p);
      g.rect((p.x + p.vx * age * 12) | 0, (p.y + p.vy * age * 12) | 0, 2, 2);
      any = true;
    }
    if (any) { g.fill(PAL.ui); root.addChild(g); }
    grazeSparks = keep;
  }
  function drawJuicePartsPixi(root, dt) {
    if (!NEU.juice || !NEU.juice.drawParts) return;
    var g = new NEU.gfx.pixi.Graphics(), stack = [], hasPath = false, cx = 0, cy = 0, cr = 0, any = false;
    var jctx: any = {
      globalAlpha: 1, fillStyle: '#FFFFFF', strokeStyle: '#FFFFFF', lineWidth: 1,
      save: function () { stack.push(jctx.globalAlpha); },
      restore: function () { if (stack.length) jctx.globalAlpha = stack.pop(); },
      beginPath: function () { hasPath = false; },
      arc: function (x, y, r) { cx = x; cy = y; cr = r; hasPath = true; },
      stroke: function () {
        if (hasPath && cr > 0 && jctx.globalAlpha > 0) {
          g.circle(cx, cy, cr).stroke({ color: jctx.strokeStyle, alpha: jctx.globalAlpha, width: jctx.lineWidth });
          any = true;
        }
        hasPath = false;
      },
      fillRect: function (x, y, w, h) {
        if (w && h && jctx.globalAlpha > 0) {
          g.rect(x, y, w, h).fill({ color: jctx.fillStyle, alpha: jctx.globalAlpha });
          any = true;
        }
      }
    };
    NEU.juice.drawParts(jctx, dt);
    if (any) root.addChild(g);
  }
  function drawPixi() {
    var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('bullet');
    var w: any = innerWidth, h = innerHeight;
    if (bulletLayer && bulletLayer.parent) bulletLayer.parent.removeChild(bulletLayer);
    stage.removeChildren().forEach(function (ch) { ch.destroy({ children: true }); });
    if (bulletLayerParent !== stage) {
      bulletLayerParent = stage;
      bulletLayer = new pixi.Container();
    }

    var shakeRoot = new pixi.Container();
    stage.addChild(shakeRoot);
    var sm = new DOMMatrix();
    var shakeShim = {
      save: function () {},
      translate: function (x, y) { sm.translateSelf(x, y); },
      rotate: function (a) { sm.rotateSelf(a * 180 / Math.PI); },
      restore: function () {}
    };
    var shook = NEU.juice ? NEU.juice.begin(shakeShim, w, h) : false;
    if (shook) shakeRoot.setFromMatrix(new pixi.Matrix(sm.a, sm.b, sm.c, sm.d, sm.e, sm.f));

    boxPixi(shakeRoot);
    drawWallTelegraphsPixi(shakeRoot);
    if (phase && phase === table().length && t - phaseAt < 1.5) {
      var wg = new pixi.Graphics();
      wg.rect(BAX + BAW * 0.06 - 1, AY, 2, AH).rect(BAX + BAW * 0.94 - 1, AY, 2, AH)
        .fill({ color: PAL.box, alpha: 0.35 });
      shakeRoot.addChild(wg);
    }

    for (var q = 0; q < blasters.length; q++) drawBlasterPixi(shakeRoot, blasters[q]);
    if (NEU.juice) drawJuicePartsPixi(shakeRoot, 1 / 60);
    drawGrazeSparksPixi(shakeRoot);

    var boxClip = new pixi.Container();
    var boxMask = new pixi.Graphics().rect(AX, AY, AW, AH).fill(0xffffff);
    boxClip.addChild(boxMask);
    boxClip.mask = boxMask;
    shakeRoot.addChild(boxClip);

    var floor = AY + AH;
    if (bones.length) {
      var bng = new pixi.Graphics();
      for (var n = 0; n < bones.length; n++) {
        var bo = bones[n], bx = bo.x | 0;
        bng.rect(bx - 3, floor - bo.h, 6, bo.h).rect(bx - 5, floor - bo.h, 10, 4);
      }
      bng.fill(PAL.bone);
      boxClip.addChild(bng);
    }
    if (aims.length) {
      var agG = new pixi.Graphics(), hasAim = false;
      for (var ax = 0; ax < aims.length; ax++) {
        var ag = aims[ax], u = (t - ag.t0) / AIM_TELE;
        var al = Math.max(0, Math.min(u / 0.08, 1, 1 - (u - 0.27) / 0.48));
        if (al <= 0) continue;
        var L = 60 + 140 * Math.min(1, u * 4);
        for (var r = 0; r < ag.cnt; r++) {
          var ro = (r - (ag.cnt - 1) / 2) * 0.17, ra = ag.base + ro;
          agG.moveTo(ag.sx, ag.sy).lineTo(ag.sx + Math.cos(ra) * L, ag.sy + Math.sin(ra) * L)
             .stroke({ color: PAL.ui, alpha: al * 0.5, width: 2 });
          hasAim = true;
        }
      }
      if (hasAim) boxClip.addChild(agG);
    }
    drawTelegraphsPixi(boxClip);

    bulletDraw.length = 0;
    for (var i = 0; i < bullets.length; i++) bulletDraw.push(bullets[i]);
    bulletDraw.sort(bulletZ);
    if (dm.syncPool) dm.syncPool(bulletLayer, bulletDraw);
    boxClip.addChild(bulletLayer);

    marks = marks.filter(function (m) { return t - m.t0 < 0.35; });
    if (marks.length) {
      var mkC = new pixi.Container();
      var mkMask = new pixi.Graphics()
        .rect(AX - BORDER, AY - BORDER, AW + BORDER * 2, AH + BORDER * 2).fill(0xffffff)
        .rect(AX, AY, AW, AH).cut();
      mkC.addChild(mkMask);
      mkC.mask = mkMask;
      var mkg = new pixi.Graphics();
      for (var k = 0; k < marks.length; k++) mkg.circle(marks[k].x, marks[k].y, 3);
      mkg.stroke({ color: PAL.box, width: 2 });
      mkC.addChild(mkg);
      shakeRoot.addChild(mkC);
    }

    if (dm.drawFXPixi) dm.drawFXPixi(shakeRoot, F, inv * iScale);
    if (t - pulseAt < 0.3) {
      var pk = (t - pulseAt) / 0.3;
      shakeRoot.addChild(new pixi.Graphics()
        .circle(F.x, F.y, 12 + (PULSE_R - 12) * (1 - Math.pow(1 - pk, 3)))
        .stroke({ color: PAL.meter, alpha: 1 - pk, width: 3 }));
    }
    if (carrying() && cell > 0 && charge < 100) {
      var cg = new pixi.Graphics();
      cg.moveTo(F.x, F.y - 9).arc(F.x, F.y, 9, -Math.PI / 2, -Math.PI / 2 + cell * Math.PI * 2)
        .stroke({ color: PAL.elec, alpha: 0.85, width: 2 });
      shakeRoot.addChild(cg);
    }
    if (phase && t - phaseAt < TELE + 0.6) {
      bulletTextPixi(shakeRoot, table()[phase - 1].line, AX + 16, AY + 16, '#FFFFFF', 0, AW - 32);
    }
    if (phase && t - transitionAt < LULL) {
      bulletTextPixi(shakeRoot, (NEU.glyph && NEU.glyph.compact() ? '' : 'PHASE ') + phase, AX + AW / 2, AY - BORDER - 24, PAL.ui, 0.5);
    }
    if (won && outroF > 0 && !reducedFx()) {
      var wk = 1 - outroF / 54;
      shakeRoot.addChild(new pixi.Graphics()
        .circle(F.x, F.y, 10 + (AW / 2) * (1 - Math.pow(1 - wk, 3)))
        .stroke({ color: PAL.full, alpha: 1 - wk, width: 4 }));
    }

    if (NEU.juice) {
      NEU.juice.end(shakeShim, shook);
      NEU.juice.overlay(ctx, w, h);
    }

    if (dm.hudPixi) dm.hudPixi(stage, F, {
      w: w, h: h, AY: AY, AH: AH,
      name: endless ? t.toFixed(1) + 's, endless' : span() + 's',
      hp: endless ? 1 - ramp() / 2.4 : span() - t,
      max: endless ? 1 : span(),
      ticks: endless ? null : table().slice(1).map(function (p) { return 1 - p.at / span(); }),
      php: hp, pmax: maxHP, phase: phase, rage: 0, rageOn: false
    });
    drawCarriedPixi(stage);
    drawGrazePixi(stage);

    if (chargeFx && performance.now() - chargeFx < 1600) {
      var e2 = (performance.now() - chargeFx) / 1600;
      var bw2 = 210, bh2 = 96;
      var bx2 = ((w - bw2) / 2) | 0, by2 = ((h - bh2) / 2) | 0;
      var cc = new pixi.Container();
      cc.alpha = e2 > 0.8 ? (1 - e2) / 0.2 : 1;
      var chg = new pixi.Graphics();
      chg.rect(bx2 - 10, by2 - 10, bw2 + 20, bh2 + 46).fill(PAL.void_);
      chg.rect(bx2 - 10, by2 - 10, bw2 + 20, 3).rect(bx2 - 10, by2 + bh2 + 33, bw2 + 20, 3).fill(PAL.elec);
      chg.rect(bx2, by2, bw2, bh2).fill(PAL.slot);
      var cw2 = ((bw2 - 12) * (charge / 100) * Math.min(1, e2 * 3)) | 0;
      if (cw2 > 0) chg.rect(bx2 + 6, by2 + 6, cw2, bh2 - 12).fill(PAL.elec);
      cc.addChild(chg);
      bulletTextPixi(cc, (NEU.glyph && NEU.glyph.compact() ? '' : 'CHARGING  ') + charge + '%', w / 2, by2 + bh2 + 12, PAL.ui, 0.5);
      stage.addChild(cc);
    }

    gfx.present('bullet', cv);
  }

  /* ── start / finish ───────────────────────────────────────────────*/
  /* a pending death animation is cancelled by restarting */
  function begin() {
    dying = 0; won = false; chargeWon = false; cheat = '';
    outroF = 0;
    if (NEU.diff) NEU.diff.begin();
    maxHP = NEU.diff ? NEU.diff.fpick([6, 5, 3, 3, 2, 2, 1]) : 3;
    iScale = NEU.diff ? NEU.diff.f('iframes') : 1;
    t = 0; hp = maxHP; inv = 0;
    announce('HP ' + hp + '/' + maxHP);
    beatAt = -Infinity;
    F = dm.fight(0, 0);
    layout();
    F.x = AX + AW / 2; F.y = AY + AH - 60;
    bullets = []; blasters = []; bones = []; aims = []; wallTelegraphs = []; grazeSparks = [];
    meter = 0; lastGz = -9; grazeFx = -9; pulseAt = -9; marks = []; telegraphs = [];
    cell = 0; cellLostAt = 0;
    var seed = attempt++;
    plan = variant ? buildPlan(seed) : null;
    if (variant) for (var i = 0; i < plan.events.length; i++) {
      var ev = plan.events[i], e = ev.e;
      ev.releaseAt = planReleaseAt(ev.t);
      if (e.kind === 'ring') prepareTelegraph(e, ev.releaseAt);
      else if (e.kind === 'bone') {
        var left = typeof e.previewSide === 'boolean' ? e.previewSide : e.ang === 0;
        prepareTelegraph(e, ev.releaseAt, left);
        e.previewSide = !left;
      } else if (e.kind === 'spiral') {
        var angle = (typeof e.previewAngle === 'number' ? e.previewAngle : e.ang) + (e.spin || 0.42);
        prepareTelegraph(e, ev.releaseAt, null, angle);
        e.previewAngle = angle;
      }
    }
    planRng = variant ? rng(seed) : null;
    qi = 0;
    PAL = variant ? PAL_III : PAL_II;
    enterPhase(1);
    keys = {};
    sheet();
    running = true; last = performance.now();
    if (msg) msg.hidden = true;
    hidePop();
    draw();
    if (!NEU.kernel) requestAnimationFrame(step);
    if (NEU.kernel) NEU.kernel.push('bullet');
  }

  /* ── death ────────────────────────────────────────────────────────
     Undertale holds the cracked soul for a beat before it goes. */
  function startDeath() {
    running = false;                 // stops the main loop's next frame
    announce('ouch. the soul broke.');
    dying = performance.now();
    /* VIP-12: wipe every hostile bullet the instant the soul breaks. The
       next begin() re-enters phase 1, which grants the ~2 s i-frame window. */
    bullets = []; blasters = []; bones = []; aims = []; wallTelegraphs = [];
    marks = []; telegraphs = [];
    dm.resetDeath();
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    requestAnimationFrame(deathStep);
  }

  function deathStep(now) {
    /* A stale frame from a run the player already left must never reach
       finish() — it would kill the fresh run behind it. */
    if (!dying || wrap.hidden) return;
    var ms = now - dying;
    if (NEU.gfx && NEU.gfx.on('bullet')) {
      var gfx = NEU.gfx, stage = gfx.root('bullet');
      if (bulletLayer && bulletLayer.parent) bulletLayer.parent.removeChild(bulletLayer);
      stage.removeChildren().forEach(function (ch) { ch.destroy({ children: true }); });
      boxPixi(stage);
      var alivePixi = dm.deathPixi ? dm.deathPixi(stage, F.x, F.y, ms, F.mode === 'blue' ? '#3C6BFF' : PAL.soul) : (ms <= 1700);
      gfx.present('bullet', cv);
      if (!alivePixi) { dying = 0; finish(false, true); return; }
      requestAnimationFrame(deathStep);
      return;
    }
    box();
    if (!dm.death(ctx, F.x, F.y, ms, F.mode === 'blue' ? '#3C6BFF' : PAL.soul)) { dying = 0; finish(false, true); return; }
    requestAnimationFrame(deathStep);
  }

  function finish(good, quiet?) {
    running = false; won = good;
    var charged = good && chargeWon;
    if (good && (!endless || charged) && NEU.juice) {
      var every = Math.ceil(bullets.length / 40) || 1, i, b;
      for (i = 0; i < bullets.length; i += every) {
        b = bullets[i];
        NEU.juice.burst(b.x, b.y, 2, b.c, 60);
      }
    }
    if (good && (!endless || charged) && NEU.juice) {
      bullets = []; blasters = []; bones = []; aims = [];
      NEU.juice.hit('large', { colour: PAL.full }); NEU.juice.burst(F.x, F.y, 22, PAL.soul, 150);
      outroF = 54; requestAnimationFrame(outro);
    }
    if (!quiet) draw();
    /* The timer only exists in the bounded runs: the win shows the clock
       survived, the death what was left of it. */
    if (!endless) showPop(good, good ? span() : Math.max(0, span() - t));

    if (endless && !charged) {
      /* No win out here: the number is how long you lasted. */
      var secs = Math.round(t * 10) / 10;
      var prev = NEU.save ? NEU.save.best('twenty') : 0;
      var pb = secs > prev;
      if (NEU.save) NEU.save.best('twenty', secs);
      if (msg) {
        msg.hidden = false;
        msg.innerHTML = '<b>' + secs.toFixed(1) + 's</b><br>' +
          (pb ? 'a new best.' : 'best ' + prev.toFixed(1) + 's') +
          '<br><small>enter to go again &middot; esc to leave</small>';
      }
      announce(secs.toFixed(1) + ' seconds. ' +
               (pb ? 'a new best.' : 'best ' + prev.toFixed(1) + ' seconds.'));
      return;
    }

    if (msg) {
      msg.hidden = false;
      if (charged) {
        msg.innerHTML = '<b>console charged.</b><br>the battery is full.<br><small>esc to leave</small>';
      } else {
        msg.innerHTML = good
          ? '<b>you made it.</b><br>' + durationText() + '. take the dog food?<br><small>esc to leave</small>'
          : '<b>ouch.</b><br>enter to try again &middot; esc to leave';
      }
    }
    if (charged) {
      announce('console charged. the battery is full.');
    } else if (good) {
      announce('you made it. ' + durationText() + '. take the dog food?');
      if (NEU.quest) NEU.quest.mark('survive');
      if (NEU.grantDogFood) NEU.grantDogFood();
    }
  }

  /* ── input ────────────────────────────────────────────────────────*/
  addEventListener('keydown', function (e) {
    if (wrap.hidden || NEU.activeMinigame !== 'bullet') return;
    if (e.key === 'Escape') {
      if (NEU.engine && NEU.engine.confirmExit) {
        NEU.engine.confirmExit('Bullet Hell', close);
      } else { close(); }
      return;
    }
    if (!running && (e.key === 'Enter' || e.key === 'z' || e.key === 'Z')) {
      /* This fights SC's death screen for the Enter key: her handler
         owns the key while her fight is up, and the room's restart
         must not hear the retry meant for her. */
      if (NEU.activeMinigame !== 'bullet') return;
      e.preventDefault(); e.stopPropagation();
      begin(); return;
    }

    if (running && dm.key(F, e)) { e.preventDefault(); return; }
    var n = dm.keyName(e);
    if (n) { keys[n] = true; e.preventDefault(); }

    /* the code. buffered rather than matched per-key so it survives
       being typed while you are also dodging with the other hand. */
    if (running && /^[0-9]$/.test(e.key)) {
      cheat = (cheat + e.key).slice(-5);
      if (cheat === '69420') { t = span(); }
    }
  });
  addEventListener('keyup', function (e) {
    if (wrap.hidden) return;
    var n = dm.keyName(e);
    if (n) keys[n] = false;
  });
  /* A key let go outside the tab never sends keyup, so a Shift released
     there would leave the soul slow. Losing focus drops every held key. */
  addEventListener('blur', function () { keys = {}; });

  /* The win's shatter: the particles and shake decay, then it stops. */
  function outro() {
    if (running || !won || wrap.hidden || outroF <= 0) return;
    outroF--; draw();
    requestAnimationFrame(outro);
  }

  /* ── endless ──────────────────────────────────────────────────────
     Launched from the console's library it has no cap: the phases loop,
     the ramp keeps climbing past 1.0, there is no win state, and the
     score is how long you lasted. Same module, one flag. */
  var endless = false;
  function open(opts) {
    if (NEU.settings && NEU.settings.warnFlash) NEU.settings.warnFlash();
    if (running) return;                 /* already mid-run — never stack a second loop */
    /* The library launches endless. With no option the room asks the
       quest: once the console's step is done this is the in-console run,
       and it runs until you exit manually — no twenty-second cap. */
    endless = !!(opts && opts.endless) || (opts === undefined && !!(NEU.quest && NEU.quest.has && NEU.quest.has('console')));
    /* Act III passes { variant: true } for the bounded room. */
    variant = !endless && (opts && 'variant' in opts ? !!opts.variant
                                                    : !!(NEU.quest && NEU.quest.has && NEU.quest.has('console')));
    if (duration) duration.textContent = span();
    NEU.activeMinigame = 'bullet';
    wrap.hidden = false;
    document.body.classList.add('is-playing');
    if (NEU.quest) NEU.quest.lock(true);
    begin();
  }
  function close() {
    running = false;
    if (bulletLayer) { bulletLayer.destroy({ children: true }); bulletLayer = null; bulletLayerParent = null; }
    if (NEU.gfx) NEU.gfx.release('bullet');
    if (NEU.kernel && NEU.kernel.current() === 'bullet') NEU.kernel.pop();
    wrap.hidden = true;
    hidePop();
    document.body.classList.remove('is-playing');
    if (NEU.quest) NEU.quest.lock(false);
    /* You came in here to charge the console; tell the dock on the way out. */
    if (NEU.tvState) NEU.tvState();
    NEU.activeMinigame = null;
  }

  /* Step In: the door panel slides away (420ms, as sans.js closePanel), then
     the room opens. open({}) keeps the default variant. */
  var door = document.getElementById('panel');
  var doorT = 0;
  var startBtn = document.getElementById('bhStart');
  if (startBtn) startBtn.addEventListener('click', function () {
    /* Sans's box would sit over the bottom of the room: clear it first. */
    if (NEU.talk && NEU.talk.close) NEU.talk.close();
    if (door) {
      door.classList.remove('is-open');
      clearTimeout(doorT);
      doorT = setTimeout(function () { door.hidden = true; open({}); },
        NEU.motion && NEU.motion.reduced && NEU.motion.reduced() ? 0 : 420);
    } else {
      open({});
    }
  });
  if (NEU.kernel) NEU.kernel.register('bullet', {
    tick: function (dt) { if (running) step(performance.now()); },
    open: open, close: close,
    running: function () { return running; },
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'bullet' ? NEU.gfx.snapshot() : cv; }
  });

  NEU.bullet = { open: open, close: close, get endless() { return endless; }, get running() { return running; },
                 get won() { return won; }, get phase() { return phase; }, get soul() { return F; },
                 get inv() { return inv * iScale; }, hit: function () { return hitPlayer(0, 0); },
                 get variant() { return variant; }, get plan() { return plan; }, get meter() { return meter; }, get hp() { return hp; },
                 get phases() { return PHASES; }, get bullets() { return bullets; },
                 get aims() { return aims; },
                 get box() { return { AX: AX, AY: AY, AW: AW, AH: AH, BAW: BAW }; }, get telegraphs() { return telegraphs; }, get marks() { return marks; },
                 get attacks() { return { bullets: bullets.length, bones: bones.length, aims: aims.length, blasters: blasters.length, blasterAge: blasters.length ? blasters[0].t : -1, walls: wallTelegraphs.length, wallAt: wallTelegraphs.length ? wallTelegraphs[0].at : -1 }; }, get t() { return t; },
                 buildPlan: buildPlan, teleAlpha: teleAlpha, chargeTime: BL_CHARGE, cellCfg: CELL, coreGain: coreGain, sparkCols: sparkCols, get cell() { return cell; }, get pal() { return PAL; },
                 set t(v) { t = +v || 0; } };   /* dev/screenshots: jump the clock */
})();
