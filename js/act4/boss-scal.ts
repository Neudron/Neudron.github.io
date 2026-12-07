/* boss-scal.js — Supreme Witch, Calamitas.
   ───────────────────────────────────────────────────────────────────
   The body, the soul, the HP and the drawing. HER ATTACKS are in
   js/act4/scal-attacks.js.

   Attack patterns ported from InfernumMode (InfernumTeam, @399342f, MIT).

   She runs Infernum's attack machine: phase gates at 75%, 45% and 25% HP,
   each with a transition (a shadow demon, the brothers, the seekers); a
   quiet opening with the Sepulcher; and five desperation substates at the
   end. Every attack is one function there, citing the Infernum file and
   line it ports. The density, cadence and aim are the source's; only the
   units are converted to this arena.

   WHAT MAKES IT FUN HERE:
   1. YOU ALREADY KNOW HOW TO PLAY. Same soul, the dash, the shift-to-focus.
   2. SHE IS INVULNERABLE AT PREDICTABLE TIMES, AND SAYS SO. Transitions,
      specials and the desperation phase all say so before they start.
   3. EIGHT HP, ONE PER HIT. Dash i-frames get the soul out of a wall; a
      fight takes several attempts, and each one teaches a new pattern.   */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  /* The live page loads core/boss.js; a lone-file harness keeps the old
     identity behaviour, so recorded Medium traces do not move. */
  var ident = function (n) { return n; };
  var B = NEU.boss || { open: function (n) { return n; }, close: function () {},
    hp: ident, hit: ident, iframes: ident, healCd: ident,
    heals: function () { return true; } };
  function kn(d) { return NEU.keys ? NEU.keys.label(d) : d; }

  /* THE tuning table. scal-attacks.js (loaded first) reads NEU.scal.TUNE at
     call time for the gaps, the phase transition and the ceiling veil. anim: fps per sprite
     band; intro: s; phaseF, gap, gapBig: 60 Hz frames. */
  var TUNE = {
    anim: { idle: 8, idle_fast: 10, charge_telegraph: 12, charging: 20, charge_recovery: 12,
            casting: 14, gigablast: 14, gigablast_p2: 14, hellblast: 14, hellblast_p2: 14 },
    intro: 1.6, phaseF: 75, gap: 52, gapBig: 150,
    /* B2 art knobs (owner retunes here): the desperation fog laid over the arena,
       its edge cap, and the gravity ceiling's veil (it was 0.78) */
    fogArena: 0.55, fogArenaMax: 0.60, ceilVeil: 0.45
  };

  var wrap = document.getElementById('bh');          // reuses the room's canvas
  var cv: any   = document.getElementById('bhCanvas');
  if (!wrap || !cv) { NEU.scal = { open: function () {}, TUNE: TUNE }; return; }
  var ctx = cv.getContext ? cv.getContext('2d') : null;
  if (!ctx) { NEU.scal = { open: function () {}, TUNE: TUNE }; return; }
  var msg = document.getElementById('bhMsg');

  var dm = NEU.danmaku || {};
  var COL = { bone: '#EDE7DE', soul: '#E23B55', dim: '#8A8598', void_: '#0C0306',
              brim: '#FF4A2A', brimHi: '#FFC46A', dark: '#8C2F4A' };

  var PLAYER_R = (dm.soul && dm.soul.R) || 6, IFRAMES = dm.IFRAMES || 1.1;
  var MAXHP = 8;

  var HB = {
    dart:      (NEU.hitRadius && NEU.hitRadius('dart', 0.85))      || 4,
    hellblast: (NEU.hitRadius && NEU.hitRadius('hellblast', 0.85)) || 5,
    fireblast: (NEU.hitRadius && NEU.hitRadius('fireblast', 0.85)) || 8,
    gigablast: (NEU.hitRadius && NEU.hitRadius('gigablast', 0.85)) || 12,
    broReach:  (NEU.hitRadius && NEU.hitRadius('cataclysm', 1))    || 28
  };



  var running = false, last = 0, t = 0, lastDt = 1 / 60;
  var px = 0, py = 0, keys: any = {}, hp = MAXHP, inv = 0;
  var assisting = false, assistSet = { left: false, right: false, up: false, down: false };
  /* Assistant-owned directions last one frame only. Dropping them before the
     guard keeps the guard reading real player keys, so the planner re-fires. */
  function dropAssistKeys() {
    if (assistSet.left) keys.left = false;
    if (assistSet.right) keys.right = false;
    if (assistSet.up) keys.up = false;
    if (assistSet.down) keys.down = false;
    assistSet.left = assistSet.right = assistSet.up = assistSet.down = false;
  }
  var rage = 0, tp = 0, shieldT = 0;
  var rageMode = 0, rageModeT = 0;
  var stripOpen = false, stripSel = 0, healCd = 0, healToast = 0, healsOn = true;
  var meleeCd = 0, grazeAt = -9;
  var STRIP_SCALE = 0.2, MELEE_DMG = 6, MELEE_R = 56, FIRE_DMG = 4;
  var MINI_N = 4, MINI_DMG = 1, MINI_SPEED = 160, MINI_LIFE = 1.2;
  /* BRIMSTONE laser: charge, fire, ticks of BEAM_TICK (10 x 7 = 70) */
  var BEAM_CHARGE = 0.25, BEAM_FIRE = 0.95, BEAM_TICKS = 10, BEAM_TICK = 7;
  var BEAM_TURN = 2, BEAM_LEN = 900;
  var MELEE_CD = 0.3, FIRE_CD = 1.2, FIRE_HOLD = 0.45, HEAL_CD = 30;
  /* TP, Deltarune's numbers (maps/tp.md). The wiki's scale is 0..250
     and reads as 0..100 %; tp here is 0..1. Each bullet grazed gives
     GRAZE_PTS once on first entry, then GRAZE_PTS per second while it
     stays in range (the wiki's points/30 per frame at its 30 fps). The
     points value is not on the wiki, so 8/250 (3.2 %) is ours [D]. */
  var TP_UNIT = 1 / 250, GRAZE_PTS = 8 * TP_UNIT, GRAZE_PAD = 8;
  /* The shared fight feel (core/danmaku.js): dash, adrenaline, damage
     numbers, the HUD. Her rage and tp stay her own; the HUD shows them. */
  var F = dm.fight(0, 0);
  /* What the meters DRAW. A bar that snaps to its value reads as a
     counter; one that sweeps toward it reads as charging, which is the
     whole point of RipperUI's presentation. */
  var rageShown = 0, tpShown = 0;
  /* Body grazes (worm and seeker darts) have no bullet record to hold
     a first-graze flag, so they latch here and moveBullets' single
     end-of-frame pass pays them the continued trickle. */
  var grazedByBody = false;
  /* the soul's velocity (screen px/s), measured each frame: the attacks lead
     their aim by it (NEU.scalAtk predict()) */
  var pvx = 0, pvy = 0;
  var AX = 0, AY = 0, AW = 0, AH = 0;
  var bullets = [], phase = 1;
  /* test hook: NEU.scal.hold freezes the frame loop for a manual simulate() */
  var held = false, shotsFired = 0;
  /* test hook: NEU.scal.invincible(true) makes the soul untouchable */
  var god = false;
  var bossHP = 1, bossMax = 1, invuln = false;
  var mode = 'intro';        // intro | fight | wall | brothers | break | dead | won
  var hearts = [], sep = null, bros = [];
  /* scal-worm.js delegation flag: true between open()'s init and
     close()'s reset, so init runs once per fight, not once per frame. */
  var scalWormReady = false;
  /* scal-seekers.js delegation flag — same once-per-fight contract as
     scalWormReady: init in open(), reset here-in-close(). */
  var seekersReady = false;
  /* The player's own homing shots (V5 phase 2). Deliberately NOT
     `bullets` — NEU.scal.bullets feeds the test dodge AI, and mixing
     friendly fire into it would teach the bot to dodge its own gun. */
  var myShots = [], charging = false, chargeF = 0, shotCd = 0, myBeam = null;
  var line = '', lineT = 0;
  var bx = 0, by = 0;        // her position
  var dying = 0;
  var showHitboxes = false;  // F3 toggle
  /* Attack timers outlive the attack that scheduled them — a gigablast
     that is mid-spread when she phases out would keep dropping bullets
     into the wall interlude. Track them so a phase transition can kill
     the stragglers. */
  var sched = [];
  function later(fn, ms) { var id = setTimeout(fn, ms); sched.push(id); return id; }
  function clearSched() {
    for (var i = 0; i < sched.length; i++) clearTimeout(sched[i]);
    sched = [];
  }

  /* ── her voice ──────────────────────────────────────────────────
     Six real Calamity .ogg files, one per attack family. The pooled
     pattern from sans.js: four copies of the SAME file, because one
     element cuts itself off and different files read as a flam.
     Pools are built in open() so the first attack never waits. */
  var SFX = null, sfxI = 0;
  function preloadSfx() {
    SFX = {};
    var names = ['hellblast', 'fireblast', 'fireblast-hit', 'giga', 'giga-hit', 'maelstrom'];
    /* integrated LUFS per file (ffmpeg ebur128, 2026-11-03); each clip is
       trimmed to TARGET so the voice sits at one loudness */
    var LUFS = { hellblast: -21.4, fireblast: -22.2, 'fireblast-hit': -18.0,
                 giga: -18.7, 'giga-hit': -16.8, maelstrom: -18.7 }, TARGET = -19;
    for (var n = 0; n < names.length; n++) {
      var pool = [];
      try {
        for (var i = 0; i < 4; i++) {
          var a = new Audio('audio/act4/' + names[n] + '.ogg');
          a.preload = 'auto';
          a.volume = Math.min(1, 0.5 * Math.pow(10, (TARGET - LUFS[names[n]]) / 20));
          pool.push(a);
        }
      } catch (e) { pool = []; }
      SFX[names[n]] = pool;
    }
  }
  function sfxPlay(name) {
    var pool = SFX && SFX[name];
    if (!pool || !pool.length) return;
    if (NEU.settings && NEU.settings.muted) return;       /* the Sound switch */
    var a = pool[sfxI++ % pool.length];
    try {
      a.currentTime = 0;
      /* the same scatter sans.js gives its text blips: a voice played
         at one fixed pitch every time reads as a recording, and the
         four pooled copies would otherwise sound like one clip */
      a.playbackRate = 1 + (Math.random() * 0.1 - 0.05);
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  function say(s) {
    line = s; lineT = performance.now();
    var status = document.getElementById('scalTell');
    if (status) status.textContent = s || '';
  }

  /* ── the look (W3c) ─────────────────────────────────────────────
     Infernum dresses this fight in a dark-red void with brimstone cinders
     drifting up, every projectile on an additive bloom, and a red flash
     on each phase change. All of it is drawn here, under the HUD. */
  function rm() { return !!(NEU.juice && NEU.juice.reduced); }
  /* A bullet's look: its own `look`, else its tag. spin is how the
     source's PreDraw turns the art: +PI/2 for art that points up, 0 for
     art that points right, null for art that never turns. */
  var LOOK: any = {
    arrow: { key: 'scalArrow', sc: 0.6, spin: Math.PI / 2, glow: '#FF2A1A' },
    flame: { key: 'scalFlame', sc: 0.5, spin: null, glow: '#FF4A8A' },
    demon: { key: 'scalDemon', sc: 0.6, spin: 0, glow: '#FF3A2A' },
    soul:  { key: 'scalSoul',  sc: 0.5, spin: 0, glow: '#D0203A' },
    fist:  { key: 'cataclysmFist', sc: 0.3, spin: 0, glow: '#FF3AA0' },
    slash: { key: 'catastropheSlash', sc: 0.25, spin: 0, glow: '#9A86FF' }
  };
  var embers = [];
  function seedEmbers() {
    embers = [];
    for (var i = 0; i < 40; i++)
      embers.push({ x: Math.random(), y: Math.random(), s: 1 + (i % 3), v: 0.03 + Math.random() * 0.05, ph: Math.random() * 6 });
  }
  seedEmbers();
  function driftEmbers(dt) {
    if (rm()) return;
    for (var i = 0; i < embers.length; i++) {
      var e = embers[i];
      e.y -= e.v * dt; e.ph += dt;
      if (e.y < -0.02) { e.y = 1.02; e.x = Math.random(); }
    }
  }
  /* DemonicExplosion: an eight-frame SuicideBomberDemonExplosion and a
     bloom, wherever a ring of darts bursts */
  var booms = [];
  function boom(x, y) {
    if (booms.length >= 24) booms.shift();
    booms.push({ x: x, y: y, t: 0 });
  }
  /* the phase flash: one per gate, never closer than 0.34 s (3 Hz), and
     a fifth as bright under reduced motion or the no-flash setting */
  var flashAt = -9, FLASH_LEN = 0.15;
  function phaseFlash() { if (t - flashAt >= 0.34) flashAt = t; }
  function flashAlpha() {
    var a = t - flashAt;
    if (a < 0 || a >= FLASH_LEN) return 0;
    var peak = (NEU.juice && NEU.juice.noFlash) ? 0.2 : 0.35;
    return peak * (1 - a / FLASH_LEN);
  }

  /* ── the look, track V (2026-10-28) ────────────────────────────────
     Calamity's bar: additive glows stacked on cached sprites (dm.glow),
     afterimages, shake through juice, colour flashes never past 3 Hz.
     Reduced motion keeps every telegraph and drops the motion: no view
     split, no storm drift, no shake (juice gates that). */
  /* the brothers: drawn BRO_H tall from their real sheets */
  var BRO_H = 168;
  var BRO_NAME = { slash: 'Supreme Catastrophe', fist: 'Supreme Cataclysm' };
  var BRO_COL = { fist:  { aura: '#FF2A8A', hot: '#FFB0E0', bar: '#FF4AA0', ink: '#FFC8E8' },
                  slash: { aura: '#7A5CFF', hot: '#C8D4FF', bar: '#9A86FF', ink: '#D8D0FF' } };
  function broW(kind) {
    var sh = NEU.sheets && NEU.sheets[kind === 'fist' ? 'cataclysm' : 'catastrophe'];
    return sh ? Math.round(sh.fw * BRO_H / sh.fh) : BRO_H;
  }
  /* Where a brother stands against a wall: half his drawn width in, so
     the sprite never hangs past the arena edge (or under the TP meter).
     On a narrow screen the 8 px breathing room gives way first, and the
     half-width is the floor: a sprite wider than the arena overlaps, it
     does not hang out. */
  function broX(kind, side) {
    var half = broW(kind) / 2;
    var inset = Math.max(half, Math.min(half + 8, AW / 2));
    return side < 0 ? AX + inset : AX + AW - inset;
  }
  /* The next volley, read off the same clock brothersTick fires on, so
     the wind-up pose is a true telegraph of what comes. */
  function broNext() {
    if (mode !== 'brothers' || !bros.length || broT > 0.45) return null;
    var k = 1 - Math.max(0, broT) / 0.45, nx = broStep + 1, out = [];
    if (bros.length === 2 && nx % 3 === 0) {
      for (var i = 0; i < 2; i++) out.push({ b: bros[i], pat: bros[i].kind === 'fist' ? 'rocket' : 'crescent', k: k });
    } else {
      var b = bros[nx % bros.length];
      out.push({ b: b, pat: BRO_PATS[b.kind][b.n % 3], k: k });
    }
    return out;
  }
  function drawBro(br, pose) {
    var c = BRO_COL[br.kind], rot = Math.atan2(py - br.y, px - br.x), k = pose ? pose.k : 0;
    var bw = broW(br.kind), still = rm();
    /* the trail: where he was over the last few frames (dashes smear) */
    br.vt = br.vt || [];
    br.vt.push({ x: br.x, y: br.y });
    if (br.vt.length > 7) br.vt.shift();
    var lift = pose && pose.pat === 'pound' ? -14 * k : 0;
    var aura = 0.4 + 0.15 * (still ? 0 : Math.sin(t * 3 + br.side)) + 0.4 * k + (br.enraged ? 0.2 : 0);
    if (dm.glow) {
      dm.glow(ctx, br.x, br.y + lift, 120, c.aura, Math.min(1, aura));
      dm.glow(ctx, br.x, br.y + lift, 60, c.hot, 0.25 + 0.4 * k);
    }
    var bKey = br.kind === 'fist' ? 'cataclysm' : 'catastrophe';
    var bSh = NEU.sheets && NEU.sheets[bKey];
    var bSc = bSh ? BRO_H / bSh.fh : 1;
    /* the body faces left in the art: mirror it to face the soul, rot 0 */
    var face = px > br.x ? -bSc : bSc;
    var atkF = bSh && k ? bSh.atk[0] + Math.round(k * (bSh.atk[1] - bSh.atk[0])) : undefined;
    for (var i = 0; i < br.vt.length - 1; i++) {
      var g = br.vt[i];
      if (Math.abs(g.x - br.x) + Math.abs(g.y - br.y) < 6) continue;
      sprite(bKey, g.x, g.y + lift, face, 0, false, undefined, undefined, 0.08 * (i + 1));
      if (dm.glow) dm.glow(ctx, g.x, g.y, 40, c.aura, 0.12 * (i + 1));
    }
    var glowK = [br.kind === 'fist' ? 'cataclysmGlow' : 'catastropheGlow'];
    if (!sprite(bKey, br.x, br.y + lift, face, 0, k > 0.6, undefined, atkF, undefined, glowK)) {
      ctx.fillStyle = br.kind === 'fist' ? '#5A1A0A' : '#241A40';
      ctx.fillRect((br.x - bw / 2) | 0, (br.y + lift - BRO_H / 2) | 0, bw, BRO_H);
      ctx.fillStyle = c.bar;
      ctx.fillRect((br.x - bw / 2) | 0, (br.y + lift - BRO_H / 2) | 0, bw, 4);
    }
    /* the weapon: Cataclysm's fist burns at the front of him, the
       Catastrophe's blade leaves a cold edge */
    if (br.kind === 'fist' && dm.glow) {
      var fx = br.x + Math.cos(rot) * bw * 0.36, fy = br.y + lift + Math.sin(rot) * bw * 0.36;
      dm.glow(ctx, fx, fy, 34, c.hot, 0.5 + 0.5 * k);
    } else if (dm.glow && br.dash > 0) {
      /* the blade's cold wake while he dashes */
      dm.glow(ctx, br.x, br.y, 90, '#C8D4FF', 0.5);
    }
    if (pose) broTelegraph(br, pose, rot, c);
  }
  /* the wind-up for each A1 volley, drawn over the brother, readable
     before the volley lands (k runs 0 -> 1 across the last 0.45 s) */
  function broTelegraph(br, pose, rot, c) {
    var k = pose.k, i, a, op = ctx.globalCompositeOperation;
    ctx.save();
    ctx.lineWidth = 1 + Math.round(2 * k);
    ctx.strokeStyle = 'rgba(' + (br.kind === 'fist' ? '255,60,150' : '170,150,255') + ',' + (0.35 + 0.5 * k).toFixed(2) + ')';
    if (pose.pat === 'pound') {
      ctx.beginPath(); ctx.arc(br.x, br.y, 30 + 90 * k, 0, Math.PI * 2); ctx.stroke();
    } else if (pose.pat === 'rocket' || pose.pat === 'crescent') {
      ctx.beginPath(); ctx.moveTo(br.x, br.y);
      ctx.lineTo(br.x + Math.cos(rot) * 900, br.y + Math.sin(rot) * 900); ctx.stroke();
      if (pose.pat === 'crescent') {
        ctx.beginPath(); ctx.arc(br.x, br.y, 70, rot - 0.45, rot + 0.45); ctx.stroke();
      }
    } else if (pose.pat === 'uppercut') {
      var gx = px + pvx * 0.5;
      ctx.fillStyle = 'rgba(255,60,150,' +(0.12 + 0.25 * k).toFixed(2) + ')';
      ctx.fillRect((gx - 10) | 0, AY, 20, AH);
    } else if (pose.pat === 'dash') {
      var to = broX(br.kind, br.x < AX + AW / 2 ? 1 : -1);
      ctx.beginPath(); ctx.moveTo(br.x, br.y); ctx.lineTo(to, br.y); ctx.stroke();
      ctx.fillStyle = 'rgba(170,150,255,' + (0.12 + 0.3 * k).toFixed(2) + ')';
      ctx.fillRect(AX, py - 4, px - 40 - AX, 8); ctx.fillRect(px + 40, py - 4, AX + AW - px - 40, 8);
      ctx.setLineDash([8, 6]); ctx.strokeStyle = '#5FF2FF'; ctx.strokeRect(px - 40, py - 8, 80, 16); ctx.setLineDash([]);
    } else if (pose.pat === 'ring') {
      for (i = 0; i < 10; i++) {
        a = i * Math.PI / 5 + t * 0.5;
        ctx.beginPath(); ctx.arc(br.x + Math.cos(a) * 150, br.y + Math.sin(a) * 150, 4 + 4 * k, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = op;
    ctx.restore();
  }
  /* their own bars, under hers: name, HP, enraged tag */
  function drawBroBars(w) {
    if (mode !== 'brothers' || !bros.length) return;
    var bw = dm.barW ? dm.barW(w) : Math.min(480, w - 200), x0 = ((w - bw) / 2) | 0, half = ((bw - 16) / 2) | 0;
    ctx.font = FONT_UI; ctx.textBaseline = 'top';
    var order = ['slash', 'fist'];
    for (var i = 0; i < 2; i++) {
      var br = null;
      for (var j = 0; j < bros.length; j++) if (bros[j].kind === order[i]) br = bros[j];
      var x = x0 + i * (half + 16), y = 76, c = BRO_COL[order[i]];
      ctx.textAlign = 'left';
      ctx.fillStyle = br ? c.ink : '#6A6480';
      ctx.fillText(w < 560 ? BRO_NAME[order[i]].split(' ')[1] : BRO_NAME[order[i]], x, y - 20);
      ctx.fillStyle = '#05050A'; ctx.fillRect(x - 2, y - 2, half + 4, 12);
      ctx.fillStyle = '#1A0A0E'; ctx.fillRect(x, y, half, 8);
      if (br) {
        ctx.fillStyle = c.bar; ctx.fillRect(x, y, Math.round(half * Math.max(0, br.hp) / 90), 8);
        ctx.fillStyle = c.hot; ctx.fillRect(x, y, Math.round(half * Math.max(0, br.hp) / 90), 2);
        if (br.enraged) { ctx.textAlign = 'right'; ctx.fillStyle = c.hot; ctx.fillText('ENRAGED', x + half, y - 20); }
      }
    }
    ctx.textAlign = 'left';
  }
  function scalTextPixi(root, text, x, y, col, ax?, ay?, font?) {
    var pixi = NEU.gfx.pixi;
    var tObj = new pixi.Text({
      text: text,
      style: {
        fontFamily: ['Determination Mono', 'Pixelify Sans', 'monospace'],
        fontSize: font || 16,
        fill: col
      }
    });
    tObj.anchor.set(ax || 0, ay || 0);
    tObj.position.set(x, y);
    root.addChild(tObj);
    return tObj;
  }
  function dashedRectPixi(g, x, y, w, h, dash, gap) {
    var segs = [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]];
    for (var si = 0; si < segs.length; si++) {
      var s = segs[si], dx = s[2] - s[0], dy = s[3] - s[1], len = Math.hypot(dx, dy);
      if (len <= 0) continue;
      var ux = dx / len, uy = dy / len, d = 0, step = dash + gap;
      while (d < len) {
        var e = Math.min(len, d + dash);
        g.moveTo(s[0] + ux * d, s[1] + uy * d).lineTo(s[0] + ux * e, s[1] + uy * e);
        d += step;
      }
    }
  }
  function drawBroPixi(root, br, pose) {
    var c = BRO_COL[br.kind], rot = Math.atan2(py - br.y, px - br.x), k = pose ? pose.k : 0;
    var bw = broW(br.kind), still = rm();
    br.vt = br.vt || [];
    br.vt.push({ x: br.x, y: br.y });
    if (br.vt.length > 7) br.vt.shift();
    var lift = pose && pose.pat === 'pound' ? -14 * k : 0;
    var aura = 0.4 + 0.15 * (still ? 0 : Math.sin(t * 3 + br.side)) + 0.4 * k + (br.enraged ? 0.2 : 0);
    if (dm.glowPixi) {
      dm.glowPixi(root, br.x, br.y + lift, 120, c.aura, Math.min(1, aura));
      dm.glowPixi(root, br.x, br.y + lift, 60, c.hot, 0.25 + 0.4 * k);
    }
    var bKey = br.kind === 'fist' ? 'cataclysm' : 'catastrophe';
    var bSh = NEU.sheets && NEU.sheets[bKey];
    var bSc = bSh ? BRO_H / bSh.fh : 1;
    var face = px > br.x ? -bSc : bSc;
    var atkF = bSh && k ? bSh.atk[0] + Math.round(k * (bSh.atk[1] - bSh.atk[0])) : undefined;
    for (var i = 0; i < br.vt.length - 1; i++) {
      var g = br.vt[i];
      if (Math.abs(g.x - br.x) + Math.abs(g.y - br.y) < 6) continue;
      spritePixi(root, bKey, g.x, g.y + lift, face, 0, false, undefined, undefined, 0.08 * (i + 1));
      if (dm.glowPixi) dm.glowPixi(root, g.x, g.y, 40, c.aura, 0.12 * (i + 1));
    }
    var glowK = [br.kind === 'fist' ? 'cataclysmGlow' : 'catastropheGlow'];
    if (!spritePixi(root, bKey, br.x, br.y + lift, face, 0, k > 0.6, undefined, atkF, undefined, glowK)) {
      var bg = new NEU.gfx.pixi.Graphics();
      bg.rect((br.x - bw / 2) | 0, (br.y + lift - BRO_H / 2) | 0, bw, BRO_H)
        .fill(br.kind === 'fist' ? '#5A1A0A' : '#241A40');
      bg.rect((br.x - bw / 2) | 0, (br.y + lift - BRO_H / 2) | 0, bw, 4).fill(c.bar);
      root.addChild(bg);
    }
    if (br.kind === 'fist' && dm.glowPixi) {
      var fx = br.x + Math.cos(rot) * bw * 0.36, fy = br.y + lift + Math.sin(rot) * bw * 0.36;
      dm.glowPixi(root, fx, fy, 34, c.hot, 0.5 + 0.5 * k);
    } else if (dm.glowPixi && br.dash > 0) {
      dm.glowPixi(root, br.x, br.y, 90, '#C8D4FF', 0.5);
    }
    if (pose) broTelegraphPixi(root, br, pose, rot);
  }
  function broTelegraphPixi(root, br, pose, rot) {
    var pixi = NEU.gfx.pixi, k = pose.k, i, a;
    var lw = 1 + Math.round(2 * k);
    var col = br.kind === 'fist' ? '#FF3C96' : '#AA96FF';
    var alpha = Number((0.35 + 0.5 * k).toFixed(2));
    var g = new pixi.Graphics();
    if (pose.pat === 'pound') {
      g.circle(br.x, br.y, 30 + 90 * k).stroke({ color: col, alpha: alpha, width: lw });
    } else if (pose.pat === 'rocket' || pose.pat === 'crescent') {
      g.moveTo(br.x, br.y).lineTo(br.x + Math.cos(rot) * 900, br.y + Math.sin(rot) * 900)
       .stroke({ color: col, alpha: alpha, width: lw });
      if (pose.pat === 'crescent') {
        g.arc(br.x, br.y, 70, rot - 0.45, rot + 0.45).stroke({ color: col, alpha: alpha, width: lw });
      }
    } else if (pose.pat === 'uppercut') {
      var gx = px + pvx * 0.5;
      g.rect((gx - 10) | 0, AY, 20, AH).fill({ color: '#FF3C96', alpha: Number((0.12 + 0.25 * k).toFixed(2)) });
    } else if (pose.pat === 'dash') {
      var to = broX(br.kind, br.x < AX + AW / 2 ? 1 : -1);
      g.moveTo(br.x, br.y).lineTo(to, br.y).stroke({ color: col, alpha: alpha, width: lw });
      g.rect(AX, py - 4, px - 40 - AX, 8).rect(px + 40, py - 4, AX + AW - px - 40, 8)
       .fill({ color: '#AA96FF', alpha: Number((0.12 + 0.3 * k).toFixed(2)) });
      var dg = new pixi.Graphics();
      dashedRectPixi(dg, px - 40, py - 8, 80, 16, 8, 6);
      dg.stroke({ color: '#5FF2FF', width: lw });
      root.addChild(dg);
    } else if (pose.pat === 'ring') {
      for (i = 0; i < 10; i++) {
        a = i * Math.PI / 5 + t * 0.5;
        g.circle(br.x + Math.cos(a) * 150, br.y + Math.sin(a) * 150, 4 + 4 * k);
      }
      g.stroke({ color: col, alpha: alpha, width: lw });
    }
    root.addChild(g);
  }
  function drawBroBarsPixi(root, w) {
    if (mode !== 'brothers' || !bros.length) return;
    var pixi = NEU.gfx.pixi;
    var bw = dm.barW ? dm.barW(w) : Math.min(480, w - 200), x0 = ((w - bw) / 2) | 0, half = ((bw - 16) / 2) | 0;
    var order = ['slash', 'fist'];
    var g = new pixi.Graphics();
    for (var i = 0; i < 2; i++) {
      var br = null;
      for (var j = 0; j < bros.length; j++) if (bros[j].kind === order[i]) br = bros[j];
      var x = x0 + i * (half + 16), y = 76, c = BRO_COL[order[i]];
      scalTextPixi(root, w < 560 ? BRO_NAME[order[i]].split(' ')[1] : BRO_NAME[order[i]], x, y - 20, br ? c.ink : '#6A6480', 0, 0);
      g.rect(x - 2, y - 2, half + 4, 12).fill('#05050A');
      g.rect(x, y, half, 8).fill('#1A0A0E');
      if (br) {
        var fillW = Math.round(half * Math.max(0, br.hp) / 90);
        if (fillW > 0) {
          g.rect(x, y, fillW, 8).fill(c.bar);
          g.rect(x, y, fillW, 2).fill(c.hot);
        }
        if (br.enraged) scalTextPixi(root, 'ENRAGED', x + half, y - 20, c.hot, 1, 0);
      }
    }
    root.addChild(g);
  }

  /* The soul's shots: cyan-white soul fire, never SCal's sheets. A
     white core in a diamond, a cyan trail of particles behind it, a
     cyan ring where it lands. */
  var rings: any[] = [];
  function shotRing(x, y, big) { if (rings.length > 16) rings.shift(); rings.push({ x: x, y: y, t: 0, big: big }); }
  /* minis: cheap. A 3-dot trail read off the velocity (no history array),
     one glow and a 2 px ember that jitters 1 px (still under reduced motion) */
  var MINI_TRAIL = ['rgba(160,240,255,0.7)', 'rgba(127,230,255,0.45)', 'rgba(127,230,255,0.25)'];
  function drawMini(s) {
    for (var m = 0; m < 3; m++) {
      ctx.fillStyle = MINI_TRAIL[m];
      ctx.fillRect((s.x - s.vx * (m + 1) * 0.014) | 0, (s.y - s.vy * (m + 1) * 0.014) | 0, 2, 2);
    }
    if (dm.glow) dm.glow(ctx, s.x, s.y, 10, '#7FE6FF', 0.7);
    var j = rm() ? 0 : ((s.age * 18) | 0) % 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect((s.x - 1 + j) | 0, (s.y - 1) | 0, 2, 2);
  }
  function drawSoulShot(s) {
    if (s.kind === 'mini') { drawMini(s); return; }
    var big = s.kind === 'buster', r = big ? 14 : 8;
    var a = Math.atan2(s.vy, s.vx), ca = Math.cos(a), sa = Math.sin(a);
    s.vt = s.vt || [];
    s.vt.push({ x: s.x, y: s.y });
    if (s.vt.length > (big ? 10 : 7)) s.vt.shift();
    for (var i = 0; i < s.vt.length - 1; i++) {
      var p = s.vt[i], k = (i + 1) / s.vt.length;
      if (dm.glow) dm.glow(ctx, p.x, p.y, (r * 1.4 * k) | 0, '#2AB8FF', 0.45 * k);
      ctx.fillStyle = 'rgba(160,240,255,' + (0.6 * k).toFixed(2) + ')';
      var j = (i * 7) % 5 - 2;
      ctx.fillRect((p.x - sa * j) | 0, (p.y + ca * j) | 0, 2, 2);
    }
    if (dm.glow) { dm.glow(ctx, s.x, s.y, r * 3, '#1A6AFF', 0.5); dm.glow(ctx, s.x, s.y, r * 2, '#7FE6FF', 0.8); }
    /* the diamond: long along travel, a white core */
    ctx.fillStyle = '#7FE6FF';
    ctx.beginPath();
    ctx.moveTo(s.x + ca * r * 1.6, s.y + sa * r * 1.6);
    ctx.lineTo(s.x - sa * r * 0.8, s.y + ca * r * 0.8);
    ctx.lineTo(s.x - ca * r, s.y - sa * r);
    ctx.lineTo(s.x + sa * r * 0.8, s.y - ca * r * 0.8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(s.x + ca * r * 0.9, s.y + sa * r * 0.9);
    ctx.lineTo(s.x - sa * r * 0.4, s.y + ca * r * 0.4);
    ctx.lineTo(s.x - ca * r * 0.5, s.y - sa * r * 0.5);
    ctx.lineTo(s.x + sa * r * 0.4, s.y - ca * r * 0.4);
    ctx.closePath(); ctx.fill();
  }
  function drawRings(dt) {
    for (var i = rings.length - 1; i >= 0; i--) {
      var o = rings[i];
      o.t += dt;
      var u = o.t / 0.3;
      if (u >= 1) { rings.splice(i, 1); continue; }
      ctx.strokeStyle = 'rgba(127,230,255,' + (1 - u).toFixed(2) + ')';
      ctx.lineWidth = o.big ? 4 : 2;
      ctx.beginPath(); ctx.arc(o.x, o.y, (o.big ? 14 : 6) + u * (o.big ? 40 : 22), 0, Math.PI * 2); ctx.stroke();
      if (dm.glow && u < 0.4) dm.glow(ctx, o.x, o.y, o.big ? 40 : 22, '#B8F4FF', 1 - u / 0.4);
    }
    ctx.lineWidth = 1;
  }

  /* The slash: a wide crescent, three additive layers (deep blue, cyan,
     white core) on the live edge and an 8-step smear behind it. Hit
     sparks are straight cyan-white streaks thrown off the target. */
  var sparks = [];
  function slashSparks(x, y, ang) {
    for (var i = 0; i < 8; i++) {
      var a = ang + (i - 3.5) * 0.35;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * (180 + i * 22), vy: Math.sin(a) * (180 + i * 22), t: 0 });
    }
    if (sparks.length > 48) sparks.splice(0, sparks.length - 48);
  }
  function drawSwing(sw) {
    var p = Math.min(1, sw.t / sw.dur), SPAN = 1.15, R = MELEE_R * 0.9;
    var lead = sw.ang - SPAN + 2 * SPAN * Math.min(1, p * 1.6);
    var fade = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
    var op = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var LAY: any = [['30,70,255', 16, 0.35], ['64,224,255', 9, 0.6], ['255,255,255', 3, 0.95]];
    for (var s = 7; s >= 0; s--) {
      var a1 = lead - s * 0.16, a0 = Math.max(sw.ang - SPAN, a1 - 0.5);
      if (a1 <= a0) continue;
      var k = fade * (1 - s / 8);
      for (var l = 0; l < LAY.length; l++) {
        ctx.strokeStyle = 'rgba(' + LAY[l][0] + ',' + (LAY[l][2] * k).toFixed(2) + ')';
        ctx.lineWidth = LAY[l][1] * (s === 0 ? 1 : 0.7);
        ctx.beginPath(); ctx.arc(sw.x, sw.y, R - s * 1.5, a0, a1); ctx.stroke();
      }
    }
    ctx.lineCap = 'butt'; ctx.lineWidth = 1;
    ctx.globalCompositeOperation = op;
  }
  function drawSparks(dt) {
    ctx.strokeStyle = '#C8F6FF'; ctx.lineWidth = 2;
    for (var i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i];
      s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.86; s.vy *= 0.86;
      if (s.t > 0.22) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - s.t / 0.22;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineWidth = 1;
  }
  function drawMiniPixi(root, s) {
    var pixi = NEU.gfx.pixi, g = new pixi.Graphics();
    var alphas = [0.7, 0.45, 0.25], cols = ['#A0F0FF', '#7FE6FF', '#7FE6FF'];
    for (var m = 0; m < 3; m++) {
      g.rect((s.x - s.vx * (m + 1) * 0.014) | 0, (s.y - s.vy * (m + 1) * 0.014) | 0, 2, 2)
       .fill({ color: cols[m], alpha: alphas[m] });
    }
    root.addChild(g);
    if (dm.glowPixi) dm.glowPixi(root, s.x, s.y, 10, '#7FE6FF', 0.7);
    var j = rm() ? 0 : ((s.age * 18) | 0) % 2;
    root.addChild(new pixi.Graphics().rect((s.x - 1 + j) | 0, (s.y - 1) | 0, 2, 2).fill('#FFFFFF'));
  }
  function drawSoulShotPixi(root, s) {
    if (s.kind === 'mini') { drawMiniPixi(root, s); return; }
    var pixi = NEU.gfx.pixi, big = s.kind === 'buster', r = big ? 14 : 8;
    var a = Math.atan2(s.vy, s.vx), ca = Math.cos(a), sa = Math.sin(a);
    s.vt = s.vt || [];
    s.vt.push({ x: s.x, y: s.y });
    if (s.vt.length > (big ? 10 : 7)) s.vt.shift();
    var tg = new pixi.Graphics(), hasTrail = false;
    for (var i = 0; i < s.vt.length - 1; i++) {
      var p = s.vt[i], k = (i + 1) / s.vt.length;
      if (dm.glowPixi) dm.glowPixi(root, p.x, p.y, (r * 1.4 * k) | 0, '#2AB8FF', 0.45 * k);
      var j = (i * 7) % 5 - 2;
      tg.rect((p.x - sa * j) | 0, (p.y + ca * j) | 0, 2, 2).fill({ color: '#A0F0FF', alpha: Number((0.6 * k).toFixed(2)) });
      hasTrail = true;
    }
    if (hasTrail) root.addChild(tg);
    if (dm.glowPixi) { dm.glowPixi(root, s.x, s.y, r * 3, '#1A6AFF', 0.5); dm.glowPixi(root, s.x, s.y, r * 2, '#7FE6FF', 0.8); }
    var dg = new pixi.Graphics();
    dg.poly([
      s.x + ca * r * 1.6, s.y + sa * r * 1.6,
      s.x - sa * r * 0.8, s.y + ca * r * 0.8,
      s.x - ca * r, s.y - sa * r,
      s.x + sa * r * 0.8, s.y - ca * r * 0.8
    ]).fill('#7FE6FF');
    dg.poly([
      s.x + ca * r * 0.9, s.y + sa * r * 0.9,
      s.x - sa * r * 0.4, s.y + ca * r * 0.4,
      s.x - ca * r * 0.5, s.y - sa * r * 0.5,
      s.x + sa * r * 0.4, s.y - ca * r * 0.4
    ]).fill('#FFFFFF');
    root.addChild(dg);
  }
  function drawRingsPixi(root, dt) {
    var pixi = NEU.gfx.pixi, g = new pixi.Graphics(), any = false;
    for (var i = rings.length - 1; i >= 0; i--) {
      var o = rings[i];
      o.t += dt;
      var u = o.t / 0.3;
      if (u >= 1) { rings.splice(i, 1); continue; }
      g.circle(o.x, o.y, (o.big ? 14 : 6) + u * (o.big ? 40 : 22))
       .stroke({ color: '#7FE6FF', alpha: Number((1 - u).toFixed(2)), width: o.big ? 4 : 2 });
      any = true;
      if (dm.glowPixi && u < 0.4) dm.glowPixi(root, o.x, o.y, o.big ? 40 : 22, '#B8F4FF', 1 - u / 0.4);
    }
    if (any) root.addChild(g);
  }
  function drawSwingPixi(root, sw) {
    var pixi = NEU.gfx.pixi, p = Math.min(1, sw.t / sw.dur), SPAN = 1.15, R = MELEE_R * 0.9;
    var lead = sw.ang - SPAN + 2 * SPAN * Math.min(1, p * 1.6);
    var fade = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
    var LAY: any = [['#1E46FF', 16, 0.35], ['#40E0FF', 9, 0.6], ['#FFFFFF', 3, 0.95]];
    var g = new pixi.Graphics(), any = false;
    for (var s = 7; s >= 0; s--) {
      var a1 = lead - s * 0.16, a0 = Math.max(sw.ang - SPAN, a1 - 0.5);
      if (a1 <= a0) continue;
      var k = fade * (1 - s / 8);
      for (var l = 0; l < LAY.length; l++) {
        var r = R - s * 1.5;
        g.moveTo(sw.x + Math.cos(a0) * r, sw.y + Math.sin(a0) * r)
         .arc(sw.x, sw.y, r, a0, a1)
         .stroke({ color: LAY[l][0], alpha: Number((LAY[l][2] * k).toFixed(2)), width: LAY[l][1] * (s === 0 ? 1 : 0.7), cap: 'round' });
        any = true;
      }
    }
    if (any) { g.blendMode = 'add'; root.addChild(g); }
  }
  function drawSparksPixi(root, dt) {
    var pixi = NEU.gfx.pixi, g = new pixi.Graphics(), any = false;
    for (var i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i];
      s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.86; s.vy *= 0.86;
      if (s.t > 0.22) { sparks.splice(i, 1); continue; }
      g.moveTo(s.x, s.y).lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03)
       .stroke({ color: '#C8F6FF', alpha: 1 - s.t / 0.22, width: 2 });
      any = true;
    }
    if (any) root.addChild(g);
  }

  /* the smoke's four fills, built once rather than per circle per frame */
  var SMOKE = [];
  for (var si = 1; si <= 4; si++) SMOKE[si] = 'rgba(30,6,8,' + (0.32 - si * 0.06).toFixed(2) + ')';
  /* Brimstone, hers: a dark core and a smoke trail behind the big ones */
  function smoke(b) {
    if (b.k !== 2 && b.k !== 3 && b.k !== 5) return;
    var sp = Math.hypot(b.vx, b.vy);
    if (sp < 1) return;
    var ux = b.vx / sp, uy = b.vy / sp;
    for (var i = 1; i <= 4; i++) {
      ctx.fillStyle = SMOKE[i];
      ctx.beginPath(); ctx.arc(b.x - ux * i * b.r * 0.9, b.y - uy * i * b.r * 0.9, b.r * (0.8 + i * 0.15), 0, Math.PI * 2); ctx.fill();
    }
  }
  function smokePixi(root, b) {
    if (b.k !== 2 && b.k !== 3 && b.k !== 5) return;
    var sp = Math.hypot(b.vx, b.vy);
    if (sp < 1) return;
    var ux = b.vx / sp, uy = b.vy / sp, g = new NEU.gfx.pixi.Graphics();
    for (var i = 1; i <= 4; i++) {
      g.circle(b.x - ux * i * b.r * 0.9, b.y - uy * i * b.r * 0.9, b.r * (0.8 + i * 0.15))
       .fill({ color: '#1E0608', alpha: Number((0.32 - i * 0.06).toFixed(2)) });
    }
    root.addChild(g);
  }

  /* Calamitous Rend's view split: the frame is cut along the rift and
     the halves slide apart 8 px for its first 0.15 s, closing by 0.25 s.
     Off under reduced motion (the rift's glow still fades in and out). */
  function splitOffset(age, reduced) {
    if (reduced || age < 0 || age >= 0.25) return 0;
    return age < 0.15 ? 8 : 8 * (0.25 - age) / 0.1;
  }
  var splitBuf = null;
  function splitView(r, off) {
    if (!splitBuf) splitBuf = document.createElement('canvas');
    if (splitBuf.width !== cv.width || splitBuf.height !== cv.height) {
      splitBuf.width = cv.width; splitBuf.height = cv.height;
    }
    var b = splitBuf.getContext && splitBuf.getContext('2d');
    if (!b) return;
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.clearRect(0, 0, splitBuf.width, splitBuf.height);
    b.drawImage(cv, 0, 0);
    var ca = Math.cos(r.ang), sa = Math.sin(r.ang), nx = -sa, ny = ca, L = (VW + VH) * 2;
    ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, VW, VH);
    for (var side = -1; side <= 1; side += 2) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(r.cx - ca * L, r.cy - sa * L);
      ctx.lineTo(r.cx + ca * L, r.cy + sa * L);
      ctx.lineTo(r.cx + ca * L + nx * L * side, r.cy + sa * L + ny * L * side);
      ctx.lineTo(r.cx - ca * L + nx * L * side, r.cy - sa * L + ny * L * side);
      ctx.closePath(); ctx.clip();
      ctx.drawImage(splitBuf, 0, 0, splitBuf.width, splitBuf.height, nx * off * side, ny * off * side, VW, VH);
      ctx.restore();
    }
    /* the seam itself, white-hot */
    var op = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,90,40,0.6)'; ctx.lineWidth = off * 2 + 6;
    ctx.beginPath(); ctx.moveTo(r.cx - ca * L, r.cy - sa * L); ctx.lineTo(r.cx + ca * L, r.cy + sa * L); ctx.stroke();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(2, off);
    ctx.stroke();
    ctx.globalCompositeOperation = op; ctx.lineWidth = 1;
  }
  var splitTex = null;
  function freeSplitTex() {
    if (splitTex) { splitTex.destroy(true); splitTex = null; }
  }
  function splitViewPixi(stage, r, off) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    if (!splitTex || splitTex.width !== VW || splitTex.height !== VH) {
      freeSplitTex();
      splitTex = pixi.RenderTexture.create({ width: VW, height: VH, resolution: 1, scaleMode: 'nearest' });
    }
    var tmp = new pixi.Container();
    while (stage.children.length) tmp.addChild(stage.children[0]);
    gfx.renderer.render({ container: tmp, target: splitTex, clear: true });
    tmp.destroy({ children: true });
    var ca = Math.cos(r.ang), sa = Math.sin(r.ang), nx = -sa, ny = ca, L = (VW + VH) * 2;
    stage.addChild(new pixi.Graphics().rect(0, 0, VW, VH).fill('#000000'));
    for (var side = -1; side <= 1; side += 2) {
      var half = new pixi.Container();
      var sp = new pixi.Sprite(splitTex);
      sp.width = VW; sp.height = VH;
      sp.position.set(nx * off * side, ny * off * side);
      var mk = new pixi.Graphics();
      mk.poly([
        r.cx - ca * L, r.cy - sa * L,
        r.cx + ca * L, r.cy + sa * L,
        r.cx + ca * L + nx * L * side, r.cy + sa * L + ny * L * side,
        r.cx - ca * L + nx * L * side, r.cy - sa * L + ny * L * side
      ]).fill(0xffffff);
      half.addChild(sp, mk);
      sp.mask = mk;
      stage.addChild(half);
    }
    var seam = new pixi.Graphics();
    seam.moveTo(r.cx - ca * L, r.cy - sa * L).lineTo(r.cx + ca * L, r.cy + sa * L)
        .stroke({ color: '#FF5A28', alpha: 0.6, width: off * 2 + 6 });
    seam.moveTo(r.cx - ca * L, r.cy - sa * L).lineTo(r.cx + ca * L, r.cy + sa * L)
        .stroke({ color: '#FFFFFF', width: Math.max(2, off) });
    seam.blendMode = 'add';
    stage.addChild(seam);
  }

  /* Desperation (A1's stage chain): each stage tightens the vignette,
     shifts the field toward brimstone, thickens the storm behind the
     arena and lights her up in flame. */
  var DESP = ['lightning', 'rend', 'gravity', 'final'];
  function despLevel() {
    var s = NEU.scalAtk && NEU.scalAtk.stage ? NEU.scalAtk.stage() : '';
    return s ? DESP.indexOf(s) + 1 : 0;
  }
  /* W14: one aura intensity for the whole fight, so it visibly escalates
     per phase — the attack level (0-4), the desperation substage on top,
     and a surge while the 0% break plays. Drawn as glow, storm and
     vignette; the getter feeds the tests. */
  function auraK() {
    var al = NEU.scalAtk && NEU.scalAtk.level ? NEU.scalAtk.level() : 0;
    var k = Math.max(ph, al) + despLevel();
    if (mode === 'break') k += 2;
    return Math.max(0, Math.min(7, k));
  }
  /* W14: the enrage states name themselves. ENRAGED covers the 0% break
     and the gap before the desperation gate lands; DESPERATION is the
     chain itself. */
  function enrageLabel() {
    var l = NEU.scalAtk && NEU.scalAtk.level ? NEU.scalAtk.level() : 0;
    if (l >= 4) return 'DESPERATION';
    if (mode === 'break' || (bossHP <= 0 && mode === 'fight')) return 'ENRAGED';
    return '';
  }
  /* W14: the 0% break. breakT < 0 means no cinematic; otherwise it counts
     seconds into a ~3.4 s sequence — the bar's frame in shards, a string
     of explosions, her cast poses flickering — that ends back in 'fight'
     with the gate into desperation still pending. */
  var breakT = -1, breakBeat = -1, breakLine = false;
  var BREAK_LEN = 3.4;
  function startBreak() {
    breakT = 0; breakBeat = -1; breakLine = false;
    mode = 'break'; invuln = true;
    dropBullets(); clearSched();
    sep = null; hearts = []; bros = []; ringOn = false;
    if (NEU.scalSeekers) NEU.scalSeekers.clear();
    if (NEU.juice) { NEU.juice.hit('huge', { colour: '#FF6B4A' });
                     NEU.juice.burst(bx, by, 40, COL.brim, 300); }
    sfxPlay('giga-hit'); sfxPlay('maelstrom');
    phaseFlash();
  }
  function breakTick(dt) {
    breakT += dt;
    /* a bomblet every beat, ringed round where she stood */
    var beat = Math.floor(breakT / 0.38);
    if (beat !== breakBeat) {
      breakBeat = beat;
      var a = beat * 2.4;
      var ex = bx + Math.cos(a) * 60, ey = by + Math.sin(a) * 40;
      boom(ex, ey);
      if (NEU.juice) NEU.juice.burst(ex, ey, 8, COL.brimHi, 200);
      if (NEU.sfx && NEU.sfx.hit) NEU.sfx.hit();
    }
    /* she has no idle in the break: the cast poses strobe */
    scalAnimState = (Math.floor(breakT * 9) % 2) ? 'gigablast' : 'hellblast';
    if (!breakLine && breakT > BREAK_LEN * 0.55) {
      breakLine = true;
      say('* the bar was a lie. she is just getting started.');
    }
    if (breakT >= BREAK_LEN) {
      breakT = -1;
      mode = 'fight';
      /* the shield stays up: the transition and the whole desperation are
         hers to spend, and gateNow sets her HP to 1 on the way in */
    }
  }
  /* the bar's frame in eight shards, flung off its seat, over crack
     lines across where the fill was. Drawn after dm.hud, outside the
     shake, same layer as the phase frame. */
  function drawBreak() {
    var w = VW, bw = dm.barW ? dm.barW(w) : Math.min(480, w - 200);
    var bx0 = ((w - bw) / 2) | 0, p = Math.min(1, breakT / BREAK_LEN);
    var i, x, ww;
    for (i = 0; i < 8; i++) {
      x = bx0 - 4 + Math.floor(i * (bw + 8) / 8);
      ww = Math.ceil((bw + 8) / 8);
      var dir = (i % 2 ? -1 : 1) * (36 + (i % 3) * 20);
      ctx.globalAlpha = Math.max(0, 1 - p * 1.15);
      ctx.fillStyle = i % 2 ? '#5A5468' : '#1A0A0E';
      ctx.fillRect(x | 0, (32 + dir * p) | 0, ww, 20);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(0,0,0,' + (0.8 * (1 - p)).toFixed(2) + ')';
    ctx.lineWidth = 2;
    for (i = 0; i < 5; i++) {
      var cx0 = bx0 + (((i * 0.37 + 0.1) % 1) * bw) | 0;
      ctx.beginPath(); ctx.moveTo(cx0, 34);
      ctx.lineTo(cx0 + 8 - i * 3, 42); ctx.lineTo(cx0 - 5 + i * 2, 50); ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
  function drawStorm(w, h, lv) {
    /* streaks of brimstone rain outside the arena, falling at a slant */
    var n = 18 + lv * 10, op = ctx.globalCompositeOperation, still = rm();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,70,30,' + Math.min(0.5, 0.12 + lv * 0.05).toFixed(2) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var sx = ((i * 0.6180339) % 1) * (w + 200) - 100;
      var sy = (((i * 0.4142) % 1) * h + (still ? 0 : t * (260 + (i % 4) * 60))) % (h + 80) - 40;
      ctx.moveTo(sx, sy); ctx.lineTo(sx - 14, sy + 34);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = op; ctx.lineWidth = 1;
  }
  /* the desperation's staged look (tint under her, fog and stage-name card over the frame) is danmaku.stageLook;
     the numbers are here. lv escalates through auraK (it includes the desperation stage). The fog is the original
     outside the arena; inside it the same gradient is laid at TUNE.fogArena, its edge capped at TUNE.fogArenaMax. */
  var LOOK: any = { tint: { rgb: '120,18,0', base: 0.03, per: 0.025, max: 0.24 },
               fog: { rgb: '20,0,2', r0: 0.62, rStep: 0.07, a0: 0.45, aStep: 0.1, maxLv: 6, arena: 0, arenaMax: 0 } };
  function look(layer, ak, w, h) {
    if (!dm.stageLook) return;
    LOOK.fog.arena = TUNE.fogArena; LOOK.fog.arenaMax = TUNE.fogArenaMax;
    dm.stageLook(ctx, LOOK, { AX: AX, AY: AY, AW: AW, AH: AH }, { k: ak, w: w, h: h, label: layer === 'over' && NEU.scalAtk.label ? NEU.scalAtk.label() : null }, layer);
  }
  function drawAura(lv) {
    if (!dm.glow) return;
    var p = rm() ? 0 : Math.sin(t * 5.1) * 0.5 + 0.5;
    dm.glow(ctx, bx, by, 70 + lv * 12, '#FF3A1A', 0.45 + 0.1 * lv);
    dm.glow(ctx, bx, by - 20, 44 + 8 * p, '#FFB040', 0.3 + 0.08 * lv);
    /* flame tongues: six rising teardrops round her, slow under rm */
    ctx.fillStyle = 'rgba(255,120,40,' + (0.35 + 0.08 * lv).toFixed(2) + ')';
    for (var i = 0; i < 6; i++) {
      var a = i * Math.PI / 3 + (rm() ? 0 : t * 0.8);
      var fx = bx + Math.cos(a) * 46, fy = by + Math.sin(a) * 52 - (((rm() ? 0 : t * 60) + i * 13) % 26);
      ctx.beginPath(); ctx.moveTo(fx - 5, fy + 8); ctx.lineTo(fx, fy - 12 - lv * 2); ctx.lineTo(fx + 5, fy + 8); ctx.closePath(); ctx.fill();
    }
  }
  function drawBreakPixi(root) {
    var pixi = NEU.gfx.pixi, w = VW, bw = dm.barW ? dm.barW(w) : Math.min(480, w - 200);
    var bx0 = ((w - bw) / 2) | 0, p = Math.min(1, breakT / BREAK_LEN), i, x, ww;
    var g = new pixi.Graphics();
    var sa = Math.max(0, 1 - p * 1.15);
    for (i = 0; i < 8; i++) {
      x = bx0 - 4 + Math.floor(i * (bw + 8) / 8);
      ww = Math.ceil((bw + 8) / 8);
      var dir = (i % 2 ? -1 : 1) * (36 + (i % 3) * 20);
      if (sa > 0) g.rect(x | 0, (32 + dir * p) | 0, ww, 20).fill({ color: i % 2 ? '#5A5468' : '#1A0A0E', alpha: sa });
    }
    var ca = Number((0.8 * (1 - p)).toFixed(2));
    if (ca > 0) {
      for (i = 0; i < 5; i++) {
        var cx0 = bx0 + (((i * 0.37 + 0.1) % 1) * bw) | 0;
        g.moveTo(cx0, 34).lineTo(cx0 + 8 - i * 3, 42).lineTo(cx0 - 5 + i * 2, 50)
         .stroke({ color: '#000000', alpha: ca, width: 2 });
      }
    }
    root.addChild(g);
  }
  function drawStormPixi(root, w, h, lv) {
    var pixi = NEU.gfx.pixi, n = 18 + lv * 10, still = rm();
    var g = new pixi.Graphics();
    for (var i = 0; i < n; i++) {
      var sx = ((i * 0.6180339) % 1) * (w + 200) - 100;
      var sy = (((i * 0.4142) % 1) * h + (still ? 0 : t * (260 + (i % 4) * 60))) % (h + 80) - 40;
      g.moveTo(sx, sy).lineTo(sx - 14, sy + 34);
    }
    g.stroke({ color: '#FF461E', alpha: Number(Math.min(0.5, 0.12 + lv * 0.05).toFixed(2)), width: 2 });
    g.blendMode = 'add';
    root.addChild(g);
  }
  function lookPixi(root, layer, ak, w, h) {
    if (!dm.stageLookPixi) return;
    LOOK.fog.arena = TUNE.fogArena; LOOK.fog.arenaMax = TUNE.fogArenaMax;
    dm.stageLookPixi(root, LOOK, { AX: AX, AY: AY, AW: AW, AH: AH },
      { k: ak, w: w, h: h, label: layer === 'over' && NEU.scalAtk.label ? NEU.scalAtk.label() : null }, layer);
  }
  function drawAuraPixi(root, lv) {
    if (!dm.glowPixi) return;
    var p = rm() ? 0 : Math.sin(t * 5.1) * 0.5 + 0.5;
    dm.glowPixi(root, bx, by, 70 + lv * 12, '#FF3A1A', 0.45 + 0.1 * lv);
    dm.glowPixi(root, bx, by - 20, 44 + 8 * p, '#FFB040', 0.3 + 0.08 * lv);
    var g = new NEU.gfx.pixi.Graphics();
    for (var i = 0; i < 6; i++) {
      var a = i * Math.PI / 3 + (rm() ? 0 : t * 0.8);
      var fx = bx + Math.cos(a) * 46, fy = by + Math.sin(a) * 52 - (((rm() ? 0 : t * 60) + i * 13) % 26);
      g.poly([fx - 5, fy + 8, fx, fy - 12 - lv * 2, fx + 5, fy + 8]);
    }
    g.fill({ color: '#FF7828', alpha: Number((0.35 + 0.08 * lv).toFixed(2)) });
    root.addChild(g);
  }

  /* The view scale (V). The fight is laid out in logical px (VW x VH)
     and drawn VS times larger. VS is the largest quarter step in DEVICE
     px that still fits the 700x460 arena plus its HUD (860x660), so
     ctrl- does not shrink the fight and ctrl+ never clips it: when even
     1x does not fit, VS stays 1 and dm.arena shrinks the arena as it
     always did. Pixel art is drawn with smoothing off, so a quarter
     step only ever doubles a pixel column now and then. */
  var VS = 1, VW = 800, VH = 600, NEED_W = 860, NEED_H = 660;
  function scaleFor(vw, vh, dpr) {
    var d = Math.min(dpr || 1, 2), raw = Math.min(vw / NEED_W, vh / NEED_H);
    if (raw <= 1) return 1;
    return Math.max(1, Math.floor(raw * d * 4) / 4 / d);
  }
  var dprMq = null;
  function watchDpr() {
    /* a zoom or a monitor move changes devicePixelRatio, sometimes with
       no resize; one resolution query per ratio, swapped on each change */
    if (!window.matchMedia) return;
    if (dprMq && dprMq.removeEventListener) dprMq.removeEventListener('change', onDpr);
    dprMq = matchMedia('(resolution: ' + (devicePixelRatio || 1) + 'dppx)');
    if (dprMq && dprMq.addEventListener) dprMq.addEventListener('change', onDpr);
  }
  function onDpr() { watchDpr(); if (running) layout(); }
  function layout() {
    var dpr = Math.min(devicePixelRatio || 1, 2);
    VS = scaleFor(innerWidth, innerHeight, devicePixelRatio || 1);
    VW = innerWidth / VS; VH = innerHeight / VS;
    cv.width = (innerWidth * dpr) | 0; cv.height = (innerHeight * dpr) | 0;
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
    ctx.setTransform(dpr * VS, 0, 0, dpr * VS, 0, 0);
    ctx.imageSmoothingEnabled = false;
    var ar = dm.arena ? dm.arena(VW, VH, 700, 460, 24) : null;
    if (ar) {
      AW = ar.AW; AH = ar.AH; AX = ar.AX; AY = ar.AY;
    } else {
      AW = Math.min(700, VW - 60);
      AH = Math.min(460, VH - 190);
      AX = ((VW - AW) / 2) | 0;
      AY = ((VH - AH) / 2 + 24) | 0;
    }
    px = Math.min(Math.max(px, AX + 12), AX + AW - 12);
    py = Math.min(Math.max(py, AY + 12), AY + AH - 12);
    /* keep the worm's arena in step with resizes */
    if (NEU.scalWorm && scalWormReady) NEU.scalWorm.setArena(AX, AY, AW, AH);
    if (NEU.scalSeekers && seekersReady) NEU.scalSeekers.setArena(AX, AY, AW, AH);
  }
  addEventListener('resize', function () { if (running) layout(); });
  watchDpr();

  function stamp(rows, cx, cy, s, col) {
    if (dm.soul && dm.soul.stamp) {
      dm.soul.stamp(ctx, rows, cx, cy, s, col);
      return;
    }
    var h: any = rows.length, w = rows[0].length;
    var x0 = (cx - w * s / 2) | 0, y0 = (cy - h * s / 2) | 0;
    ctx.fillStyle = col;
    for (var r = 0; r < h; r++) for (var c = 0; c < w; c++)
      if (rows[r][c] === '#') ctx.fillRect(x0 + c * s, y0 + r * s, s, s);
  }

  /* One bullet. k picks the sprite (the draw map) and its radius. o adds
     optional fields: fuse (seconds), onEnd (runs when the bullet ends),
     prox (ends it when the soul is this close), acc (speed multiplier per
     second), vmax (speed cap), tag (for clearTag). The cap is dm.shot's. */
  function spawn(x, y, vx, vy, k, o) {
    var r = k === 2 ? HB.gigablast : k === 1 ? HB.fireblast : (k === 3 || k === 5) ? HB.hellblast : HB.dart;
    var c = k === 2 ? COL.dark : COL.brim;
    var n = bullets.length;
    if (dm.shot) dm.shot(bullets, x, y, vx, vy, r, c, k, 900);
    else if (n < 900) bullets.push({ x: x, y: y, vx: vx, vy: vy, r: r, c: c, k: k, age: 0 });
    if (bullets.length === n) return null;
    var b = bullets[n];
    NEU.scalAtk.rim(b);
    for (var key in o) if (o.hasOwnProperty(key)) b[key] = o[key];
    shotsFired++;
    return b;
  }

  /* Drop every bullet at once. Each fuse goes to 0 first: scal-attacks keeps
     its own list of tracked bullets for their flares and lets one go only
     when its fuse runs out, so a bullet dropped without that kept glowing,
     frozen, for the rest of the phase. */
  function dropBullets() { for (var i = 0; i < bullets.length; i++) bullets[i].fuse = 0; bullets = []; }

  var willCharge = false;
  var scalAnimState = 'idle', scalAnimFrame = 0, scalAnimTimer = 0, scalAnimPrevState = 'idle';

  /* The opening: she is quiet for the Sepulcher's 270 f delay, then the
     Sepulcher comes up (SupremeCalamitas.cs:341). Mode 'wall' is the name
     this lead-in has always had; no walls are fired in it any more. */
  function startLead() {
    mode = 'wall'; invuln = true;
    clearSched();
    sfxPlay('maelstrom');
    NEU.scalAtk.start();
    /* dev `skip` to a phase: start in it, not four transitions short of it
       (and not behind the opening worm either) */
    if (skipFrac && NEU.scalAtk.setLevel) {
      clearSpecials();
      NEU.scalAtk.setLevel(NEU.scalAtk.levelFor(skipFrac));
    }
  }

  function spawnSepulcher() {
    mode = 'fight'; invuln = true;
    /* Position marker only — movement, trail, act machine and darts
       all live in js/act4/scal-worm.js now. Everything else reads `sep`
       for truthiness alone (resolveTarget, moveMyShots, fightTick,
       draw's layer gate). */
    sep = { x: AX + AW / 2, y: AY + AH - 40 };
    if (NEU.scalWorm && scalWormReady) NEU.scalWorm.spawn(sep.x, sep.y);
    /* Ten immobile hearts in the two upper corners — SepulcherHead.cs and
       BrimstoneHeart.cs, read directly: NPC.damage = 0 on the head (it
       hurts nothing on touch) and the mod spawns ten hearts fixed at the
       arena's upper corners, not attached to the worm's body at all.
       They used to ride the body in a chain, which meant reaching one
       put the soul inside the head's own (invented, non-source) contact
       zone — you had to trade a hit to break a heart. Fixed corner
       positions make every heart reachable for free, same as the source. */
    hearts = [];
    for (var i = 0; i < 10; i++) {
      var left = i < 5, idx = i % 5;
      hearts.push({
        /* Eighteen HP: three melee slashes (6 each), which is the 3
           bolts the heart pool was sized for. One-shot hearts ended the
           phase before a single lap of the Sepulcher's script finished. */
        hp: 18,
        x: (left ? AX + 44 : AX + AW - 44) + (idx % 2 ? (left ? 18 : -18) : 0),
        y: AY + 46 + idx * 28
      });
    }
    say("* she is behind it. kill the hearts.");
  }

  /* ── the ring ───────────────────────────────────────────────────
     20% health: ten Supreme Soul Seekers on a rotating ring, and she is
     invulnerable until the last one dies (official wiki; the module in
     scal-seekers.js holds the source cites). She parks at arena centre
     for it — fightTick returns above her hover/orbit chain while ringOn,
     so nothing moves bx/by until the last seeker dies — which is what
     the source does anyway (she is immobile here), and her resting
     position (by = AY - 24) is ABOVE the frame, where a ring would not
     fit. */
  var ringOn = false;
  function startSeekers() {
    if (!NEU.scalSeekers) return;         /* module absent: skip the phase */
    ringOn = true; invuln = true; dropBullets();
    clearSched();
    bx = AX + AW / 2; by = AY + AH * 0.34;
    NEU.scalSeekers.spawn();
    sfxPlay('maelstrom');
    say("* she puts ten eyes between you and her.");
  }

  /* ── the brothers ───────────────────────────────────────────────*/
  /* 90 HP each (SCal rework; was 8). The volley clock and the step count. */
  var broT = 0, broStep = 0;
  /* the dev `skip` share this fight opened at (0 = a normal fight) */
  var skipFrac = 0;
  function startBrothers() {
    mode = 'brothers'; invuln = true; dropBullets();
    clearSched();
    bros = [
      { side: -1, x: broX('slash', -1), y: AY + AH / 2, hp: 90, t: 0, kind: 'slash', n: 0, dash: 0, dashTo: 0, enraged: false },
      { side:  1, x: broX('fist', 1), y: AY + AH / 2, hp: 90, t: 0, kind: 'fist', n: 0, dash: 0, dashTo: 0, enraged: false }
    ];
    broT = 1.0; broStep = 0;
    say("* she calls her brothers. she does not fight while they do.");
  }

  /* ── loop ───────────────────────────────────────────────────────*/
  function stepFn(now) {
    if (!running) return;   /* startDeath() owns the death loop; handing off here started a second one */
    requestAnimationFrame(stepFn);
    if (held) return;
    if (NEU.perf && !NEU.perf.paced(now)) return;
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    lastDt = dt;
    /* Hit-stop: hold the frame, keep rendering. Skipping the render
       too would read as a dropped frame rather than a held one. */
    if (NEU.juice && NEU.juice.frozen()) { drawSafe(now); return; }
    update(dt);
    drawSafe(now);
  }
  /* One bad frame must not end the fight. A draw that threw between a
     save() and its restore() (TwinCharge, scal-attacks.js) left the arena
     clip and the shake on this context for good: the HUD, her name and
     the dialogue never drew again. Setting the width drops every saved
     state; the view transform goes back on. */
  var drawFailed = false;
  function drawSafe(now) {
    try { draw(now); }
    catch (e) {
      cv.width = cv.width;
      var dpr = Math.min(devicePixelRatio || 1, 2);
      ctx.setTransform(dpr * VS, 0, 0, dpr * VS, 0, 0);
      ctx.imageSmoothingEnabled = false;
      if (!drawFailed) { drawFailed = true; if (window.console && console.error) console.error(e); }
    }
  }

  function update(dt) {
    /* The C strip slows the whole fight to a fifth. Cooldowns below run
       on this same scaled clock, so HEAL's 30 s is fight time. */
    if (stripOpen) dt *= STRIP_SCALE;
    t += dt; trackBanner();
    driftEmbers(dt);
    if (meleeCd > 0) meleeCd -= dt;
    if (shotCd > 0) shotCd -= dt;
    if (healCd > 0) {
      healCd -= dt;
      if (healCd <= 0) { healCd = 0; healToast = 1.6; if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick(); }
    }
    if (healToast > 0) healToast -= dt;
    for (var bi = booms.length - 1; bi >= 0; bi--) if ((booms[bi].t += dt) >= 0.8) booms.splice(bi, 1);

    /* Rage: PROXIMITY fills the bar (RipperUI's rage is earned by
       staying in the fight, so fastest point-blank ~10s, slowest at
       max range ~50s). A full bar is spent by z (activateRage) — it no
       longer spends itself, because a resource that fires without the
       player's say-so is a timer, not a choice. */
    if (!dying && (mode === 'fight' || mode === 'wall' || mode === 'brothers')) {
      var rd = Math.hypot(px - bx, py - by);
      var near = 1 - Math.min(1, rd / 420);
      /* Calamity wiki: the Rage Meter fills by proximity, bosses triple
         the rate, and a full bar takes 30s. 0.0333/s base x3 at
         point-blank = 10s close, 30s far. It does NOT drain here — a
         ratchet, by design decision, unlike the mod's 3.33%/s bleed. */
      rage = Math.min(1, rage + dt * 0.0333 * (1 + 2 * near));
    }
    if (rageModeT > 0) {
      rageModeT -= dt;
      if (rageModeT <= 0) { rageMode = 0; say('* the rage burns out. it wants to be earned again.'); }
    }
    /* the barrier is up until it takes a hit; the 30 s is a backstop */
    if (shieldT > 0) shieldT -= dt;
    /* Z held counts toward the fireball's hold (FIRE_HOLD); the release
       in keyup decides slash or fireball. */
    if (charging) chargeF += dt;
    /* null: her rage is her own, the shared bar stays out of it */
    dm.tick(F, dt, null);
    /* The sweep. Six per second converges in about half a second —
       fast enough to feel responsive, slow enough to read as charging. */
    var ease = Math.min(1, dt * 6);
    rageShown += (rage - rageShown) * ease;
    tpShown   += (tp   - tpShown)   * ease;

    if (myBeam) beamUpdate(dt);
    /* the C strip holds the soul still: arrows drive the menu instead */
    if (mode !== 'intro' && mode !== 'won' && !stripOpen) {
      var ox = px, oy = py;
      movePlayer(beamFiring() ? dt * 0.5 : dt);
      if (dt > 0) { pvx = (px - ox) / dt; pvy = (py - oy) / dt; }
    }
    if (inv > 0) inv -= dt;

    if (mode === 'intro') { if (t > TUNE.intro) startLead(); }
    else if (mode === 'wall') NEU.scalAtk.tick(dt);
    else if (mode === 'brothers') brothersTick(dt);
    else if (mode === 'break') breakTick(dt);
    else if (mode === 'fight') fightTick(dt);

    moveBullets(dt * dm.slow(F));
    moveMyShots(dt);
  }

  /* Blue soul is gravity: dm.move runs it when F.mode is 'blue', with
     the optional platforms a pattern sets on NEU.scalSoul. */
  function movePlayer(dt) {
    /* Bot tier: same steering as Polt, no auto strike (three-target funnel). */
    if (B.tier === 'bot') {
      dropAssistKeys();
      if (!keys.left && !keys.right && !keys.up && !keys.down) {
        var as = dm.assist(F, bullets, { AX: AX, AY: AY, AW: AW, AH: AH });
        keys.left = as.left; keys.right = as.right; keys.up = as.up; keys.down = as.down;
        assistSet.left = as.left; assistSet.right = as.right; assistSet.up = as.up; assistSet.down = as.down;
        assisting = as.left || as.right || as.up || as.down;
        if (as.dash) dm.key(F, { key: 'x' });
      }
    }
    F.x = px; F.y = py;
    dm.move(F, keys, dt, { AX: AX, AY: AY, AW: AW, AH: AH }, NEU.scalSoul.platforms);
    px = F.x; py = F.y;
  }

  /* One frame of the fight proper. The seekers' ring holds the attack clock;
     the Sepulcher does not: she orbits the soul while the worm is up, so the
     clock runs and her worm attack (scal-attacks.js) steps with it. */
  function fightTick(dt) {
    if (ringOn && NEU.scalSeekers) {
      /* She holds still; the ring is the attack. Both callbacks are the same
         ones the worm uses, so a graze and a hit take the same paths. */
      NEU.scalSeekers.setPlayer(px, py, pvx, pvy);
      NEU.scalSeekers.tick(dt);
      NEU.scalSeekers.tickDarts(dt, px, py,
        function () { grazedByBody = true; },
        function () { if (inv <= 0 && mode !== 'won') hitPlayer(); });
      if (!NEU.scalSeekers.alive()) {
        ringOn = false; invuln = false;
        say("* the eyes go out. she is exposed again.");
      }
      return;
    }
    if (sep) {
      /* Delegated worm: js/act4/scal-worm.js owns its movement and darts.
         Its body deals no contact damage (SepulcherHead.cs sets NPC.damage = 0). */
      if (NEU.scalWorm) {
        NEU.scalWorm.setPlayer(px, py);
        NEU.scalWorm.tick(dt);
        NEU.scalWorm.tickDarts(dt, px, py,
          function () { grazedByBody = true; },
          function () { if (inv <= 0 && mode !== 'won') hitPlayer(); });
      }
      if (!hearts.length) {
        sep = null; invuln = false;
        say("* she steps out from behind it.");
      }
    }
    /* the attack clock runs in every state that is not a body's own (the
       ring above). The worm's attack is the one stepping here while sep is up. */
    NEU.scalAtk.tick(dt);
  }

  /* ── the brothers' patterns ──────────────────────────────────────────
     Cataclysm is the fist (the brawler) and Catastrophe the slash (the
     blade). Each takes its three patterns in turn. The volleys alternate
     between them, and every third volley both fire together: a pincer from
     the two walls. */
  var BRO_PATS = { fist: ['pound', 'rocket', 'uppercut'], slash: ['crescent', 'dash', 'ring'] };
  function ringBurst(x, y, n, sp, a0, lk) {
    for (var i = 0; i < n; i++) {
      var a = a0 + i * Math.PI * 2 / n;
      spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0, { look: lk });
    }
  }
  /* the crescent turns back once, from where its fuse ended */
  function boomerang(b) { spawn(b.x, b.y, -b.vx * 0.9, -b.vy * 0.9, 0, { fuse: 0.8, look: 'slash' }); }
  function broAttack(b, pat) {
    var a = Math.atan2(py - b.y, px - b.x), i, k, q, gx, n, x, e = b.enraged ? 1 : 0;
    if (pat === 'pound') {
      /* ground pound: a ring of darts, then a slower one behind it */
      ringBurst(b.x, b.y, 14 + 4 * e, 220, 0, 'fist');
      later(function () { ringBurst(b.x, b.y, 8 + 4 * e, 130, Math.PI / 8, 'fist'); }, 400 - 100 * e);
    } else if (pat === 'rocket') {
      /* rocket fist: one fast bolt that bounces off the arena walls */
      spawn(b.x, b.y, Math.cos(a) * 340, Math.sin(a) * 340, 0, { bounce: 2 + e, fuse: 3.5 + e, look: 'fist' });
    } else if (pat === 'uppercut') {
      /* flame pillars: a column of darts rising where the soul is going */
      gx = px + pvx * 0.5;
      for (i = 0; i < 5 + 2 * e; i++) spawn(gx, AY + AH - 10 - i * 36, 0, -120, 0, { fuse: 1.1, look: 'fist' });
    } else if (pat === 'crescent') {
      /* crescent wave: seven slashes in an arc; each comes back once */
      for (k = -(3 + e); k <= 3 + e; k++)
        spawn(b.x, b.y, Math.cos(a + k * 0.14) * 260, Math.sin(a + k * 0.14) * 260, 0,
              { fuse: 0.8, onEnd: boomerang, look: 'slash' });
    } else if (pat === 'dash') {
      /* blade dash across to the far wall; the cross-cut of darts lands on
         the soul's row now, with a gap where the soul is */
      b.dashTo = broX(b.kind, b.x < AX + AW / 2 ? 1 : -1);
      b.dash = 0.35;
      for (x = AX + 10; x < AX + AW - 10; x += 26)
        if (Math.abs(x - px) > 40) spawn(x, py, 0, 0, 0, { fuse: 0.7 });
    } else if (pat === 'ring') {
      /* spinning swords: ten on a circle about the brother, closing in over 2.6 s */
      n = 10 + 2 * e;
      for (i = 0; i < n; i++) {
        q = i * Math.PI * 2 / n;
        spawn(b.x + Math.cos(q) * 150, b.y + Math.sin(q) * 150, 0, 0, 0,
              { fuse: 2.6, look: 'slash', orb: { cx: b.x, cy: b.y, a0: q, r0: 150, r1: 30, w: 2.2, T: 2.6 } });
      }
    }
  }
  function brothersTick(dt) {
    var i, b;
    /* the hover bob, and the blade's dash toward the far wall */
    for (i = 0; i < bros.length; i++) {
      b = bros[i];
      b.y += Math.sin(t * 1.6 + i) * 22 * dt;
      if (b.dash > 0) { b.dash -= dt; b.x += (b.dashTo - b.x) * Math.min(1, dt * 8); }
    }
    /* the volleys: one brother a turn every 1.1 s (0.7 s for a survivor, who
       also has the whole clock), and every third volley both at once */
    broT -= dt;
    if (broT <= 0 && bros.length) {
      broT = bros.length === 1 ? 0.7 : 1.1;
      broStep++;
      if (bros.length === 2 && broStep % 3 === 0) {
        for (i = 0; i < 2; i++) broAttack(bros[i], bros[i].kind === 'fist' ? 'rocket' : 'crescent');
      } else {
        b = bros[broStep % bros.length];
        broAttack(b, BRO_PATS[b.kind][b.n++ % 3]);
      }
    }

    /* Remove dead brothers */
    for (i = bros.length - 1; i >= 0; i--) {
      if (bros[i].hp <= 0) {
        var dead = bros.splice(i, 1)[0];
        if (NEU.juice) { NEU.juice.hit('large', { dx: dead.x - px, dy: dead.y - py }); NEU.juice.burst(dead.x, dead.y, 22, dead.kind === 'fist' ? COL.brimHi : COL.brim, 1.5); }
        /* Survivor enrages */
        if (bros.length === 1) {
          bros[0].enraged = true;
          if (NEU.juice) NEU.juice.hit('medium');
          if (NEU.sfx && NEU.sfx.stinger) NEU.sfx.stinger(1);
          dropBullets();
          say(dead.kind === 'fist' ? "* the brawler falls. the blade rages." : "* the blade falls. the brawler rages.");
        }
      }
    }

    if (!bros.length) {
      phase = 2; mode = 'fight'; invuln = false;
      if (NEU.sfx && NEU.sfx.stinger) NEU.sfx.stinger(2);
      say("* she laughs. that is the first noise she has made.");
      later(function () { if (running) say("* now she is trying."); }, 2200);
    }
  }

  /* One damage source for bullets and contact alike. A standing
     barrier eats the hit instead of you — one hit, then it is gone,
     and it does not hand you invulnerability for free. */
  function hitPlayer() {
    if (god || (NEU.cheat && NEU.cheat.god) || F.dashI > 0) return false;   /* a dash passes through; dev `god` (dev.js) */
    if (shieldT > 0) {
      shieldT = 0;
      inv = IFRAMES;
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
      if (NEU.juice) { NEU.juice.hit('small'); NEU.juice.burst(px, py, 8, '#B8E6FF'); }
      return false;
    }
    inv = IFRAMES;
    hp--;
    dm.hurt(F, px, py - 12);
    if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
    /* Taking a hit is a MEDIUM event. The player needs to feel it
       without the screen becoming unreadable mid-pattern. */
    if (NEU.juice) { NEU.juice.hit('medium', { dx: px - bx, dy: py - by }); NEU.juice.burst(px, py, 10, COL.soul); }
    if (hp <= 0) { startDeath(); return true; }
    return false;
  }

  /* One funnel for every TP gain, so the caps and the MAX state agree. */
  /* The four phases (gates at 75 / 45 / 25 % HP; the desperation stays
     in the last). Each has its own field, rim, storm and boss-bar frame,
     so a gate reads as a change of place, not just a flash. The music
     hears every change (NEU.music.bossPhase, guarded: music.js may load
     without it) and -1 when the fight ends, win, death or leave. */
  var PHASE_LOOK = [
    { field: '#14050A', rim: '#FF3A2A', hi: '#FFB070', storm: 0, hud: '#5A5468' },
    { field: '#1A0408', rim: '#FF6A1A', hi: '#FFC46A', storm: 1, hud: '#B8602E' },
    { field: '#1E0210', rim: '#E0204A', hi: '#FFA0B4', storm: 2, hud: '#D03048' },
    { field: '#280204', rim: '#FF2A1A', hi: '#FFFFFF', storm: 3, hud: '#FFC46A' }
  ];
  var ph = 0, phEnded = true, phMusic = -2;
  function setPh(n) {
    var raw = n | 0;
    n = Math.max(0, Math.min(3, raw));
    /* W14: the music hears the REAL phase — 4 is the enrage, a track of
       its own (music.js derives scal.4: +24 bpm, +8 root over scal.3).
       The palette index stays clamped to the four looks. */
    if (NEU.music && NEU.music.bossPhase && raw !== phMusic) {
      phMusic = raw;
      NEU.music.bossPhase('scal', raw);
    }
    if (n === ph && !phEnded) return;
    ph = n; phEnded = false;
  }
  function endPh() {
    if (phEnded) return;
    phEnded = true; phMusic = -1;
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('scal', -1);
  }

  /* VULNERABLE / INVULNERABLE: named once, for 1.4 s, each time her
     shield state flips. Static text on a dark plate (no flash, no
     motion), so it stays under reduced motion; the colours clear AA
     7:1 on the plate. */
  var BANNER_FONT = '32px "Determination Mono","Pixelify Sans",monospace', BANNER_LEN = 1.4;
  var shownInv = null, bannerTxt = '', bannerAt = -9;

  /* Bullet and blast glows go to a half-size buffer and are added on
     in one upscaled drawImage (wotg-visuals.md §7): a quarter of the
     fill, and pixelated on purpose with smoothing off. */
  var glowBuf = null;
  function glowCtx() {
    if (!glowBuf) glowBuf = document.createElement('canvas');
    var gw = cv.width >> 1, gh = cv.height >> 1;
    if (!gw || !gh) return null;
    if (glowBuf.width !== gw || glowBuf.height !== gh) { glowBuf.width = gw; glowBuf.height = gh; }
    var g = glowBuf.getContext && glowBuf.getContext('2d');
    if (!g) return null;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, gw, gh);
    var k = gw / VW; g.setTransform(k, 0, 0, k, 0, 0);
    return g;
  }
  function glowCol(b) {
    var lk = LOOK[b.look || b.tag];
    return lk ? lk.glow : b.k === 2 ? '#C03070' : '#FF4A2A';
  }
  function trackBanner() {
    if (mode !== 'intro' && invuln !== shownInv) {
      shownInv = invuln; bannerTxt = invuln ? 'INVULNERABLE' : 'VULNERABLE'; bannerAt = t;
    }
    if (bannerTxt && t - bannerAt >= BANNER_LEN) bannerTxt = '';
  }

  function addTp(v) { tp = Math.min(1, tp + v); }
  /* A new graze: the outline flash (never faster than 3 Hz), a tick,
     and the point for the view to draw. */
  function grazeFlash(x, y) {
    if (t - grazeAt < 0.34) return;
    grazeAt = t;
    F.grazeFlashT = 0.12;
    F.grazes.push({ x: x, y: y, t: t });
    if (F.grazes.length > 12) F.grazes.shift();
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
  }

  /* Bullets move, graze and hit. A bullet with a fuse ends when the fuse runs
     out, or at once when a proximity fuse reaches the soul. Its onEnd runs
     after the list is rebuilt, so the ring it drops is not lost. */
  function moveBullets(dt) {
    var keep = [], fire = [];
    for (var i = 0; i < bullets.length; i++) {
      var b = bullets[i];
      if (b.x >= AX && b.x <= AX + AW && b.y >= AY && b.y <= AY + AH) b.inside = true;
      b.age += dt;
      if (b.fuse !== undefined) {
        b.fuse -= dt;
        var pdx = px - b.x, pdy = py - b.y;
        var near = b.prox !== undefined && pdx * pdx + pdy * pdy < b.prox * b.prox;
        if (b.fuse <= 0 || near) { b.fuse = 0; if (b.onEnd) fire.push(b); continue; }
      }
      if (b.acc !== undefined) { var am = Math.pow(b.acc, dt); b.vx *= am; b.vy *= am; }
      if (b.vmax !== undefined) {
        var vs = Math.hypot(b.vx, b.vy);
        if (vs > b.vmax) { b.vx *= b.vmax / vs; b.vy *= b.vmax / vs; }
      }
      /* sprites face their travel; the flat ones keep the angle they had */
      if (b.vx * b.vx + b.vy * b.vy > 4) {
        b.rot = (b.k === 1 || b.k === 2 || b.k === 4)
          ? Math.atan2(b.vy, b.vx) + Math.PI / 2
          : Math.atan2(b.vy, b.vx);
      }
      if (b.orb) {
        /* a spinning sword: on a circle about its brother, its radius
           closing from r0 to r1 over its fuse (the Catastrophe ring) */
        var ou = Math.min(1, b.age / b.orb.T), oa = b.orb.a0 + b.orb.w * b.age;
        var orr = b.orb.r0 + (b.orb.r1 - b.orb.r0) * ou;
        b.x = b.orb.cx + Math.cos(oa) * orr; b.y = b.orb.cy + Math.sin(oa) * orr;
      } else { b.x += b.vx * dt; b.y += b.vy * dt; }
      /* a bouncing bolt (the Cataclysm rocket) turns off each wall it meets,
         for as many bounces as it has */
      if (b.bounce > 0 && (b.x < AX || b.x > AX + AW || b.y < AY || b.y > AY + AH)) {
        if (b.x < AX || b.x > AX + AW) { b.vx = -b.vx; b.x = Math.min(AX + AW, Math.max(AX, b.x)); }
        if (b.y < AY || b.y > AY + AH) { b.vy = -b.vy; b.y = Math.min(AY + AH, Math.max(AY, b.y)); }
        b.bounce--;
      }
      if (NEU.scalAtk.rim(b)) {
        /* the clamp that moved it ends the bullet. Its flare must not outlive
           it: zero the fuse the way dropBullets does, or scal-attacks keeps
           drawing a ghost hugging the wall until the fuse runs out. */
        if (b.fuse !== undefined) b.fuse = 0;
        if (b.onEnd) fire.push(b);
        continue;
      }
      /* a bullet that has been inside the box dies on crossing its border (B2);
         one that has not keeps the 60 px margin, so it can still fly in */
      var out = b.x < AX || b.x > AX + AW || b.y < AY || b.y > AY + AH;
      if (!out) b.inside = true;
      if ((out && b.inside) || b.x < AX - 60 || b.x > AX + AW + 60 || b.y < AY - 60 || b.y > AY + AH + 60) {
        /* leaving the arena ends the bullet AND its flare record */
        if (b.fuse !== undefined) b.fuse = 0;
        continue;
      }
      keep.push(b);
      if (inv <= 0 && mode !== 'won') {
        var dx = b.x - px, dy = b.y - py, rr = b.r + PLAYER_R;
        /* Graze region: the bullet's edge within 8 px of the soul's
           contact distance. The first entry pays GRAZE_PTS once per
           bullet (b.grazed is the per-bullet cooldown); staying in the
           region pays the per-second trickle every frame. */
        var gz = rr + GRAZE_PAD;
        if (dx * dx + dy * dy < gz * gz) {
          if (!b.grazed) { b.grazed = true; addTp(GRAZE_PTS); grazeFlash(b.x, b.y); }
          addTp(GRAZE_PTS * dt);
        }
        if (dx * dx + dy * dy < rr * rr && hitPlayer()) return;
      }
    }
    /* Body grazes latched during fightTick: continued trickle only. */
    if (grazedByBody) addTp(GRAZE_PTS * dt);
    grazedByBody = false;
    bullets = keep;
    for (var f = 0; f < fire.length; f++) fire[f].onEnd(fire[f]);
  }

  /* ── hitting her ────────────────────────────────────────────────
     Two strikes, both on Z. A tap (released before FIRE_HOLD) is the
     melee slash: the equipped melee's damage (Old Blade: 6), reach MELEE_R
     toward the nearest target. Holding Z to FIRE_HOLD and releasing throws
     a fireball: the equipped ranged's damage (Soul Fire: 4),
     homing, FIRE_CD cooldown. A landed fireball splits into 4 minis.
     BRIMSTONE, a laser, is in the C strip. */

  function startCharge() {
    if (charging || dying || mode === 'intro' || mode === 'won') return;
    charging = true; chargeF = 0;
  }

  /* Z released: a slash if it was a tap, a fireball if it was held. */
  function release() {
    if (!charging) return;
    charging = false;
    var held = chargeF;
    chargeF = 0;
    if (held < FIRE_HOLD) melee(); else fireball();
  }

  /* Target selection mirrors the old tryHit branch order exactly:
     the ring while it stands, hearts while the sepulcher stands, then
     the brothers, then her. */
  function resolveTarget() {
    var best = null, bd = Infinity;
    function pick(kind, ref, x, y, r) {
      var d = Math.hypot(px - x, py - y);
      if (d < bd) { bd = d; best = { kind: kind, ref: ref, x: x, y: y, r: r }; }
    }
    if (ringOn && NEU.scalSeekers && NEU.scalSeekers.alive()) {
      var ss = NEU.scalSeekers.seekers();
      for (var s = 0; s < ss.length; s++) pick('seeker', ss[s], ss[s].x, ss[s].y, 12);
      if (best) return best;
    }
    if (sep && hearts.length) {
      for (var i = 0; i < hearts.length; i++) pick('heart', hearts[i], hearts[i].x, hearts[i].y, 18);
      if (best) return best;
    }
    if (mode === 'brothers' && bros.length) {
      for (var j = 0; j < bros.length; j++) pick('bro', bros[j], bros[j].x, bros[j].y, HB.broReach);
      return best;
    }
    if (mode === 'fight' && !invuln) return { kind: 'her', ref: null, x: bx, y: by, r: 40 };
    return null;
  }

  function facingAng() { return (F.fx || F.fy) ? Math.atan2(F.fy, F.fx) : -Math.PI / 2; }

  /* The slash. Reach is MELEE_R from the soul to the target's edge; the
     arc is drawn toward the nearest target, or where you face. A landed
     slash gives +1 % TP. Cooldown MELEE_CD. */
  function melee() {
    if (meleeCd > 0 || dying || mode === 'intro' || mode === 'won') return;
    meleeCd = MELEE_CD;
    var tg = resolveTarget();
    var ang = tg ? Math.atan2(tg.y - py, tg.x - px) : facingAng();
    var sw = { x: px, y: py, ang: ang, t: 0, dur: 0.15, hit: false };
    F.swings.push(sw);
    var n0 = F.pops[F.pops.length - 1];   /* the newest pop before the hit */
    if (tg && Math.hypot(tg.x - px, tg.y - py) <= MELEE_R + tg.r &&
        damageTarget(tg.kind, tg.ref, MELEE_DMG)) {
      sw.hit = true;
      addTp(0.01);
      /* V: the true-melee feel. Sparks, a 3-frame hit-stop with a small
         shake leaning along the cut, and a big number (danmaku p.big). */
      slashSparks(tg.x, tg.y, ang);
      if (NEU.juice) NEU.juice.hit('medium', { shake: 0.16, dx: Math.cos(ang), dy: Math.sin(ang) });
      /* only a pop this hit pushed (a seeker hit pushes none) */
      /* a pop is new when the newest one is not the one we saw before (a full
         list shifts, so the length alone cannot tell) */
      var lp = F.pops[F.pops.length - 1];
      if (lp === n0) lp = null;
      if (lp) { lp.big = true; lp.c = '#E8FBFF'; }
    }
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
  }

  /* The fireball: a homing soul-fire shot. Cooldown FIRE_CD. */
  function fireball() {
    if (shotCd > 0 || dying || mode === 'intro' || mode === 'won') return;
    shotCd = FIRE_CD;
    var tg = resolveTarget();
    var ang = tg ? Math.atan2(tg.y - py, tg.x - px) : facingAng();
    myShots.push({ owner: 'soul', kind: 'fireball', x: px, y: py,
                   vx: Math.cos(ang) * 260, vy: Math.sin(ang) * 260,
                   r: 9, dmg: FIRE_DMG, age: 0, hitRefs: [] });
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
  }

  /* A landed fireball bursts into MINI_N minis, spread evenly. */
  function splitFire(s) {
    var base = Math.atan2(s.vy, s.vx);
    for (var k = 0; k < MINI_N; k++) {
      var a = base + k * Math.PI * 2 / MINI_N;
      myShots.push({ owner: 'soul', kind: 'mini', x: s.x, y: s.y,
                     vx: Math.cos(a) * MINI_SPEED, vy: Math.sin(a) * MINI_SPEED,
                     r: 5, dmg: MINI_DMG, age: 0, hitRefs: [] });
    }
  }

  /* BRIMSTONE laser, called from the strip after it has paid. Aim starts
     at the target (or where you face); beamUpdate turns it at BEAM_TURN. */
  function beamStart() {
    var tg = resolveTarget();
    myBeam = { x0: px, y0: py, ang: tg ? Math.atan2(tg.y - py, tg.x - px) : facingAng(),
               len: BEAM_LEN, t: 0, charge: 0, fire: 0, w: 2, n: 0 };
    if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
  }
  function beamFiring() { return !!myBeam && myBeam.charge >= BEAM_CHARGE; }
  function beamUpdate(dt) {
    var b = myBeam;
    if (dying) { myBeam = null; return; }
    b.t += dt; b.x0 = px; b.y0 = py;
    var tg = resolveTarget();
    if (tg) {
      var d = Math.atan2(tg.y - py, tg.x - px) - b.ang;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      var step = BEAM_TURN * dt;
      b.ang += Math.max(-step, Math.min(step, d));
    }
    if (b.charge < BEAM_CHARGE) {
      b.charge = Math.min(BEAM_CHARGE, b.charge + dt);
      b.w = 2 + 6 * b.charge / BEAM_CHARGE;
      return;
    }
    b.fire += dt; b.w = 8;
    var due = b.fire >= BEAM_FIRE ? BEAM_TICKS : Math.floor(b.fire / (BEAM_FIRE / BEAM_TICKS));
    for (; b.n < due; b.n++) beamHit(BEAM_TICK);
    if (b.fire >= BEAM_FIRE) myBeam = null;
  }
  /* One tick: every target within reach of the line takes dmg (pierces). */
  function beamHit(dmg) {
    var b = myBeam, dx = Math.cos(b.ang), dy = Math.sin(b.ang);
    function on(x, y, r) {
      var k = Math.max(0, Math.min(b.len, (x - b.x0) * dx + (y - b.y0) * dy));
      return Math.hypot(b.x0 + dx * k - x, b.y0 + dy * k - y) < r;
    }
    if (ringOn && NEU.scalSeekers && NEU.scalSeekers.alive()) {
      var ss = NEU.scalSeekers.seekers().slice();
      for (var s = 0; s < ss.length; s++) if (on(ss[s].x, ss[s].y, 12)) damageTarget('seeker', ss[s], dmg);
    }
    if (sep) {
      var hs = hearts.slice();
      for (var i = 0; i < hs.length; i++) if (on(hs[i].x, hs[i].y, 18)) damageTarget('heart', hs[i], dmg);
    }
    if (mode === 'brothers') {
      var bs = bros.slice();
      for (var j = 0; j < bs.length; j++) if (on(bs[j].x, bs[j].y, HB.broReach)) damageTarget('bro', bs[j], dmg);
    }
    if (mode === 'fight' && !invuln && on(bx, by, 40)) damageTarget('her', null, dmg);
  }

  function moveMyShots(dt) {
    for (var i = myShots.length - 1; i >= 0; i--) {
      var s = myShots[i];
      s.age += dt;
      var dead = s.age > (s.kind === 'mini' ? MINI_LIFE : 4);
      /* dt-correct version of moveBullets' speed-preserving steering
         kernel: rotate velocity toward the target without changing its
         magnitude, so homing curves instead of snapping. */
      if (!dead && (s.kind !== 'mini' || s.age > 0.3)) {
        var tg = resolveTarget();
        if (tg) {
          var dx = tg.x - s.x, dy = tg.y - s.y;
          var dist = Math.hypot(dx, dy);
          if (dist > 0.001) {
            var sp = Math.hypot(s.vx, s.vy) || 260;
            var k = Math.min(1, dt * 6);
            s.vx += (dx / dist * sp - s.vx) * k;
            s.vy += (dy / dist * sp - s.vy) * k;
          }
        }
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.x < AX - 40 || s.x > AX + AW + 40 ||
            s.y < AY - 80 || s.y > AY + AH + 60) dead = true;
      }
      /* Collisions mirror the melee gating: whatever a slash can touch,
         a shot can reach. The ring first: while she is shielded behind
         the seekers, a shot that touches one takes it. A buster passes
         through, hitting each target once (hitRefs). Any other shot
         stops at the first target it hits. */
      if (!dead) {
        if (ringOn && NEU.scalSeekers) {
          if (NEU.scalSeekers.hit(s.x, s.y, s.r)) { dead = true; s.hit = true; }
        } else if (sep) {
          for (var q = 0; q < hearts.length && !dead; q++) {
            if (s.hitRefs.indexOf(hearts[q]) >= 0) continue;
            if (Math.hypot(hearts[q].x - s.x, hearts[q].y - s.y) < 18 + s.r) {
              s.hitRefs.push(hearts[q]);
              damageTarget('heart', hearts[q], s.dmg);
              dead = !s.pierce; s.hit = true;
            }
          }
        } else if (mode === 'brothers') {
          for (var w = 0; w < bros.length && !dead; w++) {
            if (s.hitRefs.indexOf(bros[w]) >= 0) continue;
            if (Math.hypot(bros[w].x - s.x, bros[w].y - s.y) < HB.broReach + s.r) {
              s.hitRefs.push(bros[w]);
              damageTarget('bro', bros[w], s.dmg);
              dead = !s.pierce; s.hit = true;
            }
          }
        } else if (mode === 'fight' && !invuln && s.hitRefs.indexOf('her') < 0 &&
                   Math.hypot(bx - s.x, by - s.y) < 40 + s.r) {
          s.hitRefs.push('her');
          damageTarget('her', null, s.dmg);
          dead = !s.pierce; s.hit = true;
        }
      }
      if (dead) {
        if (s.hit && s.kind === 'fireball') splitFire(s);
        if (s.hitRefs.length || !s.pierce) shotRing(s.x, s.y, s.kind === 'buster');
        myShots.splice(i, 1);
      }
    }
  }

  /* One damage funnel for all three target kinds. Her phase gates run
     from here: each HP share she crosses calls NEU.scalAtk.gate, which
     starts the transition (scal-attacks.js, GATE and AFTER_PT). */
  function damageTarget(kind, ref, amount) {
    /* Returns true when the strike landed (a melee's +1 % TP needs it). */
    /* dev `dmg` multiplier (dev.js); absent or 1 is the normal fight */
    var eff = B.hit(amount) * (rageMode ? 2 : 1) * ((NEU.cheat && NEU.cheat.dmgMul) || 1);
    if (kind === 'seeker') {
      if (!NEU.scalSeekers || !NEU.scalSeekers.hit(ref.x, ref.y, 0)) return false;
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
      if (NEU.juice) { NEU.juice.hit('small'); NEU.juice.burst(ref.x, ref.y, 4, COL.brimHi); }
      return true;
    }
    if (kind === 'heart') {
      var hi = hearts.indexOf(ref);
      if (hi < 0) return false;
      ref.hp -= eff;
      dm.pop(F, ref.x, ref.y, eff);
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
      if (NEU.juice) { NEU.juice.hit('small'); NEU.juice.burst(ref.x, ref.y, 4, COL.brimHi); }
      if (ref.hp > 0) return true;         /* cracked, not broken */
      var hx = ref.x, hy = ref.y;
      hearts.splice(hi, 1);
      if (NEU.juice) NEU.juice.burst(hx, hy, 8, COL.brimHi);
      return true;
    }
    if (kind === 'bro') {
      if (bros.indexOf(ref) < 0) return false;
      /* the number shows the strike, not the 25% DR split: the brother's
         own bar still moves by the real amount */
      dm.pop(F, ref.x, ref.y, eff);
      /* 25% DR while both brothers alive */
      var dmg = (bros.length === 2 ? 0.75 : 1) * eff;
      ref.dmgAccum = (ref.dmgAccum || 0) + dmg;
      if (ref.dmgAccum >= 1) {
        var hits = Math.floor(ref.dmgAccum);
        ref.hp -= hits;
        ref.dmgAccum -= hits;
      }
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
      if (NEU.juice) { NEU.juice.hit('small'); NEU.juice.burst(ref.x, ref.y, 8, COL.brimHi); }
      /* Death handled in brothersTick */
      return true;
    }
    if (invuln || mode !== 'fight') return false;
    bossHP -= eff;
    dm.bossHit(F, bx, by, eff);
    if (NEU.sfx && NEU.sfx.hit) NEU.sfx.hit();
    /* Landing one is SMALL — it happens often, and shaking hard on
       every strike would drown out the phase transitions. */
    if (NEU.juice) { NEU.juice.hit('small'); NEU.juice.burst(bx, by, 7, COL.brimHi); }
    bossHP = Math.max(0, bossHP);
    NEU.scalAtk.gate(bossHP / bossMax);
    /* W14: 0% is not the end — the bar breaks, she explodes back into
       enrage, and the desperation gate still lands on schedule. Once the
       chain itself runs (level 4) 0% is just 0%: no second break, or a
       landed hit would buy an invulnerable bomb-clear every time. */
    var alvl = NEU.scalAtk && NEU.scalAtk.level ? NEU.scalAtk.level() : 0;
    if (bossHP <= 0 && mode === 'fight' && breakT < 0 && alvl < 4) startBreak();
    return true;
  }

  /* W14: her lines for the defeat. The shared box wears .tbox--cine, so
     the shattered arena keeps playing behind it instead of a black card. */
  var VICTORY_LINES = [
    '* she does not get up.',
    '* "...you win. this once."',
    '* the ash on the altar is still warm.'
  ];
  var winStage = 0, winT0 = 0, talkStarted = false;
  function cineOn() {
    var tb = document.getElementById('tbox');
    if (tb) tb.classList.add('tbox--cine');
  }
  function cineOff() {
    var tb = document.getElementById('tbox');
    if (tb) tb.classList.remove('tbox--cine');
  }
  function win() {
    mode = 'won'; running = false; dropBullets(); stripOpen = false; breakT = -1;
    /* nothing of the fight survives the verdict: no attack timers, no
       warnings, no desperation stage — same scrub startDeath() runs */
    if (NEU.scalAtk && NEU.scalAtk.reset) NEU.scalAtk.reset();
    /* the ring cannot outlive her: drop it so nothing ticks or draws
       into the victory lap */
    if (NEU.scalSeekers) NEU.scalSeekers.clear();
    ringOn = false;
    clearSched();
    if (NEU.juice) { NEU.juice.hit('huge', { colour: '#FF6B4A' });
                     NEU.juice.burst(bx, by, 60, COL.brim, 260); }
    if (NEU.save) { NEU.save.give('ashes'); NEU.save.flag('scal_dead', 1); }
    if (NEU.quest) { NEU.quest.mark('a4_scal'); NEU.quest.mark('a4_ashes'); }
    endPh();
    /* The shatter plays AFTER the save above, so a tab closed mid-beat
       keeps the kill. Seen once, it is skippable. */
    var seen = !!(NEU.save && NEU.save.flagged('scal_shatter'));
    if (NEU.save) NEU.save.flag('scal_shatter', 1);
    function after() {
      if (!active) return;
      /* beat 1: a breath on the shattered frame, then her dialogue */
      winStage = 1; winT0 = performance.now(); talkStarted = false;
      requestAnimationFrame(winStep);
    }
    if (NEU.juice && NEU.juice.shatter) {
      var k = cv.width / VW;
      NEU.juice.shatter({ canvas: cv, x: bx * k, y: by * k, skippable: seen, onDone: after });
    } else after();
  }

  function startDeath() {
    running = false; dying = performance.now(); stripOpen = false; breakT = -1;
    /* No state survives the death beat: bullets and hazards gone. */
    dropBullets();
    if (NEU.scalAtk && NEU.scalAtk.reset) NEU.scalAtk.reset();
    clearSched(); endPh();
    if (dm.resetDeath) dm.resetDeath();
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    requestAnimationFrame(deathStep);
  }

  function deathStep(now) {
    var ms = now - dying;
    if (!NEU.perf || NEU.perf.paced(now)) {
      if (NEU.gfx && NEU.gfx.on('scal')) {
        var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('scal');
        stage.removeChildren().forEach(function (ch) { ch.destroy({ children: true }); });
        stage.addChild(new pixi.Graphics().rect(0, 0, VW, VH).fill(COL.void_));
        framePixi(stage);
        var playingPixi = dm.deathPixi ? dm.deathPixi(stage, px, py, ms, COL.soul) : (ms <= 1700);
        gfx.present('scal', cv);
        if (!playingPixi) {
          dying = 0;
          if (msg) { msg.hidden = false;
            msg.innerHTML = '<b>she waits.</b><br>press ' + kn('z').toUpperCase() + ' to try again &middot; esc to leave'; }
          return;
        }
      } else {
        ctx.fillStyle = COL.void_; ctx.fillRect(0, 0, VW, VH);
        frame();
      var playing = dm.death ? dm.death(ctx, px, py, ms, COL.soul) : (ms <= 1700);
      if (!playing) {
        dying = 0;
        if (msg) { msg.hidden = false;
          msg.innerHTML = '<b>she waits.</b><br>press ' + kn('z').toUpperCase() + ' to try again &middot; esc to leave'; }
        return;
      }
      }
    }
    requestAnimationFrame(deathStep);
  }

  /* The verdict, staged: the shattered frame holds, a beat, then her
     dialogue over the still-running scene (.tbox--cine keeps it
     readable), then the end card. draw is not running here. */
  function winStep(now) {
    if (!active) return;
    if (!NEU.perf || NEU.perf.paced(now)) {
      if (NEU.gfx && NEU.gfx.on('scal')) {
        var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('scal');
        stage.removeChildren().forEach(function (ch) { ch.destroy({ children: true }); });
        stage.addChild(new pixi.Graphics().rect(0, 0, VW, VH).fill(COL.void_));
        framePixi(stage);
        if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) {
          NEU.glyph.drawPixi(stage, 'check', (AX + AW / 2 | 0) - 7, (AY + AH / 2 | 0) - 10, '#FF1E12');
        } else {
          scalTextPixi(stage, 'THE CALAMITY ENDS', (AX + AW / 2) | 0, (AY + AH / 2 - 10) | 0, '#FF1E12', 0.5, 0.5, 32);
        }
        gfx.present('scal', cv);
      } else {
        ctx.fillStyle = COL.void_; ctx.fillRect(0, 0, VW, VH);
        frame();
        ctx.font = BANNER_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FF1E12';
        if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'check', (AX + AW / 2 | 0) - 7, (AY + AH / 2 | 0) - 10);
        else ctx.fillText('THE CALAMITY ENDS', (AX + AW / 2) | 0, (AY + AH / 2 - 10) | 0);
      }
    }
    if (winStage === 1) {
      if (!talkStarted) {
        if (!NEU.talk) { winStage = 2; winT0 = now; }
        else if (now - winT0 >= 700) {
          talkStarted = true; cineOn();
          NEU.talk(VICTORY_LINES, 'scal');
        }
      } else if (!NEU.tboxOpen || !NEU.tboxOpen()) {
        cineOff(); winStage = 2; winT0 = now;
      }
    } else if (winStage === 2 && now - winT0 >= 600) {
      winStage = 3;
      if (msg) {
        msg.hidden = false;
        msg.innerHTML = '<b>she sits back down.</b><br>' +
          '"the small one was me. obviously."<br>' +
          'she leaves you a handful of ash.<br>' +
          '<small>esc to leave</small>';
      }
      /* 'static smash': stinger, no new audio file. */
      if (NEU.sfx && NEU.sfx.stinger) NEU.sfx.stinger(3);
    }
    requestAnimationFrame(winStep);
  }

  /* ── draw ───────────────────────────────────────────────────────*/
  function rect(c, x, y, w, h, d) {
    ctx.fillStyle = c;
    ctx.fillRect(x - d, y - d, w + d * 2, d); ctx.fillRect(x - d, y + h, w + d * 2, d);
    ctx.fillRect(x - d, y, d, h); ctx.fillRect(x + w, y, d, h);
  }
  /* The void: four stepped red bands towards the arena, the field, then
     the forcefield border, a dark rim, a brimstone line and a hot inner
     edge, breathing at 0.3 Hz (still under reduced motion). */
  function frame() {
    var w = VW, h: any = VH;
    for (var i = 0; i < 4; i++) {
      var g = 40 + i * 28;
      ctx.fillStyle = 'rgba(110,12,22,0.14)';
      ctx.fillRect((AX - g * 1.6) | 0, (AY - g) | 0, (AW + g * 3.2) | 0, (AH + g * 2) | 0);
    }
    var PL = PHASE_LOOK[ph]; ctx.fillStyle = PL.field; ctx.fillRect(AX, AY, AW, AH);
    for (var e = 0; e < embers.length; e++) {
      var m = embers[e], ex = (m.x * w + Math.sin(m.ph) * 6) | 0, ey = (m.y * h) | 0;
      ctx.fillStyle = m.s === 3 ? '#FFB050' : '#FF5A2A';
      ctx.globalAlpha = 0.35 + 0.4 * (1 - m.y);
      ctx.fillRect(ex, ey, m.s, m.s);
    }
    ctx.globalAlpha = 1;
    var br = rm() ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.9);
    ctx.globalAlpha = 0.1 + 0.1 * br; rect(PL.rim, AX - 6, AY - 6, AW + 12, AH + 12, 8);
    ctx.globalAlpha = 0.2 + 0.15 * br; rect(PL.rim, AX - 3, AY - 3, AW + 6, AH + 6, 3);
    ctx.globalAlpha = 1;
    rect(PL.rim, AX, AY, AW, AH, 3);
    rect(PL.hi, AX, AY, AW, AH, 1);
    var ob = NEU.scal && NEU.scal.box;
    if (ob) {
      ctx.globalAlpha = 0.45+0.4*Math.sin(t*9); ctx.strokeStyle = '#FF1E12'; ctx.lineWidth = 3;
      ctx.strokeRect(ob.x, ob.y, ob.w, ob.h); ctx.globalAlpha = 1;
    }
  }
  function rectPixi(g, c, x, y, w, h, d, alpha?) {
    g.rect(x - d, y - d, w + d * 2, d).rect(x - d, y + h, w + d * 2, d)
     .rect(x - d, y, d, h).rect(x + w, y, d, h)
     .fill({ color: c, alpha: alpha === undefined ? 1 : alpha });
  }
  function framePixi(root) {
    var pixi = NEU.gfx.pixi, w = VW, h: any = VH;
    var g = new pixi.Graphics();
    for (var i = 0; i < 4; i++) {
      var band = 40 + i * 28;
      g.rect((AX - band * 1.6) | 0, (AY - band) | 0, (AW + band * 3.2) | 0, (AH + band * 2) | 0)
       .fill({ color: '#6E0C16', alpha: 0.14 });
    }
    var PL = PHASE_LOOK[ph];
    g.rect(AX, AY, AW, AH).fill(PL.field);
    for (var e = 0; e < embers.length; e++) {
      var m = embers[e], ex = (m.x * w + Math.sin(m.ph) * 6) | 0, ey = (m.y * h) | 0;
      g.rect(ex, ey, m.s, m.s).fill({ color: m.s === 3 ? '#FFB050' : '#FF5A2A', alpha: 0.35 + 0.4 * (1 - m.y) });
    }
    var br = rm() ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.9);
    rectPixi(g, PL.rim, AX - 6, AY - 6, AW + 12, AH + 12, 8, 0.1 + 0.1 * br);
    rectPixi(g, PL.rim, AX - 3, AY - 3, AW + 6, AH + 6, 3, 0.2 + 0.15 * br);
    rectPixi(g, PL.rim, AX, AY, AW, AH, 3, 1);
    rectPixi(g, PL.hi, AX, AY, AW, AH, 1, 1);
    var ob = NEU.scal && NEU.scal.box;
    if (ob) {
      g.rect(ob.x, ob.y, ob.w, ob.h).stroke({ color: '#FF1E12', alpha: 0.45 + 0.4 * Math.sin(t * 9), width: 3 });
    }
    root.addChild(g);
  }

  /* Frame mapping from the mod source (SupremeCalamitas.cs): the
     sheet is 21 rows x 2 columns and frame.Y = frameCounter(0-5) +
     FrameType*6, so each FrameType is a 6-frame band that wraps
     into column 1 when it crosses row 20. Bands:
       0 UpwardDraft (idle)         — col 0 rows 0-5
       1 FasterUpwardDraft (dash)   — col 0 rows 6-11
       2 Casting                    — col 0 rows 12-17
       3 BlastCast (gigablast)      — col 0 rows 18-20, col 1 rows 0-2
       4 BlastPunchCast (P2 giga)   — col 1 rows 3-8
       5 OutwardHandCast (hellblast)— col 1 rows 9-14
       6 PunchHandCast (P2 hell)    — col 1 rows 15-20
     The old mapping here was invented from the row count alone and
     showed the wrong poses for every state. */
  function getScalAnim() {
    if (scalAnimState !== scalAnimPrevState) {
      scalAnimTimer = 0;
      scalAnimPrevState = scalAnimState;
    }
    /* Was a fixed 1/60 regardless of real frame time, so animation
       speed silently drifted with the display's actual refresh rate
       instead of following the simulation's own dt. */
    scalAnimTimer += lastDt;
    var st = scalAnimState;
    if (st === 'gigablast' && phase === 2) st = 'gigablast_p2';
    if (st === 'hellblast' && phase === 2) st = 'hellblast_p2';
    if (!BANDS[st]) st = 'idle';
    var b = BANDS[st], fps = TUNE.anim[st];
    var c = b.rev
      ? 5 - Math.floor(scalAnimTimer * fps) % 6
      : Math.floor(scalAnimTimer * fps) % 6;
    var fy = b.t * 6 + c;             // frame.Y, 0-41
    return { frame: fy % 21, col: (fy / 21) | 0 };
  }
  var BANDS = {
    idle:            { t: 0 },
    idle_fast:       { t: 1 },
    /* SupremeCalamitas.cs: the whole charging state — telegraph
       through dash — is one continuous FrameType.FasterUpwardDraft
       (confirmed in-file), band 1, the same band the dash itself
       uses. The telegraph used to sit on band 0 (idle), so the
       wind-up before every dash showed her standing still — the
       tracker's "melee attack sprites aren't used" for the half of
       the charge a player actually has time to read. Same band as
       `charging`, slower fps (TUNE.anim) so the wind-up still reads as distinct
       from the dash it leads into. */
    charge_telegraph:{ t: 1 },
    charging:        { t: 1 },
    charge_recovery: { t: 1, rev: true },
    casting:         { t: 2 },
    gigablast:       { t: 3 },
    gigablast_p2:    { t: 4 },
    hellblast:       { t: 5 },
    hellblast_p2:    { t: 6 }
  };

  /* the bar's phase ticks: one at each gate in damageTarget */
  var HUD_TICKS = [0.75, 0.45, 0.25];

  function draw(now) {
    if (NEU.gfx && NEU.gfx.on('scal')) { drawPixi(now); return; }
    var w = VW, h: any = VH;
    ctx.fillStyle = COL.void_; ctx.fillRect(0, 0, w, h);
    /* Everything between begin/end is shaken as one image. The draw
       code below has no idea it is happening, which is what keeps the
       shake off the simulation. */
    var shook = NEU.juice ? NEU.juice.begin(ctx, w, h) : false;
    var ak = auraK();
    if (ak) drawStorm(w, h, Math.min(7, ak));
    frame();
    look('under', ak, w, h);

    /* her */
    if (mode !== 'won') {
      var bodyKey = mode === 'intro' ? 'scalHood' : 'scal';
      var anim = (mode === 'intro') ? { frame: 0, col: 0 } : getScalAnim();
      if (ak) drawAura(ak);
      if (!sprite(bodyKey, bx, by, 2, 0, phase === 2, anim.col, anim.frame)) {
        ctx.fillStyle = '#FF00A0';
        ctx.fillRect((bx - 20) | 0, (by - 26) | 0, 40, 52);
      }
    } else {
      /* the drop. she is done; the sheet stays. */
      if (!sprite('ashes', bx, by + 34, 1, 0)) {
        ctx.fillStyle = COL.brim;
        ctx.fillRect((bx - 10) | 0, (by + 20) | 0, 20, 20);
      }
    }

    /* her shield. The mod summons the forcefield bubble and the two
       arcs around the charge telegraph; here it also marks the whole
       "she cannot be touched" state — walls, brothers, the worm. */
    if ((invuln || willCharge) && mode !== 'intro') {
      var shk = Math.sin(now / 160) * 3;
      sprite('scalShield', bx, by, 1.35, 0, false, 0, 0, 0.55);
      sprite('scalShieldTop', bx, by - 6 + shk, 1.15, 0);
      sprite('scalShieldBot', bx, by + 30 - shk, 1.15, 0);
    }

    NEU.scalAtk.draw(ctx);
    /* bullets are drawn clipped to the fight box (B2): the glow composite too */
    ctx.save(); ctx.beginPath(); ctx.rect(AX, AY, AW, AH); ctx.clip();
    var gl = (dm.glow && (bullets.length || booms.length)) ? glowCtx() : null;
    if (gl) {
      for (var gi = 0; gi < bullets.length; gi++)
        dm.glow(gl, bullets[gi].x, bullets[gi].y, Math.max(10, bullets[gi].r * 3) | 0, glowCol(bullets[gi]), 0.55);
      for (var gb = 0; gb < booms.length; gb++)
        dm.glow(gl, booms[gb].x, booms[gb].y, 56, '#FF5A2A', 1 - booms[gb].t / 0.8);
      var gop = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(glowBuf, 0, 0, glowBuf.width, glowBuf.height, 0, 0, VW, VH);
      ctx.globalCompositeOperation = gop;
    }
    for (var i = 0; i < bullets.length; i++) {
      var b = bullets[i], sz = (b.r * 2) | 0;
      /* k picks the sheet; everything else is a brimstone dart. */
      var key = b.k === 1 ? 'fireblast' : b.k === 2 ? 'gigablast'
              : (b.k === 3 || b.k === 5) ? 'hellblast' : 'dart';
      var sc = b.k === 1 ? 0.65 : b.k === 2 ? 0.75
            : (b.k === 3 || b.k === 5) ? 0.5 : 0.55;
      var brot = b.rot || 0;
      var lk = LOOK[b.look || b.tag];
      if (lk) {
        key = lk.key; sc = lk.sc;
        var va = Math.atan2(b.vy, b.vx);
        if (lk.spin === null) brot = 0;
        else if (b.vx || b.vy) brot = lk.key === 'scalDemon'
          ? Math.atan(b.vy / (b.vx || 1e-6)) : va + lk.spin;
      }
      /* CondemnationArrowSCal.PreDraw: a red line ahead of a fresh
         arrow for its first 20 f, swelling 0.3 -> 3 -> 0.3 */
      if (b.look === 'arrow' && b.age < 1 / 3) {
        var ak = Math.sin(Math.PI * b.age * 3), aa = Math.atan2(b.vy, b.vx);
        ctx.save(); ctx.beginPath(); ctx.rect(AX, AY, AW, AH); ctx.clip();
        ctx.strokeStyle = 'rgba(255,0,0,0.8)'; ctx.lineWidth = Math.max(1, Math.round(0.3 + 2.7 * ak));
        ctx.beginPath(); ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x + Math.cos(aa) * 1200, b.y + Math.sin(aa) * 1200); ctx.stroke();
        ctx.restore();
      }
      /* DemonicBomb.PreDraw: a hollow circle the size of the burst,
         purple pulsing to red over the last stretch of its fuse */
      if (b.tag === 'bomb' && b.fuse !== undefined && b.fuse < 1.6) {
        var bk = Math.min(1, (1.6 - b.fuse) / 0.4), hot = b.fuse < 0.6;
        ctx.strokeStyle = hot && Math.sin(t * 6.3) > 0 ? 'rgba(255,40,40,' + bk.toFixed(2) + ')'
                                                       : 'rgba(160,40,200,' + bk.toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(b.x | 0, b.y | 0, 56, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 1;
      }
      smoke(b);
      if (!gl && dm.glow) dm.glow(ctx, b.x, b.y, Math.max(10, b.r * 3) | 0, glowCol(b), 0.55);
      if (!sprite(key, b.x, b.y, sc, brot)) {
        ctx.fillStyle = b.c;
        ctx.fillRect((b.x - b.r) | 0, (b.y - b.r) | 0, sz, sz);
        if (b.k === 2) { ctx.fillStyle = COL.brimHi; ctx.fillRect((b.x - 3) | 0, (b.y - 3) | 0, 6, 6); }
      }
    }
    ctx.restore();
    for (var bm = 0; bm < booms.length; bm++) {
      var o = booms[bm];
      if (!gl && dm.glow) dm.glow(ctx, o.x, o.y, 56, '#FF5A2A', 1 - o.t / 0.8);
      sprite('scalBoom', o.x, o.y, 1.2, 0, false, 0, Math.min(7, (o.t / 0.1) | 0));
    }
    /* The player's homing shots (V5 phase 2). */
    for (var ms = 0; ms < myShots.length; ms++) {
      drawSoulShot(myShots[ms]);    /* soul fire: never SCal's own sheets */
    }
    /* BRIMSTONE: her own beam look (NEU.scalBeam.draw), soul palette.
       Charge = growing telegraph, fire = full beam, the last 0.15 s fades.
       Each damage tick kicks a small shake biased along the beam; juice
       gates it off under reduced motion, and tier small never flashes. */
    if (myBeam && NEU.scalBeam) {
      var mb = myBeam, bph = mb.charge < BEAM_CHARGE ? 'charge' : (mb.fire > BEAM_FIRE - 0.15 ? 'fade' : 'fire');
      NEU.scalBeam.draw(ctx, mb.x0, mb.y0, mb.ang, mb.len, 0.6,
        bph === 'charge' ? mb.charge / BEAM_CHARGE : bph === 'fade' ? (mb.fire - BEAM_FIRE + 0.15) / 0.15 : Math.min(1, mb.fire * 60 / 16),
        bph, 'soul');
      if (bph !== 'charge' && mb.shook !== mb.n && NEU.juice && NEU.juice.hit) {
        mb.shook = mb.n;
        NEU.juice.hit('small', { dx: Math.cos(mb.ang), dy: Math.sin(mb.ang), shake: 0.06 });
      }
    }
    drawRings(lastDt);
    if (sep && NEU.scalWorm) {
      /* The worm draws itself — segments, arms, tail, head, the dash
         telegraph line and ITS OWN DARTS (scal-worm.js draw() renders
         every dart it spawns). Same layer slot as the old inline
         renderer: in front of the bullets, behind the hearts below. */
      NEU.scalWorm.draw(now);
    }
    /* the ring draws itself — darts, then seekers with their glow
       stacked, same layer slot as the worm: in front of bullets,
       behind the hearts below */
    if (ringOn && NEU.scalSeekers) NEU.scalSeekers.draw(now);
    /* hearts ride ON the body — drawn after it, so the six of them
       read against the worm instead of disappearing under it. */
    for (var q = 0; q < hearts.length; q++) {
      var hx = hearts[q].x, hy = hearts[q].y;
      if (!sprite('heart', hx, hy, 0.45, 0)) {
        ctx.fillStyle = '#C2405F';
        ctx.fillRect((hx - 7) | 0, (hy - 7) | 0, 14, 14);
      }
    }
    /* the brothers, BRO_H tall, aura, trail and the wind-up pose of
       the volley about to fire (broNext) */
    var poses = broNext() || [];
    for (var r = 0; r < bros.length; r++) {
      var pz = null;
      for (var pq = 0; pq < poses.length; pq++) if (poses[pq].b === bros[r]) pz = poses[pq];
      drawBro(bros[r], pz);
    }

    dm.drawFlash(ctx, F, bx, by, 64);
    if (mode !== 'won') dm.drawFX(ctx, F, inv);
    for (var sw = 0; sw < F.swings.length; sw++) drawSwing(F.swings[sw]);
    drawSparks(lastDt);

    /* rage: the soul burns gold while it is up */
    if (rageMode > 0) {
      ctx.fillStyle = 'rgba(228,196,106,0.35)';
      ctx.beginPath();
      ctx.arc(px, py, 14 + Math.sin(now / 80) * 2, 0, Math.PI * 2);
      ctx.fill();
    }

    /* U2: the barrier ring, drawn over the soul so the shield reads
       as worn by her rather than painted on the arena. */
    if (shieldT > 0) {
      ctx.strokeStyle = 'rgba(184,230,255,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, 16 + Math.sin(now / 90) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    /* the fireball's charge: a ring that closes as Z is held */
    if (charging && chargeF > 0.05) {
      var fr = Math.min(1, chargeF / FIRE_HOLD);
      ctx.strokeStyle = fr >= 1 ? '#E8FBFF' : '#7FE6FF'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fr);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    if (NEU.juice) NEU.juice.drawParts(ctx, 1 / 60);
    if (NEU.juice) NEU.juice.end(ctx, shook);
    var rift = NEU.scalAtk.rift ? NEU.scalAtk.rift() : null;
    var off = rift ? splitOffset(rift.t / 60, rm()) : 0;
    if (off > 0) splitView(rift, off);
    look('over', ak, w, h);
    /* the fog sits over the soul too: a thin ring keeps it findable, bright in the blue section where it lies on the dark floor */
    if (ak && mode === 'fight') {
      ctx.save(); ctx.globalAlpha = 0.85; ctx.lineWidth = 2;
      ctx.strokeStyle = NEU.scalSoul && NEU.scalSoul.mode && NEU.scalSoul.mode() === 'blue' ? '#B8E6FF' : '#FFB0B0';
      ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    NEU.scalAtk.drawOuter(ctx);
    if (NEU.juice) NEU.juice.overlay(ctx, w, h);

    var fa = flashAlpha();
    if (fa > 0) { ctx.fillStyle = 'rgba(255,70,50,' + fa.toFixed(3) + ')'; ctx.fillRect(0, 0, w, h); }

    /* The shared HUD, outside the shake. Her bar DOES move — that is
       the difference between this fight and the one on the television.
       Ticks sit at every phase gate in damageTarget. */
    if (breakT < 0) dm.hud(ctx, F, { w: w, h: h, AY: AY, AH: AH,
                     /* her Infernum title; a phone's 230 px bar holds only her name */
                     name: (w < 560 ? 'Calamitas' : 'Supreme Witch, Calamitas') + (invuln && w >= 560 ? ' — shielded' : ''),
                     hp: bossHP, max: bossMax, invuln: invuln,
                     glitch: ph >= 3, ticks: HUD_TICKS,
                     php: hp, pmax: MAXHP, phase: phase,
                     tp: tpShown, rage: rageShown, rageOn: rageMode > 0, AX: AX });
    /* the phase's frame round her bar (dm.hud's bar sits at y 36) */
    var hbw = dm.barW ? dm.barW(w) : Math.min(480, w - 200);
    if (breakT < 0) rect(PHASE_LOOK[ph].hud, (((w - hbw) / 2) | 0) - 4, 32, hbw + 8, 20, 2);
    /* W14: the enrage states name themselves over the bar, and at 0% the
       bar's own frame breaks into shards (drawn over the empty bar). */
    var enl = enrageLabel();
    if (enl) {
      ctx.font = FONT_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = enl === 'ENRAGED' ? '#FF2A1A' : '#FFC46A';
      if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'fire', ((AX + AW / 2) | 0) - 7, 56);
      else ctx.fillText(enl, (AX + AW / 2) | 0, 56);
      ctx.textAlign = 'left';
    }
    if (breakT >= 0) drawBreak();
    if (bannerTxt) {
      /* a 24 px plate above the arena (y < AY - 8): the field stays clear */
      ctx.font = FONT_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      var bnw = (ctx.measureText(bannerTxt).width + 32) | 0, bnx = (AX + AW / 2) | 0;
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(bnx - (bnw >> 1), AY - 36, bnw, 24);
      ctx.fillStyle = bannerTxt === 'VULNERABLE' ? '#FFC46A' : '#B8E6FF';
      if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, bannerTxt === 'VULNERABLE' ? 'target' : 'shield', bnx - 7, AY - 32);
      else ctx.fillText(bannerTxt, bnx, AY - 32);
      ctx.textAlign = 'left';
    }
    drawBroBars(w);
    if (stripOpen || stripVis() > 0) drawStrip(ctx);
    if (healToast > 0) {
      ctx.font = FONT_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = '#B8FFD0';
      if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'heart', AX + AW / 2 - 7, AY - 56);
      else ctx.fillText('HEAL READY', AX + AW / 2, AY - 56);
      ctx.textAlign = 'left';
    }

    var dialY = AY + AH + 80;
    /* the key hint (#bhMsg) sits on the same line; it steps aside while
       she is talking so the two never print over each other */
    var talking = !!(line && now - lineT < 5200);
    var kh: any = keysHint || (keysHint = document.querySelector('#bh .bh__keys'));
    if (kh && kh.__v !== talking) { kh.__v = talking; kh.style.visibility = talking ? 'hidden' : ''; }
    if (talking) {
      ctx.fillStyle = COL.bone;
      ctx.font = '16px "Determination Mono","Pixelify Sans",monospace';
      if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, (/hearts/i.test(line) ? 'heart' : /eyes/i.test(line) ? 'eyes' : /rage|brothers/i.test(line) ? 'fire' : 'warning'), AX, dialY - 12);
      else ctx.fillText(line, AX, dialY, AW);
    }

    /* F3 hitbox debug */
    if (showHitboxes) {
      ctx.strokeStyle = '#00FF00'; ctx.lineWidth = 1;
      /* player */
      ctx.beginPath(); ctx.arc(px, py, PLAYER_R, 0, Math.PI * 2); ctx.stroke();
      /* SC */
      if (mode === 'fight' && !invuln) {
        ctx.strokeStyle = '#FF4444';
        ctx.beginPath(); ctx.arc(bx, by, 34, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#00FF00';
        ctx.beginPath(); ctx.arc(bx, by, 40, 0, Math.PI * 2); ctx.stroke();
      }
      /* bullets */
      for (var i = 0; i < bullets.length; i++) {
        var b = bullets[i];
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      }
      /* hearts */
      for (var q = 0; q < hearts.length; q++) {
        var h: any = hearts[q];
        ctx.beginPath(); ctx.arc(h.x, h.y, 18, 0, Math.PI * 2); ctx.stroke();
      }
      /* sepulcher */
      if (sep && NEU.scalWorm) {
        var wh = NEU.scalWorm.head();
        ctx.beginPath(); ctx.arc(wh.x, wh.y, 30, 0, Math.PI * 2); ctx.stroke();
      }
      /* brothers */
      for (var r = 0; r < bros.length; r++) {
        var br = bros[r];
        ctx.beginPath(); ctx.arc(br.x, br.y, HB.broReach, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  /* ── the real art ────────────────────────────────────────────────
     Every sheet is keyed in data/sheets.js. Her body gets a magenta
     fallback (a silently absent sprite gets mistaken for a logic bug
     and costs an hour); her projectiles keep their coloured squares
     so a missing file degrades to the old look rather than to a
     blob. Projectiles rotate to face travel — the sheets are drawn
     upright and Terraria spins them in code. */
  /* One blitter for the whole site, in data/sheets.js — see the note
     there. The local copy this replaces pinned source x at 0, which is
     why her two-column sheet drew as two overlapping women. */
  /* one options object for every sprite: sheetDraw reads it before it
     returns and keeps nothing, so the same object serves each call */
  var SPR = { scale: 1, rot: 0, glow: false, col: 0, frame: 0, alpha: undefined, glowKeys: undefined, now: 0 };
  function sprite(key, x, y, scale, rot, glow?, col?, frame?, alpha?, glowKeys?) {
    if (!NEU.sheetDraw) return false;
    SPR.scale = scale; SPR.rot = rot; SPR.glow = glow; SPR.col = col; SPR.frame = frame;
    SPR.alpha = alpha; SPR.glowKeys = glowKeys; SPR.now = performance.now();
    return NEU.sheetDraw(ctx, key, x, y, SPR);
  }
  function spritePixi(root, key, x, y, scale, rot, glow?, col?, frame?, alpha?, glowKeys?) {
    if (!NEU.sheetDrawPixi || !root) return false;
    SPR.scale = scale; SPR.rot = rot; SPR.glow = glow; SPR.col = col; SPR.frame = frame;
    SPR.alpha = alpha; SPR.glowKeys = glowKeys; SPR.now = performance.now();
    return NEU.sheetDrawPixi(root, key, x, y, SPR);
  }
  function stampPixi(root, rows, cx, cy, s, col) {
    if (dm.soul && dm.soul.stampPixi) {
      dm.soul.stampPixi(root, rows, cx, cy, s, col);
      return;
    }
    var h: any = rows.length, w = rows[0].length;
    var x0 = (cx - w * s / 2) | 0, y0 = (cy - h * s / 2) | 0;
    var g = new NEU.gfx.pixi.Graphics();
    for (var r = 0; r < h; r++) for (var c = 0; c < w; c++)
      if (rows[r][c] === '#') g.rect(x0 + c * s, y0 + r * s, s, s);
    g.fill(col);
    root.addChild(g);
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
  function drawPixi(now) {
    var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('scal');
    var w = VW, h: any = VH;
    stage.removeChildren().forEach(function (ch) { ch.destroy({ children: true }); });
    stage.addChild(new pixi.Graphics().rect(0, 0, w, h).fill(COL.void_));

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

    var ak = auraK();
    if (ak) drawStormPixi(shakeRoot, w, h, Math.min(7, ak));
    framePixi(shakeRoot);
    lookPixi(shakeRoot, 'under', ak, w, h);

    if (mode !== 'won') {
      var bodyKey = mode === 'intro' ? 'scalHood' : 'scal';
      var anim = (mode === 'intro') ? { frame: 0, col: 0 } : getScalAnim();
      if (ak) drawAuraPixi(shakeRoot, ak);
      if (!spritePixi(shakeRoot, bodyKey, bx, by, 2, 0, phase === 2, anim.col, anim.frame)) {
        shakeRoot.addChild(new pixi.Graphics().rect((bx - 20) | 0, (by - 26) | 0, 40, 52).fill('#FF00A0'));
      }
    } else {
      if (!spritePixi(shakeRoot, 'ashes', bx, by + 34, 1, 0)) {
        shakeRoot.addChild(new pixi.Graphics().rect((bx - 10) | 0, (by + 20) | 0, 20, 20).fill(COL.brim));
      }
    }

    if ((invuln || willCharge) && mode !== 'intro') {
      var shk = Math.sin(now / 160) * 3;
      spritePixi(shakeRoot, 'scalShield', bx, by, 1.35, 0, false, 0, 0, 0.55);
      spritePixi(shakeRoot, 'scalShieldTop', bx, by - 6 + shk, 1.15, 0);
      spritePixi(shakeRoot, 'scalShieldBot', bx, by + 30 - shk, 1.15, 0);
    }

    if (NEU.scalAtk.drawPixi) NEU.scalAtk.drawPixi(shakeRoot);

    var bulletClip = new pixi.Container();
    var bulletMask = new pixi.Graphics().rect(AX, AY, AW, AH).fill(0xffffff);
    bulletClip.addChild(bulletMask);
    bulletClip.mask = bulletMask;
    shakeRoot.addChild(bulletClip);
    if (dm.glowPixi && (bullets.length || booms.length)) {
      for (var gi = 0; gi < bullets.length; gi++)
        dm.glowPixi(bulletClip, bullets[gi].x, bullets[gi].y, Math.max(10, bullets[gi].r * 3) | 0, glowCol(bullets[gi]), 0.55);
      for (var gb = 0; gb < booms.length; gb++)
        dm.glowPixi(bulletClip, booms[gb].x, booms[gb].y, 56, '#FF5A2A', 1 - booms[gb].t / 0.8);
    }
    for (var i = 0; i < bullets.length; i++) {
      var b = bullets[i], sz = (b.r * 2) | 0;
      var key = b.k === 1 ? 'fireblast' : b.k === 2 ? 'gigablast'
              : (b.k === 3 || b.k === 5) ? 'hellblast' : 'dart';
      var sc = b.k === 1 ? 0.65 : b.k === 2 ? 0.75
            : (b.k === 3 || b.k === 5) ? 0.5 : 0.55;
      var brot = b.rot || 0;
      var lk = LOOK[b.look || b.tag];
      if (lk) {
        key = lk.key; sc = lk.sc;
        var va = Math.atan2(b.vy, b.vx);
        if (lk.spin === null) brot = 0;
        else if (b.vx || b.vy) brot = lk.key === 'scalDemon'
          ? Math.atan(b.vy / (b.vx || 1e-6)) : va + lk.spin;
      }
      if (b.look === 'arrow' && b.age < 1 / 3) {
        var ak2 = Math.sin(Math.PI * b.age * 3), aa = Math.atan2(b.vy, b.vx);
        bulletClip.addChild(new pixi.Graphics()
          .moveTo(b.x, b.y).lineTo(b.x + Math.cos(aa) * 1200, b.y + Math.sin(aa) * 1200)
          .stroke({ color: '#FF0000', alpha: 0.8, width: Math.max(1, Math.round(0.3 + 2.7 * ak2)) }));
      }
      if (b.tag === 'bomb' && b.fuse !== undefined && b.fuse < 1.6) {
        var bk = Math.min(1, (1.6 - b.fuse) / 0.4), hot = b.fuse < 0.6;
        bulletClip.addChild(new pixi.Graphics().circle(b.x | 0, b.y | 0, 56)
          .stroke({ color: hot && Math.sin(t * 6.3) > 0 ? '#FF2828' : '#A028C8', alpha: bk, width: 2 }));
      }
      smokePixi(bulletClip, b);
      if (!spritePixi(bulletClip, key, b.x, b.y, sc, brot)) {
        var bg2 = new pixi.Graphics();
        bg2.rect((b.x - b.r) | 0, (b.y - b.r) | 0, sz, sz).fill(b.c);
        if (b.k === 2) bg2.rect((b.x - 3) | 0, (b.y - 3) | 0, 6, 6).fill(COL.brimHi);
        bulletClip.addChild(bg2);
      }
    }
    for (var bm = 0; bm < booms.length; bm++) {
      var o = booms[bm];
      spritePixi(shakeRoot, 'scalBoom', o.x, o.y, 1.2, 0, false, 0, Math.min(7, (o.t / 0.1) | 0));
    }
    for (var ms = 0; ms < myShots.length; ms++) {
      drawSoulShotPixi(shakeRoot, myShots[ms]);
    }
    if (myBeam && NEU.scalBeam && NEU.scalBeam.drawPixi) {
      var mb = myBeam, bph = mb.charge < BEAM_CHARGE ? 'charge' : (mb.fire > BEAM_FIRE - 0.15 ? 'fade' : 'fire');
      NEU.scalBeam.drawPixi(shakeRoot, mb.x0, mb.y0, mb.ang, mb.len, 0.6,
        bph === 'charge' ? mb.charge / BEAM_CHARGE : bph === 'fade' ? (mb.fire - BEAM_FIRE + 0.15) / 0.15 : Math.min(1, mb.fire * 60 / 16),
        bph, 'soul');
      if (bph !== 'charge' && mb.shook !== mb.n && NEU.juice && NEU.juice.hit) {
        mb.shook = mb.n;
        NEU.juice.hit('small', { dx: Math.cos(mb.ang), dy: Math.sin(mb.ang), shake: 0.06 });
      }
    }
    drawRingsPixi(shakeRoot, lastDt);
    if (sep && NEU.scalWorm && NEU.scalWorm.drawPixi) NEU.scalWorm.drawPixi(shakeRoot, now);
    if (ringOn && NEU.scalSeekers && NEU.scalSeekers.drawPixi) NEU.scalSeekers.drawPixi(shakeRoot, now);
    for (var q = 0; q < hearts.length; q++) {
      var hx = hearts[q].x, hy = hearts[q].y;
      if (!spritePixi(shakeRoot, 'heart', hx, hy, 0.45, 0)) {
        shakeRoot.addChild(new pixi.Graphics().rect((hx - 7) | 0, (hy - 7) | 0, 14, 14).fill('#C2405F'));
      }
    }
    var poses = broNext() || [];
    for (var r = 0; r < bros.length; r++) {
      var pz = null;
      for (var pq = 0; pq < poses.length; pq++) if (poses[pq].b === bros[r]) pz = poses[pq];
      drawBroPixi(shakeRoot, bros[r], pz);
    }
    if (dm.drawFlashPixi) dm.drawFlashPixi(shakeRoot, F, bx, by, 64);
    if (mode !== 'won' && dm.drawFXPixi) dm.drawFXPixi(shakeRoot, F, inv);
    for (var sw = 0; sw < F.swings.length; sw++) drawSwingPixi(shakeRoot, F.swings[sw]);
    drawSparksPixi(shakeRoot, lastDt);
    if (rageMode > 0) {
      shakeRoot.addChild(new pixi.Graphics().circle(px, py, 14 + Math.sin(now / 80) * 2)
        .fill({ color: '#E4C46A', alpha: 0.35 }));
    }
    if (shieldT > 0) {
      shakeRoot.addChild(new pixi.Graphics().circle(px, py, 16 + Math.sin(now / 90) * 1.5)
        .stroke({ color: '#B8E6FF', alpha: 0.8, width: 3 }));
    }
    if (charging && chargeF > 0.05) {
      var fr = Math.min(1, chargeF / FIRE_HOLD);
      var cg = new pixi.Graphics();
      cg.moveTo(px, py - 12).arc(px, py, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fr)
        .stroke({ color: fr >= 1 ? '#E8FBFF' : '#7FE6FF', width: 2 });
      shakeRoot.addChild(cg);
    }
    if (NEU.juice) {
      drawJuicePartsPixi(shakeRoot, 1 / 60);
      NEU.juice.end(shakeShim, shook);
    }

    var rift = NEU.scalAtk.rift ? NEU.scalAtk.rift() : null;
    var off = rift ? splitOffset(rift.t / 60, rm()) : 0;
    if (off > 0) splitViewPixi(stage, rift, off);
    lookPixi(stage, 'over', ak, w, h);
    if (ak && mode === 'fight') {
      stage.addChild(new pixi.Graphics().circle(px, py, 10).stroke({
        color: NEU.scalSoul && NEU.scalSoul.mode && NEU.scalSoul.mode() === 'blue' ? '#B8E6FF' : '#FFB0B0',
        alpha: 0.85, width: 2
      }));
    }
    if (NEU.scalAtk.drawOuterPixi) NEU.scalAtk.drawOuterPixi(stage);
    if (NEU.juice) NEU.juice.overlay(ctx, w, h);

    var fa = flashAlpha();
    if (fa > 0) stage.addChild(new pixi.Graphics().rect(0, 0, w, h).fill({ color: '#FF4632', alpha: fa }));

    if (breakT < 0 && dm.hudPixi) dm.hudPixi(stage, F, { w: w, h: h, AY: AY, AH: AH,
      name: (w < 560 ? 'Calamitas' : 'Supreme Witch, Calamitas') + (invuln && w >= 560 ? ' — shielded' : ''),
      hp: bossHP, max: bossMax, invuln: invuln,
      glitch: ph >= 3, ticks: HUD_TICKS,
      php: hp, pmax: MAXHP, phase: phase,
      tp: tpShown, rage: rageShown, rageOn: rageMode > 0, AX: AX });
    var hbw = dm.barW ? dm.barW(w) : Math.min(480, w - 200);
    if (breakT < 0) {
      var hbg = new pixi.Graphics();
      rectPixi(hbg, PHASE_LOOK[ph].hud, (((w - hbw) / 2) | 0) - 4, 32, hbw + 8, 20, 2);
      stage.addChild(hbg);
    }
    var enl = enrageLabel();
    if (enl) {
      var ec = enl === 'ENRAGED' ? '#FF2A1A' : '#FFC46A';
      if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) NEU.glyph.drawPixi(stage, 'fire', ((AX + AW / 2) | 0) - 7, 56, ec);
      else scalTextPixi(stage, enl, (AX + AW / 2) | 0, 56, ec, 0.5, 0);
    }
    if (breakT >= 0) drawBreakPixi(stage);
    if (bannerTxt) {
      ctx.font = FONT_UI;
      var bnw = (ctx.measureText(bannerTxt).width + 32) | 0, bnx = (AX + AW / 2) | 0;
      stage.addChild(new pixi.Graphics().rect(bnx - (bnw >> 1), AY - 36, bnw, 24).fill({ color: '#000000', alpha: 0.85 }));
      var bc = bannerTxt === 'VULNERABLE' ? '#FFC46A' : '#B8E6FF';
      if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) {
        NEU.glyph.drawPixi(stage, bannerTxt === 'VULNERABLE' ? 'target' : 'shield', bnx - 7, AY - 32, bc);
      } else {
        scalTextPixi(stage, bannerTxt, bnx, AY - 32, bc, 0.5, 0);
      }
    }
    drawBroBarsPixi(stage, w);
    if (stripOpen || stripVis() > 0) drawStripPixi(stage);
    if (healToast > 0) {
      if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) NEU.glyph.drawPixi(stage, 'heart', AX + AW / 2 - 7, AY - 56, '#B8FFD0');
      else scalTextPixi(stage, 'HEAL READY', AX + AW / 2, AY - 56, '#B8FFD0', 0.5, 0);
    }

    var dialY = AY + AH + 80;
    var talking = !!(line && now - lineT < 5200);
    var kh: any = keysHint || (keysHint = document.querySelector('#bh .bh__keys'));
    if (kh && kh.__v !== talking) { kh.__v = talking; kh.style.visibility = talking ? 'hidden' : ''; }
    if (talking) {
      if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) {
        NEU.glyph.drawPixi(stage, (/hearts/i.test(line) ? 'heart' : /eyes/i.test(line) ? 'eyes' : /rage|brothers/i.test(line) ? 'fire' : 'warning'), AX, dialY - 12, COL.bone);
      } else {
        var dtTxt = scalTextPixi(stage, line, AX, dialY, COL.bone, 0, 0);
        if (dtTxt.width > AW) dtTxt.scale.x = AW / dtTxt.width;
      }
    }

    if (showHitboxes) {
      var dbg = new pixi.Graphics();
      dbg.circle(px, py, PLAYER_R).stroke({ color: '#00FF00', width: 1 });
      if (mode === 'fight' && !invuln) {
        dbg.circle(bx, by, 34).stroke({ color: '#FF4444', width: 1 });
        dbg.circle(bx, by, 40).stroke({ color: '#00FF00', width: 1 });
      }
      for (i = 0; i < bullets.length; i++) dbg.circle(bullets[i].x, bullets[i].y, bullets[i].r).stroke({ color: '#00FF00', width: 1 });
      for (q = 0; q < hearts.length; q++) dbg.circle(hearts[q].x, hearts[q].y, 18).stroke({ color: '#00FF00', width: 1 });
      if (sep && NEU.scalWorm) {
        var wh = NEU.scalWorm.head();
        dbg.circle(wh.x, wh.y, 30).stroke({ color: '#00FF00', width: 1 });
      }
      for (r = 0; r < bros.length; r++) dbg.circle(bros[r].x, bros[r].y, HB.broReach).stroke({ color: '#00FF00', width: 1 });
      stage.addChild(dbg);
    }

    gfx.present('scal', cv);
  }
  /* ── input ──────────────────────────────────────────────────────*/
  /* ── the C strip ───────────────────────────────────────────────
     Deltarune's TP menu. Time runs at STRIP_SCALE while it is open and
     the soul stands still. HEAL: +1 HP, no TP, 30 s of fight time
     between uses, and it stays on cooldown when the strip is reopened.
     BRIMSTONE: 50 % TP for a 1.2 s piercing laser, 70 damage. SOUL
     SHIELD: 32 % TP for a barrier that takes one hit. RAGE: free once
     the bar is full. Using any option closes the strip. There is no
     DEFEND: a free +16 % TP on a key press was the whole TP economy. */
  var FONT_UI = '16px "Determination Mono","Pixelify Sans",monospace';
  /* each row: its icon (7x7, '#' lit), its colour, whether it can be
     used now, the cost shown in TP orange when it can, and the reason
     shown in grey when it cannot. cost: the TP share it spends (for the
     gauge's preview). */
  var STRIP: any = [
    { name: 'HEAL', icon: 'heal', col: '#5CF08C', cost: 0,
      ok: function () { return healsOn && hp < MAXHP && healCd <= 0; },
      tag: function () { return 'FREE'; },
      why: function () { return !healsOn ? 'NO HEALS' : healCd > 0 ? 'WAIT ' + Math.ceil(healCd) + 's' : 'HP FULL'; } },
    { name: 'BRIMSTONE', fx: 'beam', icon: 'buster', col: '#FF6A2A', cost: 0.5,
      ok: function () { return tp >= 0.5; },
      tag: function () { return '50% TP'; },
      why: function () { return 'NEED 50%'; } },
    { name: 'SOUL SHIELD', fx: 'shield', icon: 'shield', col: '#8FD8FF', cost: 0.32,
      ok: function () { return tp >= 0.32 && shieldT <= 0; },
      tag: function () { return '32% TP'; },
      why: function () { return shieldT > 0 ? 'ALREADY UP' : 'NEED 32%'; } },
    { name: 'RAGE', icon: 'rage', col: '#E4C46A', cost: 0,
      ok: function () { return rage >= 1 && rageMode === 0; },
      tag: function () { return 'FREE'; },
      why: function () { return rageMode ? 'BURNING' : Math.floor(rage * 100) + '% FULL'; } }
  ];
  /* Spell presentation follows the same effects as kit.js. */
  var SPELL_LOOK = { nova: { icon: 'buster', col: '#C9A4FF' }, heal: { icon: 'heal', col: '#5CF08C' }, beam: { icon: 'buster', col: '#FF6A2A' }, shield: { icon: 'shield', col: '#8FD8FF' } };
  function equippedItem(slot) {
    return NEU.items.get(NEU.save.equipped(slot)) || NEU.items.get({ melee: 'blade', ranged: 'soulfire', spell1: 'brimstone', spell2: 'soulshield' }[slot]);
  }
  function spellRow(i, d) {
    var fx = d.fx, look = SPELL_LOOK[fx] || { icon: 'buster', col: COL.dim };
    var cost = d.stats.tp / 100, pct = Math.round(d.stats.tp) + '% TP', need = 'NEED ' + Math.round(d.stats.tp) + '%';
    STRIP[i] = { name: d.name.toUpperCase(), fx: fx, stats: d.stats, icon: look.icon, col: look.col, cost: cost,
      ok: function () { return !!SPELL_LOOK[fx] && tp >= cost && !(fx === 'shield' && shieldT > 0); },
      tag: function () { return pct; },
      why: function () { return !SPELL_LOOK[fx] ? 'NOT IN FIGHT' : fx === 'shield' && shieldT > 0 ? 'ALREADY UP' : need; } };
  }
  /* The save owns what is equipped, items.js owns the numbers. Read once
     per open: the loadout cannot change while the fight runs. Without
     save.js or items.js the Old Blade / Soul Fire / BRIMSTONE / SOUL SHIELD
     numbers above and in STRIP stand. */
  function loadGear() {
    if (!NEU.save || !NEU.items) return;
    var m = equippedItem('melee'), r = equippedItem('ranged');
    var s1 = equippedItem('spell1'), s2 = equippedItem('spell2');
    MELEE_DMG = m.stats.dmg; MELEE_CD = m.stats.cd;
    /* an item with no hold keeps the Soul Fire hold, so a tap is still a slash */
    FIRE_DMG = r.stats.dmg; FIRE_CD = r.stats.cd; FIRE_HOLD = r.stats.hold || 0.45;
    spellRow(1, s1); spellRow(2, s2);
  }
  /* the shared map (danmaku.js), as bullet and polt use it: arrows or wasd
     move, Shift is focus. A moved key reaches here under its default name. */
  var arrowName = dm.keyName;
  function useStrip(i) {
    var o = STRIP[i];
    if (!o.ok()) {
      say(i === 0 && hp >= MAXHP ? '* you are already whole.' : '* not now.');
      stripShake = performance.now();
      return;
    }
    if (i === 0) {
      hp += 1; healCd = HEAL_CD;
      if (NEU.juice) NEU.juice.burst(px, py, 10, '#B8FFD0');
      say('* a little warmth. one heart back.');
    } else if (o.fx === 'beam') {
      tp = Math.max(0, tp - o.cost); beamStart();
      say('* brimstone, from your own soul.');
    } else if (o.fx === 'shield') {
      tp = Math.max(0, tp - o.cost); shieldT = 30;
      say('* the barrier blooms. it will take one hit.');
    } else if (o.fx === 'nova') {
      tp = Math.max(0, tp - o.cost);
      for (var n = 0; n < o.stats.n; n++) {
        var a = n * Math.PI * 2 / o.stats.n;
        myShots.push({ owner: 'soul', kind: 'mini', x: px, y: py, vx: Math.cos(a) * MINI_SPEED, vy: Math.sin(a) * MINI_SPEED, r: 5, dmg: o.stats.dmg, age: 0, hitRefs: [] });
      }
    } else if (o.fx === 'heal') {
      tp = Math.max(0, tp - o.cost); hp = Math.min(MAXHP, hp + o.stats.heal);
    } else {
      rage = 0; rageMode = 1; rageModeT = 8;
      sfxPlay('giga-hit');
      if (NEU.juice) NEU.juice.burst(px, py, 14, '#E4C46A', 1.2);
      say('* rage. everything strikes twice.');
    }
    stripOpen = false;
  }
  var stripShake = -1e9;
  /* strip transition state: open/close anim, cursor glide, per-row fade, gauge lag band, full-TP sweep */
  var sAnim = null, sLast = 0, sDt = 0, selFrom = 0, selTo = 0, selAt = 0, rowA = [], tpLag = 0, tpFull = false, sweepAt = -1e9;
  function stripKey(e) {
    var k = e.key, d = arrowName(e);
    if (d === 'up' || d === 'left') stripSel = (stripSel + STRIP.length - 1) % STRIP.length;
    else if (d === 'down' || d === 'right') stripSel = (stripSel + 1) % STRIP.length;
    else if (k === 'z' || k === 'Z' || k === 'Enter') { useStrip(stripSel); return; }
    else if (k === 'x' || k === 'X' || k === 'c' || k === 'C') { stripOpen = false; return; }
    else return;
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
  }
  /* The TP menu in her colours, drawn with the shared look (NEU.kit.art): a
     chamfered brimstone rim, a slanted tab with the title, one row per action
     (icon, name, TP cost right-aligned in orange, or, dimmed, why it cannot be
     used), a stepped highlight the soul glides along, HP, and a segmented TP
     gauge that previews what the selected action would spend. It slides 12 px
     and scales 0.92 -> 1 in and out (one NEU.anim); reduced motion cuts all of
     it. Input acts on stripOpen at once, never on the animation. */
  var SCAL_T = { rim: '#8C1A22', acc: '#FF9E30' };
  function stripVis() {
    if (sAnim && sAnim.state !== null) return sAnim.state === 'open' ? sAnim.k : 1 - sAnim.k;
    return stripOpen ? 1 : 0;
  }
  function stripSync(now) {
    sDt = sLast && now - sLast < 100 ? (now - sLast) / 1000 : 0;   /* a gap means it was not drawn: restart the clock */
    sLast = now;
    if (!sAnim && NEU.anim) {
      sAnim = NEU.anim.make({ states: { closed: { dur: 0 }, open: { dur: 0 } },
        trans: { 'closed>open': { dur: 0.18, ease: 'backOut' }, 'open>closed': { dur: 0.18, ease: 'outCubic' } } });
      sAnim.set('closed');
    }
    if (sAnim) {
      /* a finished fight shows no strip, so it cuts instead of easing out */
      if (!running || dying || mode === 'won') sAnim.set('closed', true);
      else sAnim.set(stripOpen ? 'open' : 'closed');
      sAnim.step(sDt);
    }
    return stripVis();
  }
  function stripGlide(now, reduce) {
    var k = reduce || !selAt ? 1 : Math.min(1, (now - selAt) / 90);
    return selFrom + (selTo - selFrom) * (NEU.juice && NEU.juice.outCubic ? NEU.juice.outCubic(k) : k);
  }
  function drawStrip(ctx) {
    var art = NEU.kit && NEU.kit.art;
    if (!art) return;                          /* kit.js ships before this file; absent only in partial test pages */
    var now = performance.now(), v = stripSync(now), fa = Math.max(0, Math.min(1, v));
    var reduce = !!(NEU.juice && NEU.juice.reduced);
    if (fa <= 0) return;
    var i, o, y, can, sel, g, step, st;
    var rowH = 40, bw = Math.min(AW - 48, 464) | 0, bh = rowH * STRIP.length + 132;
    var bx = (AX + (AW - bw) / 2) | 0;
    var by = (AY + Math.max(40, (AH - bh) / 2) + (1 - v) * 12) | 0;
    var sc = 0.92 + 0.08 * v;
    var shake = now - stripShake < 180 && !reduce ? Math.round(Math.sin((now - stripShake) * 0.12) * 4) : 0;
    bx += shake;
    if (selTo !== stripSel) { selFrom = stripGlide(now, reduce); selTo = stripSel; selAt = now; }
    g = Math.max(0, Math.min(STRIP.length - 1, stripGlide(now, reduce)));
    ctx.fillStyle = 'rgba(4,0,2,' + (0.62 * fa).toFixed(2) + ')'; ctx.fillRect(AX, AY, AW, AH);
    ctx.save();
    ctx.globalAlpha = fa;
    if (sc !== 1) {
      ctx.translate(bx + bw / 2, by + bh / 2); ctx.scale(sc, sc); ctx.translate(-(bx + bw / 2), -(by + bh / 2));
    }
    art.frame(ctx, bx, by, bw, bh, SCAL_T);
    /* the title tab, sat on the top rim */
    ctx.font = FONT_UI; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    var title = 'TP  ACTIONS', tw = (ctx.measureText ? ctx.measureText(title).width : 120) + 24 | 0;
    art.tab(ctx, bx + 20, by - 12, tw, SCAL_T);
    ctx.fillStyle = '#FF9E30'; ctx.fillText(title, bx + 32, by - 8);
    /* a stepped highlight: three bands, hot at the cursor end; it and the soul ride the glide */
    y = Math.round(by + 28 + g * rowH);
    ctx.fillStyle = 'rgba(192,20,10,0.42)'; ctx.fillRect(bx + 12, y - 4, (bw - 24) * 0.34 | 0, 32);
    ctx.fillStyle = 'rgba(192,20,10,0.24)'; ctx.fillRect(bx + 12 + ((bw - 24) * 0.34 | 0), y - 4, (bw - 24) * 0.33 | 0, 32);
    ctx.fillStyle = 'rgba(192,20,10,0.12)'; ctx.fillRect(bx + 12 + ((bw - 24) * 0.67 | 0), y - 4, (bw - 24) * 0.33 | 0, 32);
    ctx.fillStyle = STRIP[stripSel].ok() ? '#FF3A1A' : '#5A5668'; ctx.fillRect(bx + 12, y - 4, 2, 32);
    stamp(['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
          bx + 28 + (reduce ? 0 : Math.round(Math.sin(now * 0.008) * 2)), y + 12, 2, COL.soul);
    for (i = 0; i < STRIP.length; i++) {
      o = STRIP[i]; y = by + 28 + i * rowH; can = o.ok(); sel = i === stripSel;
      /* a row that flips usable/unusable fades to 0.45 over 120 ms */
      st = can ? 1 : 0.45; step = 0.55 * sDt / 0.12;
      if (rowA[i] === undefined || reduce || Math.abs(st - rowA[i]) <= step) rowA[i] = st;
      else rowA[i] += can ? step : -step;
      ctx.globalAlpha = fa * rowA[i];
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(bx + 46, y - 1, 22, 22);
      art.icon(ctx, o.icon, bx + 57, y + 10, o.col);
      ctx.fillStyle = can && sel ? '#FFFF00' : '#FFFFFF';
      ctx.fillText(o.name, bx + 80, y + 2);
      ctx.globalAlpha = fa;
      ctx.textAlign = 'right';
      ctx.fillStyle = can ? '#FF9E30' : '#6A6480';
      ctx.fillText(can ? o.tag() : o.why(), bx + bw - 24, y + 2);
      ctx.textAlign = 'left';
      if (i === 0 && healCd > 0) {
        ctx.fillStyle = '#1A3A24'; ctx.fillRect(bx + 80, y + 21, 128, 3);
        ctx.fillStyle = '#5CF08C'; ctx.fillRect(bx + 80, y + 21, Math.round(128 * (1 - healCd / HEAL_CD)), 3);
      }
    }
    /* divider */
    var fy = by + 28 + STRIP.length * rowH + 4;
    ctx.fillStyle = '#3A1016'; ctx.fillRect(bx + 16, fy, bw - 32, 2);
    /* HP as hearts, TP as a number, then the gauge across the panel */
    ctx.fillStyle = '#C0BCC8'; if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'heart', bx + 24, fy + 10);
    else ctx.fillText('HP', bx + 24, fy + 14);
    /* Bot tier has 16 hearts; on a narrow strip pack them to stay inside the panel. */
    var heartStep = (bw - 90 < MAXHP * 16) ? Math.floor((bw - 90) / MAXHP) : 16;
    for (i = 0; i < MAXHP; i++) {
      stamp(['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
            bx + 66 + i * heartStep, fy + 22, 2, i < hp ? COL.soul : '#2A1A20');
    }
    ctx.textAlign = 'right'; ctx.fillStyle = '#FF9E30';
    ctx.fillText((NEU.glyph && NEU.glyph.compact() ? '' : 'TP ') + (tp >= 1 && !(NEU.glyph && NEU.glyph.compact()) ? 'MAX' : Math.floor(tp * 100) + '%'), bx + bw - 24, fy + 14);
    /* the TP gauge: cells across the panel, orange; the share the selected action
       would spend pulses pale (1.5 Hz) over the fill; a gain/drain band trails
       tp (80 ms constant); a gold sweep runs once when the bar first fills */
    var gx = bx + 24, gy = fy + 40, gw = bw - 48, cells = 25, cw = gw / cells, fill = tp * cells;
    var cost = STRIP[stripSel].ok() ? STRIP[stripSel].cost : 0;
    var blink = reduce ? 1 : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.009425));
    tpLag = reduce ? tp : tpLag + (tp - tpLag) * (1 - Math.exp(-sDt / 0.08));
    if (Math.abs(tp - tpLag) < 0.004) tpLag = tp;
    if (tp >= 1) { if (!tpFull) { tpFull = true; sweepAt = reduce ? -1e9 : now; } } else tpFull = false;
    ctx.fillStyle = '#3A1016'; ctx.fillRect(gx - 2, gy - 2, gw + 2, 16);
    for (i = 0; i < cells; i++) {
      var cx0 = Math.round(gx + i * cw), cx1 = Math.round(gx + (i + 1) * cw) - 2;
      var on = i < Math.floor(fill + 1e-6), spend = cost > 0 && on && i >= Math.floor((tp - cost) * cells + 1e-6);
      ctx.fillStyle = '#1E0E06'; ctx.fillRect(cx0, gy, cx1 - cx0, 12);
      if (on) {
        ctx.fillStyle = spend ? 'rgba(255,240,208,' + blink + ')' : (tp >= 1 ? '#FFD040' : '#FF9E30');
        ctx.fillRect(cx0, gy, cx1 - cx0, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(cx0, gy, cx1 - cx0, 3);
        ctx.fillStyle = 'rgba(90,0,0,0.35)'; ctx.fillRect(cx0, gy + 9, cx1 - cx0, 3);
      }
    }
    if (tpLag !== tp) {
      var ba = Math.round(gx + Math.min(tp, tpLag) * gw), bb = Math.round(gx + Math.max(tp, tpLag) * gw);
      ctx.globalAlpha = fa * 0.8; ctx.fillStyle = tpLag < tp ? '#FFFFFF' : '#5A0A14';
      ctx.fillRect(ba, gy, Math.max(1, bb - ba), 12); ctx.globalAlpha = fa;
    }
    var sk = (now - sweepAt) / 450;
    if (sk >= 0 && sk < 1 && tp >= 1) {
      var sx = Math.round(gx + sk * (gw + 16)) - 16, sa = Math.max(gx, sx), sb = Math.min(gx + gw, sx + 10);
      if (sb > sa) { ctx.globalAlpha = fa * 0.75; ctx.fillStyle = '#FFF3B0'; ctx.fillRect(sa, gy, sb - sa, 12); ctx.globalAlpha = fa; }
    }
    ctx.textAlign = 'left'; ctx.fillStyle = COL.dim;
    ctx.fillText(NEU.glyph && NEU.glyph.compact() ? NEU.glyph.key('z') + '  ·  ' + NEU.glyph.key('x') : kn('z') + ' use  ·  ' + kn('x') + ' back', bx + 24, fy + 64);
    ctx.textAlign = 'right'; ctx.fillStyle = '#5A5668';
    if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'graze', bx + bw - 40, fy + 61);
    else ctx.fillText('graze bullets for TP', bx + bw - 24, fy + 64);
    ctx.textAlign = 'left';
    ctx.restore();
  }
  function drawStripPixi(root) {
    var art = NEU.kit && NEU.kit.artPixi;
    if (!art || !NEU.gfx || !root) return;
    var pixi = NEU.gfx.pixi, now = performance.now(), v = stripSync(now), fa = Math.max(0, Math.min(1, v));
    var reduce = !!(NEU.juice && NEU.juice.reduced);
    if (fa <= 0) return;
    var i, o, y, can, sel, g, step, st;
    var rowH = 40, bw = Math.min(AW - 48, 464) | 0, bh = rowH * STRIP.length + 132;
    var bx = (AX + (AW - bw) / 2) | 0;
    var by = (AY + Math.max(40, (AH - bh) / 2) + (1 - v) * 12) | 0;
    var sc = 0.92 + 0.08 * v;
    var shake = now - stripShake < 180 && !reduce ? Math.round(Math.sin((now - stripShake) * 0.12) * 4) : 0;
    bx += shake;
    if (selTo !== stripSel) { selFrom = stripGlide(now, reduce); selTo = stripSel; selAt = now; }
    g = Math.max(0, Math.min(STRIP.length - 1, stripGlide(now, reduce)));
    root.addChild(new pixi.Graphics().rect(AX, AY, AW, AH).fill({ color: '#040002', alpha: Number((0.62 * fa).toFixed(2)) }));

    var panel = new pixi.Container();
    panel.alpha = fa;
    if (sc !== 1) {
      panel.pivot.set(bx + bw / 2, by + bh / 2);
      panel.position.set(bx + bw / 2, by + bh / 2);
      panel.scale.set(sc);
    }
    root.addChild(panel);

    art.frame(panel, bx, by, bw, bh, SCAL_T);
    var title = 'TP  ACTIONS';
    ctx.font = FONT_UI;
    var tw = (ctx.measureText ? ctx.measureText(title).width : 120) + 24 | 0;
    art.tab(panel, bx + 20, by - 12, tw, SCAL_T);
    scalTextPixi(panel, title, bx + 32, by - 8, '#FF9E30', 0, 0);

    y = Math.round(by + 28 + g * rowH);
    var hl = new pixi.Graphics();
    hl.rect(bx + 12, y - 4, (bw - 24) * 0.34 | 0, 32).fill({ color: '#C0140A', alpha: 0.42 });
    hl.rect(bx + 12 + ((bw - 24) * 0.34 | 0), y - 4, (bw - 24) * 0.33 | 0, 32).fill({ color: '#C0140A', alpha: 0.24 });
    hl.rect(bx + 12 + ((bw - 24) * 0.67 | 0), y - 4, (bw - 24) * 0.33 | 0, 32).fill({ color: '#C0140A', alpha: 0.12 });
    hl.rect(bx + 12, y - 4, 2, 32).fill(STRIP[stripSel].ok() ? '#FF3A1A' : '#5A5668');
    panel.addChild(hl);
    stampPixi(panel, ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
              bx + 28 + (reduce ? 0 : Math.round(Math.sin(now * 0.008) * 2)), y + 12, 2, COL.soul);

    for (i = 0; i < STRIP.length; i++) {
      o = STRIP[i]; y = by + 28 + i * rowH; can = o.ok(); sel = i === stripSel;
      st = can ? 1 : 0.45; step = 0.55 * sDt / 0.12;
      if (rowA[i] === undefined || reduce || Math.abs(st - rowA[i]) <= step) rowA[i] = st;
      else rowA[i] += can ? step : -step;
      var rowC = new pixi.Container();
      rowC.alpha = rowA[i];
      rowC.addChild(new pixi.Graphics().rect(bx + 46, y - 1, 22, 22).fill({ color: '#FFFFFF', alpha: 0.06 }));
      art.icon(rowC, o.icon, bx + 57, y + 10, o.col);
      scalTextPixi(rowC, o.name, bx + 80, y + 2, can && sel ? '#FFFF00' : '#FFFFFF', 0, 0);
      panel.addChild(rowC);
      scalTextPixi(panel, can ? o.tag() : o.why(), bx + bw - 24, y + 2, can ? '#FF9E30' : '#6A6480', 1, 0);
      if (i === 0 && healCd > 0) {
        var hcg = new pixi.Graphics();
        hcg.rect(bx + 80, y + 21, 128, 3).fill('#1A3A24');
        var hcw = Math.round(128 * (1 - healCd / HEAL_CD));
        if (hcw > 0) hcg.rect(bx + 80, y + 21, hcw, 3).fill('#5CF08C');
        panel.addChild(hcg);
      }
    }

    var fy = by + 28 + STRIP.length * rowH + 4;
    panel.addChild(new pixi.Graphics().rect(bx + 16, fy, bw - 32, 2).fill('#3A1016'));
    if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) NEU.glyph.drawPixi(panel, 'heart', bx + 24, fy + 10, '#C0BCC8');
    else scalTextPixi(panel, 'HP', bx + 24, fy + 14, '#C0BCC8', 0, 0);
    var heartStep = (bw - 90 < MAXHP * 16) ? Math.floor((bw - 90) / MAXHP) : 16;
    for (i = 0; i < MAXHP; i++) {
      stampPixi(panel, ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
                bx + 66 + i * heartStep, fy + 22, 2, i < hp ? COL.soul : '#2A1A20');
    }
    scalTextPixi(panel, (NEU.glyph && NEU.glyph.compact() ? '' : 'TP ') + (tp >= 1 && !(NEU.glyph && NEU.glyph.compact()) ? 'MAX' : Math.floor(tp * 100) + '%'),
                 bx + bw - 24, fy + 14, '#FF9E30', 1, 0);

    var gx = bx + 24, gy = fy + 40, gw = bw - 48, cells = 25, cw = gw / cells, fill = tp * cells;
    var cost = STRIP[stripSel].ok() ? STRIP[stripSel].cost : 0;
    var blink = reduce ? 1 : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.009425));
    tpLag = reduce ? tp : tpLag + (tp - tpLag) * (1 - Math.exp(-sDt / 0.08));
    if (Math.abs(tp - tpLag) < 0.004) tpLag = tp;
    if (tp >= 1) { if (!tpFull) { tpFull = true; sweepAt = reduce ? -1e9 : now; } } else tpFull = false;
    var gg = new pixi.Graphics();
    gg.rect(gx - 2, gy - 2, gw + 2, 16).fill('#3A1016');
    for (i = 0; i < cells; i++) {
      var cx0 = Math.round(gx + i * cw), cx1 = Math.round(gx + (i + 1) * cw) - 2, cellW = cx1 - cx0;
      var on = i < Math.floor(fill + 1e-6), spend = cost > 0 && on && i >= Math.floor((tp - cost) * cells + 1e-6);
      gg.rect(cx0, gy, cellW, 12).fill('#1E0E06');
      if (on) {
        if (spend) gg.rect(cx0, gy, cellW, 12).fill({ color: '#FFF0D0', alpha: blink });
        else gg.rect(cx0, gy, cellW, 12).fill(tp >= 1 ? '#FFD040' : '#FF9E30');
        gg.rect(cx0, gy, cellW, 3).fill({ color: '#FFFFFF', alpha: 0.28 });
        gg.rect(cx0, gy + 9, cellW, 3).fill({ color: '#5A0000', alpha: 0.35 });
      }
    }
    if (tpLag !== tp) {
      var ba = Math.round(gx + Math.min(tp, tpLag) * gw), bb = Math.round(gx + Math.max(tp, tpLag) * gw);
      gg.rect(ba, gy, Math.max(1, bb - ba), 12).fill({ color: tpLag < tp ? '#FFFFFF' : '#5A0A14', alpha: 0.8 });
    }
    var sk = (now - sweepAt) / 450;
    if (sk >= 0 && sk < 1 && tp >= 1) {
      var sx = Math.round(gx + sk * (gw + 16)) - 16, sa = Math.max(gx, sx), sb = Math.min(gx + gw, sx + 10);
      if (sb > sa) gg.rect(sa, gy, sb - sa, 12).fill({ color: '#FFF3B0', alpha: 0.75 });
    }
    panel.addChild(gg);

    scalTextPixi(panel, NEU.glyph && NEU.glyph.compact() ? NEU.glyph.key('z') + '  ·  ' + NEU.glyph.key('x') : kn('z') + ' use  ·  ' + kn('x') + ' back',
                 bx + 24, fy + 64, COL.dim, 0, 0);
    if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) NEU.glyph.drawPixi(panel, 'graze', bx + bw - 40, fy + 61, '#5A5668');
    else scalTextPixi(panel, 'graze bullets for TP', bx + bw - 24, fy + 64, '#5A5668', 1, 0);
  }
  /* X: a dash along the held arrows, or the way you face. */
  function dashKey() {
    if (dying || mode === 'intro' || mode === 'won') return;
    var ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    var iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (ix || iy) dm.dash(F, ix, iy); else dm.dash(F);
  }

  /* The blue soul, for the attacks. setMode('blue') turns on gravity,
     Up jumps (letting go early cuts the jump), and platforms is an
     optional array of { x, y, w } the soul can land on. */
  NEU.scalSoul = {
    setMode: function (m) { dm.soulMode(F, m); },
    mode: function () { return F.mode; },
    platforms: null
  };

  /* The victory box is modal: its confirm key follows the player's bindings
     through the same router every other dialogue uses (keys.js). */
  function routedTalkKey(e) {
    var key = e.key || '';
    if (NEU.keys && NEU.keys.route) {
      var r = NEU.keys.route(key, null);
      /* keep canonical X even when route marks the moved physical key swallowed */
      if (r.swallow && key.toLowerCase() !== 'x') return '';
      key = r.swallow ? 'x' : (r.to || key);
    }
    return key.length === 1 ? key.toLowerCase() : key;
  }

  addEventListener('keydown', function (e) {
    if (wrap.hidden || !NEU.scal.active || NEU.activeMinigame !== 'scal') return;
    if (e.key === 'F3') { showHitboxes = !showHitboxes; return; }
    if (e.key === 'Escape') {
      /* ESC works through the whole fight now. Leaving mid-fight costs
         the run, so that is the confirmed exit; the win and death
         screens are over and close clean. */
      if (mode === 'won' || dying) { close(); return; }
      if (NEU.engine && NEU.engine.confirmExit) {
        NEU.engine.confirmExit('Supreme Calamitas', close);
      } else { close(); }
      return;
    }
    /* the victory dialogue is modal: the bound confirm keys advance it
       and nothing else gets through while the box is up */
    if (NEU.tboxOpen && NEU.tboxOpen()) {
      var talkKey = routedTalkKey(e);
      if (talkKey === 'z' || talkKey === 'x' || talkKey === 'Enter') {
        e.preventDefault();
        if (NEU.talk && NEU.talk.ff) NEU.talk.ff();
      }
      return;
    }
    if (!running && !dying && !e.repeat && mode !== 'won' &&
        (e.key === 'z' || e.key === 'Z' || e.key === 'Enter')) {
      /* The document-level retry of the bullet minigame used to hear
         this too and restarted its own timer over the death screen. */
      e.preventDefault(); e.stopPropagation();
      open(); return;
    }
    if (!running || mode === 'intro') return;
    /* The C strip owns the keys while it is open. */
    if (stripOpen) { e.preventDefault(); stripKey(e); return; }
    var d = arrowName(e);
    if (d) {
      if (assisting) { dropAssistKeys(); assisting = false; }
      keys[d] = true; e.preventDefault(); return;
    }
    if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); if (!e.repeat) startCharge(); return; }
    if (e.key === 'x' || e.key === 'X') { e.preventDefault(); if (!e.repeat) dashKey(); return; }
    if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      if (!e.repeat && !dying) {
        stripOpen = true; stripSel = 0; keys = {};
        selFrom = selTo = 0; selAt = 0; tpLag = tp; rowA = []; sLast = 0;
        if (sAnim) sAnim.set('closed', true);          /* a stale open state must still animate in */
      }
    }
  });
  addEventListener('keyup', function (e) {
    /* Same three-condition guard as keydown — the old one checked only
       wrap.hidden, so a release could fire while another minigame held
       the input lock. */
    if (wrap.hidden || !NEU.scal.active || NEU.activeMinigame !== 'scal') return;
    var d = arrowName(e); if (d) keys[d] = false;
    if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); release(); }
  });
  /* A Shift (or arrow) let go outside the tab never sends its keyup, so the
     soul stayed slow, or kept walking, until the next press. */
  addEventListener('blur', function () { keys = {}; assisting = false; });

  /* ── the attack machine's hands (scal-attacks.js) ─────────────────
     Everything she does reaches the fight through this object. The getters
     are live, so the machine reads this frame's positions every frame. */
  var ADAPT = {
    get px() { return px; }, get py() { return py; },
    get bx() { return bx; }, get by() { return by; },
    get pvx() { return pvx; }, get pvy() { return pvy; },
    get AX() { return AX; }, get AY() { return AY; },
    get AW() { return AW; }, get AH() { return AH; },
    shot: spawn,
    clearAll: function () { dropBullets(); },
    clearTag: function (tag) { bullets = bullets.filter(function (b) { if (b.tag === tag) { b.fuse = 0; return false; } return true; }); },
    setBoss: function (x, y) { bx = x; by = y; },
    setHP: function (n) { bossHP = n; },
    level: function (n) { phase = n >= 2 ? 2 : 1; setPh(n); phaseFlash(); },
    boom: boom,
    anim: function (s) { scalAnimState = s; },
    willCharge: function (v) { willCharge = v; },
    invuln: function (v) { invuln = v; },
    shake: function (s) {
      if (!NEU.juice) return;
      /* large carries a 90 ms hit-stop and one 50 ms flash: the big beats only */
      /* the large beats lean the camera from her toward the soul */
      if (s === 'medium') NEU.juice.hit('medium');
      else if (s === 'large') NEU.juice.hit('large', { dx: px - bx, dy: py - by });
      else NEU.juice.hit('small');
    },
    sfx: function (n) { sfxPlay(n); },
    hit: function () { if (inv <= 0 && mode !== 'won') hitPlayer(); },
    dashI: function () { return F.dashI; },
    over: function () { return !running; },
    win: function () { win(); },
    special: function (kind) {
      if (kind === 'worm') spawnSepulcher();
      else if (kind === 'brothers') startBrothers();
      else startSeekers();
    },
    specialDone: function (kind) {
      if (kind === 'worm') return !sep;
      if (kind === 'brothers') return mode === 'fight' && !bros.length;
      return !ringOn;
    }
  };
  NEU.scalAtk.attach(ADAPT);

  /* debug hook: drop every special, then run one attack now */
  function clearSpecials() {
    sep = null; hearts = []; bros = []; ringOn = false; invuln = false; breakT = -1;
    if (NEU.scalSeekers) NEU.scalSeekers.clear();
    if (mode !== 'won') mode = 'fight';
  }

  /* ── open / close ───────────────────────────────────────────────*/
  var active = false;
  var keysOrig = null;
  /* the hint row, looked up once per open: the draw loop used to query it every frame */
  var keysHint = null;
  function open() {
    /* one tier latch for the whole fight; health and phase stay here */
    B.open('scal');
    MAXHP = NEU.diff ? NEU.diff.fpick([16, 12, 8, 7, 6, 4, 1]) : 8;
    /* a retry starts from a clean attack machine: the last attempt's beam,
       warnings and flares must not draw through the intro. startLead()
       builds the fresh one once the intro is over. */
    NEU.scalAtk.reset();
    active = true;
    NEU.activeMinigame = 'scal';
    wrap.hidden = false;
    document.body.classList.add('is-playing');
    if (NEU.quest) NEU.quest.lock(true);
    if (msg) msg.hidden = true;
    /* This wrapper's hint belongs to the bullet minigame ("survive 20s")
       and she shares the wrapper with it — say what this fight does. */
    var keysEl = document.querySelector('#bh .bh__keys');
    keysHint = keysEl;
    if (keysEl) {
      if (keysOrig === null) keysOrig = keysEl.innerHTML;
      keysEl.innerHTML = 'arrows / ' + kn('w') + kn('a') + kn('s') + kn('d') + ' move &middot; ' +
        kn('z') + ' slash (tap) / fireball (hold) &middot; ' +
        kn('x') + ' dash &middot; ' + kn('Shift') + ' focus &middot; ' + kn('c') + ' menu &middot; esc to leave';
    }
    layout();
    t = 0; hp = MAXHP; inv = 0; dropBullets(); keys = {}; booms = []; flashAt = -9;
    assisting = false; assistSet.left = assistSet.right = assistSet.up = assistSet.down = false;
    IFRAMES = B.iframes(dm.IFRAMES || 1.1);
    HEAL_CD = B.healCd(30); healsOn = B.heals();
    shownInv = null; bannerTxt = ''; endPh(); setPh(0);
    rage = 0; tp = 0; shieldT = 0;
    rageMode = 0; rageModeT = 0;
    rageShown = 0; tpShown = 0;
    stripOpen = false; stripSel = 0; healCd = 0; healToast = 0;
    selFrom = selTo = 0; selAt = 0; tpLag = 0; tpFull = false; sweepAt = -1e9; rowA = [];
    if (sAnim) sAnim.set('closed', true);
    meleeCd = 0; grazeAt = -9;
    myShots = []; charging = false; chargeF = 0; shotCd = 0; myBeam = null;
    willCharge = false;
    loadGear();
    /* 783: 540 (the rework's 720 cut by a quarter) raised 45 % after the player buffs (4-dmg split fireball, BRIMSTONE laser). The fight runs 4-5 minutes
       before desperation, with the attack pool, the bags and the combos
       filling it. Every phase gate in damageTarget is a FRACTION of bossMax,
       so they rescale for free, and core/music.js takes hpMax from the first
       reading per fight. */
    bossMax = B.hp(783); bossHP = bossMax; phase = 1; held = false; shotsFired = 0;
    pvx = 0; pvy = 0;
    /* dev `skip` to a phase (dev.js): start the boss at a share of its HP,
       once, so the next fight starts full again */
    skipFrac = 0;
    if (NEU.cheat && NEU.cheat.startFrac) {
      skipFrac = NEU.cheat.startFrac;
      bossHP = bossMax * skipFrac; NEU.cheat.startFrac = 0;
    }
    hearts = []; sep = null; bros = []; invuln = true; dying = 0; breakT = -1;
    ringOn = false;
    /* Hand the Sepulcher module its canvas + arena once per fight;
       close() clears the flag so a reopened fight re-inits fresh. The
       target closure reads bx/by live — she is what the worm charges. */
    if (NEU.scalWorm && !scalWormReady) {
      NEU.scalWorm.init({ ctx: ctx, AX: AX, AY: AY, AW: AW, AH: AH,
                          target: function () { return { x: bx, y: by }; } });
      scalWormReady = true;
    }
    /* Same once-per-fight handoff for the ring module; close() clears
       the flag so a reopened fight re-inits fresh. The target closure
       reads bx/by live — startSeekers parks her at arena centre and
       the ring spins around THAT. */
    if (NEU.scalSeekers && !seekersReady) {
      NEU.scalSeekers.init({ ctx: ctx, AX: AX, AY: AY, AW: AW, AH: AH,
                             target: function () { return { x: bx, y: by }; } });
      seekersReady = true;
    }
    /* built once: every open() used to make 24 new Audio elements */
    if (!SFX) preloadSfx();
    /* start her sheets in the intro: cold, her body drew as a magenta box */
    if (NEU.sheetReady) for (var wk in NEU.sheets) if (/^(scal|cat|sepul|soulS|dart|hellb|fireb|gigab)/.test(wk)) NEU.sheetReady(NEU.sheets[wk]);
    mode = 'intro';
    px = AX + AW / 2; py = AY + AH - 60;
    F = dm.fight(px, py, { dashCd: 0.8 });
    bx = AX + AW / 2; by = AY - 24;
    say('* the small one was not small.');
    running = true; last = performance.now();
    requestAnimationFrame(stepFn);
    if (NEU.kernel) NEU.kernel.push('scal');
  }
  function close() {
    var status = document.getElementById('scalTell');
    if (status) status.textContent = '';
    B.close('scal');
    active = false; running = false; dying = 0; stripOpen = false; breakT = -1;
    cineOff();
    if (NEU.talk && NEU.talk.close) NEU.talk.close();
    freeSplitTex();
    if (NEU.gfx) NEU.gfx.release('scal');
    if (NEU.kernel && NEU.kernel.current() === 'scal') NEU.kernel.pop();
    F.pops = []; endPh();
    var kh: any = document.querySelector('#bh .bh__keys');
    if (kh) { kh.__v = false; kh.style.visibility = ''; }
    clearSched();
    scalWormReady = false;
    seekersReady = false;
    NEU.scalAtk.reset();
    /* Guarded, like every other minigame's close() — an unconditional
       clear here could null out a DIFFERENT minigame's lock if close()
       ever ran after something else had already claimed the input lock
       (e.g. a quit racing an open elsewhere). */
    if (NEU.activeMinigame === 'scal') NEU.activeMinigame = null;
    wrap.hidden = true;
    document.body.classList.remove('is-playing');
    if (NEU.quest) NEU.quest.lock(false);
    /* her fight borrowed the bullet minigame's hint; give it back */
    if (keysOrig !== null) {
      var keysEl = document.querySelector('#bh .bh__keys');
      if (keysEl) keysEl.innerHTML = keysOrig;
      keysOrig = null;
    }
    /* Back to the room you came from, win or lose. */
    if (NEU.engine) NEU.engine.enter(NEU.save && NEU.save.flagged('scal_dead') ? 'b7_altar' : 'b8_arena',
                                     NEU.save && NEU.save.flagged('scal_dead') ? 'north' : 'west');
  }

  /* F8 opens the fight from anywhere — a dev command for testing the
     fight without re-walking the castle. */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'F8' && NEU.scal && !NEU.scal.active) {
      e.preventDefault();
      if (NEU.engine) NEU.engine.enter('b8_arena', 'west');
      open();
    }
  });

  if (NEU.kernel) NEU.kernel.register('scal', {
    tick: function (dt) {},
    open: open, close: close,
    running: function () { return running; },
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'scal' ? NEU.gfx.snapshot() : cv; }
  });

  NEU.scal = { open: open, close: close, TUNE: TUNE,
    /* her sounds for other screens (the difficulty menu's cuts): the same
       pooled, loudness-matched clips, loaded on first use */
    sfx: function (n) { if (!SFX) preloadSfx(); sfxPlay(n); },
               get running() { return running; },
               get active() { return active; },
               get hp() { return bossHP; },
               get php() { return hp; },
               get booms() { return booms.length; },
               get embers() { return embers; },
               get flashA() { return flashAlpha(); },
               get phase() { return phase; },
               get mode() { return mode; },
               get hearts() { return hearts.length; },
               get myBeam() { return myBeam; },
               get bros() { return bros.length; },
               /* live positions for the win-path test: it walks the
                  soul, and she and the worm move with the fight */
               get px() { return px; },
               get py() { return py; },
               get soulHP() { return hp; },
               get rage() { return rage; },
               /* test-only read (same class as wormSegs/wormAct): the
                  fixes8 drive refuses to fire during a doubling window
                  so its ladder taps stay exactly one point */
               get rageMode() { return rageMode; },
               get tp() { return tp; },
               get rageShown() { return rageShown; },
               get tpShown() { return tpShown; },
               get shieldT() { return shieldT; },
               get bx() { return bx; },
               get by() { return by; },
               get charging() { return !!NEU.scalAtk.beam(); },
               get wormBusy() { return NEU.scalWorm ? NEU.scalWorm.busy() : false; },
               get wormPos() { return sep && NEU.scalWorm ? NEU.scalWorm.head() : null; },
               get wormVel() {
                 var wh = sep && NEU.scalWorm ? NEU.scalWorm.head() : null;
                 return wh ? { vx: wh.vx, vy: wh.vy } : null;
               },
                get wormSegs() { return NEU.scalWorm ? NEU.scalWorm.segs() : []; },
                get wormAct() { return NEU.scalWorm ? NEU.scalWorm.act() : ''; },
                get wormDarts() { return NEU.scalWorm ? NEU.scalWorm.darts() : []; },
               get heartPos() { return hearts.map(function (h) { return { x: h.x, y: h.y }; }); },
               get seekers() { return NEU.scalSeekers ? NEU.scalSeekers.alive() : 0; },
               get seekerPos() { return NEU.scalSeekers ? NEU.scalSeekers.seekers() : []; },
               get seekerDarts() { return NEU.scalSeekers ? NEU.scalSeekers.darts() : []; },
               get broPos() { return bros.map(function (b) { return { x: b.x, y: b.y }; }); },
               get broHp() { return bros.map(function (b) { return b.hp; }); },
                get bullets() { return bullets.map(function (b) { return { x: b.x, y: b.y, r: b.r, vx: b.vx, vy: b.vy, look: b.look }; }); },
                get myShots() { return myShots.map(function (s) { return { x: s.x, y: s.y, vx: s.vx, vy: s.vy, r: s.r, owner: s.owner, kind: s.kind, dmg: s.dmg, pierce: !!s.pierce }; }); },
               /* A2 hooks: the strip, heal, the blue soul and the
                  melee arcs, for the tests and the view. */
               get stripOpen() { return stripOpen; },
               get stripSel() { return stripSel; },
               get healCd() { return healCd; },
               get meleeCd() { return meleeCd; },
               get shotCd() { return shotCd; },
               get swings() { return F.swings.map(function (s) { return { x: s.x, y: s.y, ang: s.ang, t: s.t, dur: s.dur, hit: s.hit }; }); },
               get grazes() { return F.grazes.slice(); },
               get soulY() { return py; },
               get soulX() { return px; },
               get broDash() { return bros.map(function (b) { return b.dash; }); },
               get floorY() { return AY + AH - 7; },
               /* the fight box (B2 tests: bullets clip and die on its border) */
               get box() { return { x: AX, y: AY, w: AW, h: AH }; },
               /* test-only: place the soul and her, and make the fight
                  strikeable (mode 'fight', not invulnerable) */
               arm: function (sx, sy, bx2, by2) {
                 mode = 'fight'; invuln = false; sep = null; hearts = []; bros = []; ringOn = false;
                 px = sx; py = sy; bx = bx2; by = by2; F.x = px; F.y = py;
               },
               bossMax: function () { return bossMax; },
               /* test-only: one hit on the soul (the caller owns god) and
                  one stationary bullet at (x, y) */
               hurtSoul: function () { return hitPlayer(); },
               shotAt: function (x, y, r, vx, vy) { bullets.push({ x: x, y: y, vx: vx || 0, vy: vy || 0, r: r, c: COL.brim, k: 0, age: 0 }); },
                /* test-only read (same class as wormSegs): the damage
                   numbers in flight, copied so a caller cannot write into
                   the live list */
                get _pops() { return F.pops.map(function (p) { return { x: p.x, y: p.y, y0: p.y0, n: p.n, age: p.age, c: p.c }; }); },
                /* the shared feel state (core/danmaku.js), for tests */
                get feel() { return F; },
                get level() { return NEU.scalAtk.level(); },
                get attack() { return NEU.scalAtk.attack(); },
                get lastAttack() { return NEU.scalAtk.last(); },
                get sub() { return NEU.scalAtk.sub(); },
                get invuln() { return invuln; },
                setInvuln: function (v) { invuln = !!v; },
                get ph() { return ph; },
                /* W14 test hooks: the escalating aura, the enrage
                   label, and her current quip line */
                get aura() { return auraK(); },
                get enrage() { return enrageLabel(); },
                get line() { return line; },
                win: function () { win(); },
                get phaseLook() { return PHASE_LOOK; },
                get broCol() { return BRO_COL; },
                get banner() { return bannerTxt; },
                get ctx() { return ctx; },
                get shots() { return shotsFired; },
                get attacks() { return NEU.scalAtk.names(); },
                force: function (name) { clearSpecials(); return NEU.scalAtk.force(name); },
                hold: function (v) { held = !!v; },
                invincible: function (v) { god = !!v; },
                simulate: function (sec) {
                  var n = Math.round(sec * 60);
                  for (var i = 0; i < n && running; i++) update(1 / 60);
                },
                hurtBoss: function (n) { damageTarget('her', null, n); },
                /* test-only: put the soul where a test needs it */
                placeSoul: function (x, y) { px = x; py = y; },
                hurtBro: function (i, n) { if (bros[i]) bros[i].hp -= n; },
                /* dev console (dev.js): set the soul's HP, its TP, or top it up */
                setHp: function (n) { hp = Math.max(0, Math.min(MAXHP, n | 0)); },
                setTp: function (n) { tp = Math.max(0, Math.min(100, +n || 0)) / 100; },
                heal: function () { hp = MAXHP; },
                /* V: test-only, one frame drawn now; the view scale */
                drawFrame: function () { draw(performance.now()); },
                scaleFor: scaleFor,
                splitOffset: splitOffset,
                get view() { return { s: VS, w: VW, h: VH }; },
                broDrawH: BRO_H,
                get broLabels() { return bros.map(function (b) { return BRO_NAME[b.kind]; }); } };
})();
