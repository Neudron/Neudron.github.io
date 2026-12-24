/* boss-exo.js — Exo Mech select, gates, shared fight.
   Gates: ExoMechManagement.cs:55-59. Phase: cs:123-144.
   Complement at life < 0.5: ThanatosHeadBehaviorOverride.cs:200-208.
   Final mech when the complement is under half: cs:210-215.
   Initial mech DR while that complement is above half: cs:225-229.
   Open vents take damage. Closed vents do not.
   ThanatosSegmentBehaviorOverride.cs:86-110. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  /* The live page loads core/boss.js; a lone-file harness keeps identity
     values so the recorded Medium frames do not move. */
  var ident = function (n) { return n; };
  var B = NEU.boss || { open: function (n) { return n; }, close: function () {},
    hp: ident, playerHp: ident, hit: ident, healCd: ident,
    heals: function () { return true; }, dbg: function () {}, dbgT: function () {} };
  var dbg = B.dbg || function () {}, dbgT = B.dbgT || function () {};
  var wrap = document.getElementById('exo');
  if (!wrap) { NEU.exo = { open: function () {}, state: {} }; return; }
  var cv: any = document.getElementById('exoCanvas');
  var ctx = cv && cv.getContext ? cv.getContext('2d') : null;
  var pickEl = document.getElementById('exoPick');
  var vulnEl = document.getElementById('exoVuln');
  var hudEl = document.getElementById('exoHud');
  var ORDER = ['thanatos', 'ares', 'twins'];
  var LABEL = { thanatos: 'Thanatos', ares: 'Ares', twins: 'Artemis and Apollo' };
  /* ExoMechManagement.cs:55-57 */
  var P2 = 0.85, P3 = 0.625, P4 = 0.5;
  var MAX = 1000;
  var REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var F = NEU.danmaku && NEU.danmaku.fight ? NEU.danmaku.fight(400, 300) : { x: 400, y: 300, fx: 0, fy: -1 };
  var box = { AX: 20, AY: 20, AW: 760, AH: 500 };
  var mechs: any = {};
  var bodies = {
    thanatos: { id: 'thanatos', x: 0, y: 0, r: 28 },
    ares: { id: 'ares', x: 0, y: 0, r: 40 },
    twins: { id: 'twins', x: 0, y: 0, r: 24 }
  };
  var i, mode = 'select', sel = 0, phase = 0, acc = 0, fightFrame = 0;
  var initialId = null, compId = null, finId = null;
  var compSummoned = false, finSummoned = false, overdriveOpen = false;
  var playerHp = 6, playerMax = 6, musicPhase = -1, kit = null, held = {}, god = false;
  var practice = false;   /* chain already cleared: re-entry is practice, writes nothing */
  var paused = false;     /* P1-13: Esc/blur pause (shared overlay panel), like Scal/Polt */
  var gates = [], gateSeen = { a: 0, b: 0, c: 0 };
  var lastVuln = null, lastHud = null, hudTxt = '', capText = '', capT = 0;
  var state = {
    mode: 'select', primary: null, complement: null, final: null,
    phase: 1, hp: MAX, max: MAX, ratio: 1, attack: null, vents: false,
    vulnerable: false, telegraph: null, hazard: null, frame: 0, parallax: 0,
    compRatio: 1, playerHp: 6, pmax: 6, overdrive: false, gates: gates, practice: false,
    combo: null, comboTelegraph: null, comboHazard: null
  };

  for (i = 0; i < ORDER.length; i++) mechs[ORDER[i]] = { hp: MAX, max: MAX, alive: false };

  function layout() {
    var w = window.innerWidth || 800, h = window.innerHeight || 600;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var ar;
    if (cv && ctx) {
      cv.width = (w * dpr) | 0;
      cv.height = (h * dpr) | 0;
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
    }
    ar = NEU.danmaku && NEU.danmaku.arenaFor ? NEU.danmaku.arenaFor(w, h) : null;
    if (ar) { box.AX = ar.AX; box.AY = ar.AY; box.AW = ar.AW; box.AH = ar.AH; }
    else { box.AX = 20; box.AY = 40; box.AW = 760; box.AH = 480; }
    /* keep the arena floor above the floating TP strip (#tphud: bottom 24px + 80px tall + 8px gap)
       Only when the strip is shown; jsdom boots without tphud.js. */
    var strip: any = document.getElementById('tphud');
    if (strip && !strip.__vjWatch && typeof MutationObserver !== 'undefined') {
      strip.__vjWatch = true;
      new MutationObserver(function () { if (!wrap.hidden && !strip.hidden) layout(); })
        .observe(strip, { attributes: true, attributeFilter: ['hidden'] });
    }
    var floor = strip && !strip.hidden ? 112 : 44;
    /* the dm.hud YOU panel needs 72px above the strip; no strip in jsdom,
       so keep the old geometry there and leave the recorded hashes alone */
    var reserve = strip && !strip.hidden ? 72 : 0;
    if (box.AY + box.AH + reserve > h - floor) box.AH = Math.max(300, h - floor - reserve - box.AY) | 0;
    if (mode === 'select' && ctx) drawBackdrop();
  }
  function centerPlayer() {
    F.x = box.AX + box.AW / 2;
    F.y = box.AY + box.AH / 2;
  }
  function ventsOpen() { return !!(NEU.thanatosAtk && NEU.thanatosAtk.vents()); }
  function shielded() {
    var c;
    if (!compSummoned || !compId) return false;
    c = mechs[compId];
    /* ThanatosHeadBehaviorOverride.cs:225-229 */
    return c.alive && c.hp > c.max * P4;
  }
  function anyAlive() {
    return mechs.thanatos.alive || mechs.ares.alive || mechs.twins.alive;
  }
  function compute() {
    var ini = initialId && mechs[initialId], ratio, comp, fin, compPresent, finAlive, total;
    if (!ini) return 1;
    ratio = ini.hp / ini.max;
    comp = compId && mechs[compId];
    fin = finId && mechs[finId];
    compPresent = !!(compSummoned && comp && comp.alive);
    finAlive = !!(finSummoned && fin && fin.alive);
    total = (ini.alive ? 1 : 0) + (compPresent ? 1 : 0) + (finAlive ? 1 : 0);
    /* ExoMechManagement.cs:123-144.
       Phase 6 is the last mech still up, including Thanatos when it is finId. */
    if (total === 1 && (finSummoned || (compSummoned && comp && !comp.alive))) return 6;
    if (finSummoned && !finAlive) return 3;
    if (finAlive && finId === initialId) return 5;
    if (compPresent) return 4;
    if (ratio <= P3) return 3;
    if (ratio <= P2) return 2;
    return 1;
  }
  function syncPhase() {
    var p = compute(), changed = p !== phase;
    phase = p;
    if (changed) dbg('exo', 'phase ' + p);
    if (changed && NEU.thanatosAtk && mechs.thanatos.alive) NEU.thanatosAtk.phase(p >= 6 ? 6 : 1);
    if (NEU.music && NEU.music.bossPhase && musicPhase !== phase) {
      NEU.music.bossPhase('exo', phase);
      musicPhase = phase;
    }
  }
  function noteGates() {
    var ini = initialId && mechs[initialId], r;
    if (!ini) return;
    r = ini.hp / ini.max;
    /* ExoMechManagement.cs:55-57. Recorded in threshold order. */
    if (!gateSeen.a && r <= P2) { gateSeen.a = 1; gates.push(P2); }
    if (!gateSeen.b && r <= P3) { gateSeen.b = 1; gates.push(P3); }
    if (!gateSeen.c && r < P4) { gateSeen.c = 1; gates.push(P4); }
  }
  function comboLive() {
    return !!(compSummoned && compId && initialId && mechs[initialId].alive && mechs[compId].alive);
  }
  function stepCombo() {
    if (!NEU.exoCombos) return;
    if (!comboLive()) { NEU.exoCombos.clear(); return; }
    NEU.exoCombos.pair(initialId, compId);
    NEU.exoCombos.step({
      x: bodies[initialId].x, y: bodies[initialId].y, px: bodies[compId].x, py: bodies[compId].y, tx: F.x, ty: F.y,
      ax: box.AX, ay: box.AY, aw: box.AW, ah: box.AH
    });
  }
  function syncSummon() {
    var ini = mechs[initialId], comp, named;
    if (!ini) return;
    /* ThanatosHeadBehaviorOverride.cs:200-208 */
    if (!compSummoned && ini.hp / ini.max < P4) {
      compSummoned = true;
      mechs[compId].alive = true;
      mechs[compId].hp = MAX;
      named = '* ' + LABEL[compId] + ' joins.';
      caption(named);
      dbg('exo', 'summon ' + compId + ' at phase ' + phase);
    }
    comp = mechs[compId];
    /* ThanatosHeadBehaviorOverride.cs:210-215 */
    if (compSummoned && !finSummoned && comp.alive && comp.hp / comp.max < P4) {
      finSummoned = true;
      mechs[finId].alive = true;
      mechs[finId].hp = MAX;
      dbg('exo', 'summon ' + finId + ' at phase ' + phase);
    }
  }
  function publish() {
    var word = '', ini = initialId ? mechs[initialId] : null;
    var comp = compSummoned && compId && mechs[compId].alive ? compId : null;
    if (mode === 'fight' || mode === 'won') word = ventsOpen() ? 'VULNERABLE' : 'INVULNERABLE';
    if (vulnEl && word !== lastVuln) { vulnEl.textContent = word; lastVuln = word; }
    state.combo = NEU.exoCombos ? NEU.exoCombos.current() : null;
    state.comboTelegraph = NEU.exoCombos ? NEU.exoCombos.telegraph() : null;
    state.comboHazard = NEU.exoCombos ? NEU.exoCombos.hazard() : null;
    if (hudEl && ini) {
      /* the canvas boss bar replaces the corner text; this line stays for screen readers */
      hudTxt = 'HP ' + ini.hp + '  P' + phase + (state.combo ? '  ' + state.combo : '');
      if (hudTxt !== lastHud) { hudEl.textContent = hudTxt; lastHud = hudTxt; }
    }
    state.mode = mode;
    state.primary = initialId;
    state.complement = comp;
    state.final = finSummoned && finId && mechs[finId].alive ? finId : null;
    state.phase = phase || 1;
    state.hp = mechs.thanatos.hp;
    state.max = MAX;
    state.ratio = mechs.thanatos.max ? mechs.thanatos.hp / mechs.thanatos.max : 1;
    state.attack = NEU.thanatosAtk ? NEU.thanatosAtk.current() : null;
    state.vents = ventsOpen();
    state.vulnerable = word === 'VULNERABLE';
    state.telegraph = NEU.thanatosAtk ? NEU.thanatosAtk.telegraph() : null;
    state.hazard = NEU.thanatosAtk ? NEU.thanatosAtk.hazard() : null;
    state.frame = fightFrame;
    state.parallax = REDUCE ? 0 : (fightFrame % 32);
    state.compRatio = compSummoned && compId ? mechs[compId].hp / mechs[compId].max : 1;
    state.playerHp = playerHp;
    state.pmax = playerMax;
    state.overdrive = overdriveOpen;
    state.practice = practice;
    state.gates = gates;
    if (pickEl) pickEl.hidden = mode !== 'select';
  }
  function win() {
    if (NEU.rush && NEU.rush.noteWin) NEU.rush.noteWin('exo');
    mode = 'won';
    /* Practice (chain already cleared): no re-stamp, no Draedon hijack. */
    if (!practice && NEU.save) NEU.save.flag('exo_won', 1);
    dbg('boss', practice ? 'exo win (practice)' : 'exo win (exo_won set)');
    dbgT('exo-win');
    if (NEU.talk) NEU.talk([practice ? '* Practice clear. Nothing is stamped.' : '* The last vent closes.'], 'narr');
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('exo', -1);
    musicPhase = -1;
    publish();
    /* Mechs are dead. Draedon stays. */
    if (!practice && NEU.draedon && NEU.draedon.open) NEU.draedon.open();
  }
  function resetFight() {
    var n, id;
    MAX = 1000;   /* R11: Exo takes soul HP + damage tiers, no boss-HP tier */
    overdriveOpen = false;
    compSummoned = false;
    finSummoned = false;
    gates.length = 0;
    gateSeen.a = 0;
    gateSeen.b = 0;
    gateSeen.c = 0;
    if (NEU.exoCombos) NEU.exoCombos.clear();
    playerHp = playerMax = B.playerHp(6);
    fightFrame = 0;
    acc = 0;
    for (n = 0; n < ORDER.length; n++) {
      id = ORDER[n];
      mechs[id].hp = MAX;
      mechs[id].max = MAX;
      mechs[id].alive = id === initialId;
    }
    mode = 'fight';
    phase = 0;
    musicPhase = -2;
    centerPlayer();
    if (NEU.thanatosAtk) NEU.thanatosAtk.phase(1);
    syncPhase();
    publish();
  }
  function damage(id, n) {
    var m = mechs[id];
    if (mode !== 'fight' || !m || !m.alive || !(n > 0)) return false;
    n = B.hit(n);
    if (id === 'thanatos' && !ventsOpen()) return false;
    if (id === initialId && shielded()) return false;
    if (id === 'thanatos' && !overdriveOpen) m.hp = Math.max(1, m.hp - n);
    else {
      m.hp -= n;
      if (m.hp <= 0) { m.hp = 0; m.alive = false; }
    }
    if (NEU.juice) NEU.juice.hit('medium');
    noteGates();
    syncSummon();
    syncPhase();
    if (!anyAlive()) {
      if (overdriveOpen) win();
      else resetFight();
      return true;
    }
    if (!mechs.thanatos.alive && overdriveOpen) win();
    else publish();
    return true;
  }
  function hurtPlayer(n) {
    if (god || (NEU.cheat && NEU.cheat.god) || mode !== 'fight') return;   /* dev `god on` (dev.js) */
    playerHp -= n || 1;
    if (NEU.juice) NEU.juice.hit('medium');
    /* A loss restarts the fight. The hour in the save stays. */
    if (playerHp <= 0) { dbg('boss', 'exo lose'); dbgT('exo-lose'); if (NEU.rush && NEU.rush.noteDeath && NEU.rush.noteDeath('exo')) close(); else resetFight(); }
    else publish();
  }
  function targets() {
    var out = [], n, id;
    for (n = 0; n < ORDER.length; n++) {
      id = ORDER[n];
      if (mechs[id].alive) out.push(bodies[id]);
    }
    return out;
  }
  function ensureKit() {
    if (kit || !NEU.kit) return;
    kit = NEU.kit.create({
      F: F, box: box, maxHp: B.playerHp(6),
      healCd: B.healCd(30), noHeal: !B.heals(),
      adapter: {
        targets: targets,
        damage: function (t, n) {
          if (t && t.id && NEU.exo && NEU.exo.damage) NEU.exo.damage(t.id, n);
        },
        hurtPlayer: hurtPlayer,
        phase: function () { return phase; }
      }
    });
  }
  function place() {
    var ang = fightFrame * 0.03;
    bodies.thanatos.x = box.AX + box.AW / 2 + Math.cos(ang) * 200;
    bodies.thanatos.y = box.AY + 72;
    bodies.ares.x = box.AX + 96;
    bodies.ares.y = box.AY + 88;
    bodies.twins.x = box.AX + box.AW - 96;
    bodies.twins.y = box.AY + 88;
  }
  function collide() {
    var h = NEU.thanatosAtk ? NEU.thanatosAtk.hazard() : null;
    if (!h || playerHp <= 0) return;
    if (Math.abs(F.y - h.y) < 14 && F.x >= h.x && F.x <= h.x + (h.len || 0)) hurtPlayer(1);
    else if (kit) kit.grazeLine(h);   /* 14px hit band, graze out to 20px */
  }
  function frameOnce() {
    place();
    if (mechs.thanatos.alive && NEU.thanatosAtk) {
      if (!NEU.thanatosAtk.current()) NEU.thanatosAtk.phase(phase >= 6 ? 6 : 1);
      NEU.thanatosAtk.step({
        x: bodies.thanatos.x, y: bodies.thanatos.y, tx: F.x, ty: F.y,
        ax: box.AX, ay: box.AY, aw: box.AW, ah: box.AH, phase: phase
      });
    }
    if (NEU.thanatosAtk && NEU.thanatosAtk.current() === 'MaximumOverdrive' && NEU.thanatosAtk.vents())
      overdriveOpen = true;
    stepCombo();
    if (NEU.danmaku && NEU.danmaku.move) NEU.danmaku.move(F, held, 1 / 60, box);
    if (kit) { kit.hp = playerHp; kit.tick(1 / 60); }
    fightFrame++;
    collide();
    if (mode !== 'fight') return;
    syncPhase();
    publish();
    draw();
  }
  function step(dt) {
    var n = 0;
    if (paused) return;   /* P1-13: frozen under the pause panel, no dt debt */
    if (mode !== 'fight') return;
    if (!dt || dt < 0) return;
    if (dt > 2) dt = dt / 1000;
    if (kit) dt *= kit.slow;                        /* the C strip slows the fight to 0.2x */
    acc += dt;
    while (acc >= 1 / 60 && n < 5) {
      acc -= 1 / 60;
      frameOnce();
      n++;
    }
  }
  function band(x, y, w, h, col) {
    ctx.fillStyle = col;
    ctx.fillRect(x | 0, y | 0, w | 0, h | 0);
  }
  function clipArena(fn) {
    var can = ctx.save && ctx.beginPath && ctx.rect && ctx.clip && ctx.restore;
    if (can) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.AX | 0, box.AY | 0, box.AW | 0, box.AH | 0);
      ctx.clip();
    }
    fn();
    if (can) ctx.restore();
  }
  function caption(text) { capText = text; capT = 90; }
  function art() { return NEU.exoArt; }
  NEU.exoCaption = caption;
  function tsec() { return REDUCE ? 0 : fightFrame / 60; }
  function drawAres(c, x, y) {
    if (art()) art().ares(c, x, y, { t: tsec(), tx: F.x, ty: F.y, fire: !!(NEU.aresAtk && (NEU.aresAtk.telegraph() || NEU.aresAtk.hazard())) });
  }
  function drawTwins(c, x, y) {
    var tw = NEU.twinsAtk, hot = !!(tw && tw.telegraph());
    if (art()) art().twins(c, x, y, { t: tsec(), tx: F.x, ty: F.y, hotA: hot, hotB: hot });
  }
  function drawThanatos(x, y, open) {
    if (art()) art().thanatos(ctx, x, y, open, tsec(), box);
  }
  NEU.exoPaint = {
    ares: function (c, x, y) { drawAres(c, x, y); },
    twins: function (c, x, y) { drawTwins(c, x, y); },
    thanatos: function (c, x, y, open) {
      var prev = ctx;
      ctx = c;
      drawThanatos(x, y, open);
      ctx = prev;
    }
  };
  function drawAtk() {
    var A = NEU.thanatosAtk, t, h, src = bodies.thanatos, aim, f;
    if (!A || !art()) return;
    t = A.telegraph(); h = A.hazard();
    if (!t && !h) return;
    aim = Math.atan2(F.y - src.y, F.x - src.x);
    f = A.frame();
    if (t) art().tele(ctx, t, f - 27, { warn: 27 }, box, src, aim);
    if (h) art().hazard(ctx, h, f - 54, box, src, aim);
  }
  var pixiDynTex: any[] = [];
  function clearPixi(stage?) {
    if (stage) stage.removeChildren().forEach(function (child) { child.destroy({ children: true, context: true }); });
    while (pixiDynTex.length) pixiDynTex.pop().destroy(true);
  }
  /* the camera over the box (danmaku.cam). The world is drawn through it; what follows hud() is not. */
  var view: any = { z: 1, x: 0, y: 0 };
  function worldPaint(stage, back, fore) {
    var pixi = NEU.gfx.pixi, w = window.innerWidth || 800, h = window.innerHeight || 600, world;
    view = NEU.danmaku.cam(box, w, h, F ? F.x : w / 2, F ? F.y : h / 2, 0, kit && kit.stripOpen);
    stage.addChild(new pixi.Graphics().rect(0, 0, w, h).fill('#06080C'));
    world = NEU.danmaku.camLayer(stage, view); world.addChild(back, fore);
    return art().pixiContext(fore, back, pixiDynTex);
  }
  function hudPaint(stage) {
    var hud = new NEU.gfx.pixi.Container(), under = new NEU.gfx.pixi.Container();
    stage.addChild(under, hud); NEU.gfx.zoom = 1;
    return { on: hud, paint: art().pixiContext(hud, under, pixiDynTex) };
  }
  function drawBackdropPixi() {
    var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('exo');
    var w = window.innerWidth || 800, h = window.innerHeight || 600;
    clearPixi(stage);
    if (!art() || !art().pixiContext) return;
    var back = new pixi.Container(), fore = new pixi.Container();
    var paint = worldPaint(stage, back, fore);
    art().arena(paint, box, phase || 1, fightFrame, REDUCE);
    if (mode === 'select') art().caption(hudPaint(stage).paint, practice ? 'PRACTICE — PICK ANY MECH' : 'CHOOSE YOUR FIRST OPPONENT', (w / 2) | 0, 40);
    gfx.present('exo', cv);
  }
  function drawBackdrop() {
    if (!NEU.gfx) return;
    drawBackdropPixi();
  }
  function drawBar() {
    var barY = Math.max(8, (view.AY | 0) - 76), w = Math.min(480, box.AW | 0), ini = initialId && mechs[initialId];
    var bx = ((box.AX + box.AW / 2 - w / 2) | 0);
    if (!ini || !art()) return;
    if (barY > 50) barY = 50;
    art().bar(ctx, bx, barY, w, ini.hp / ini.max, [P4, P3, P2], initialId);
    if (NEU.danmaku.sharp) NEU.danmaku.sharp('plate', bx, barY - 4, w, 44);
    if (capT > 0) {
      capT--;
      art().caption(ctx, capText, (box.AX + box.AW / 2) | 0, (view.AY + 16) | 0);
    }
  }
  function drawPixi() {
    var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('exo');
    var open, saved = ctx;
    clearPixi(stage);
    if (!art() || !art().pixiContext) return;
    var back = new pixi.Container(), fore = new pixi.Container();
    var paint = worldPaint(stage, back, fore), hud;
    ctx = paint;
    try {
      var w = window.innerWidth || 800, h = window.innerHeight || 600;
      art().arena(paint, box, phase || 1, fightFrame, REDUCE);
      if (mode === 'select') art().caption(hudPaint(stage).paint, practice ? 'PRACTICE — PICK ANY MECH' : 'CHOOSE YOUR FIRST OPPONENT', (w / 2) | 0, 40);
      clipArena(function () {
        drawAtk();
        if (NEU.exoCombos && NEU.exoCombos.drawPixi) NEU.exoCombos.drawPixi(paint.currentLayer());
        if (mechs.thanatos.alive) {
          open = ventsOpen();
          drawThanatos(bodies.thanatos.x, bodies.thanatos.y, open);
        }
        if (mechs.ares.alive) drawAres(paint, bodies.ares.x, bodies.ares.y);
        if (mechs.twins.alive) drawTwins(paint, bodies.twins.x, bodies.twins.y);
        if (B.showHitboxes && paint.arc && paint.stroke) {   /* P1-8: shared F3 hitbox overlay */
          var tg = targets(), ti;
          paint.strokeStyle = '#00FF00'; paint.lineWidth = 1;
          paint.beginPath(); paint.arc(F.x, F.y, 6, 0, 6.2832); paint.stroke();
          for (ti = 0; ti < tg.length; ti++) { paint.beginPath(); paint.arc(tg[ti].x, tg[ti].y, tg[ti].r, 0, 6.2832); paint.stroke(); }
        }
      });
      paint.flushBatch();
      if (NEU.danmaku && NEU.danmaku.soul && NEU.danmaku.soul.drawPixi) NEU.danmaku.soul.drawPixi(fore, F.x, F.y, false);
      if (kit) kit.draw(paint);
      paint.flushBatch();
      hud = hudPaint(stage); ctx = hud.paint;
      drawBar();
      ctx.flushBatch();
      var pm = initialId && mechs[initialId];
      var hudOpts = { w: w, h: h, AY: view.AY, AH: view.AH, panelOnly: true,
        hp: pm ? pm.hp : MAX, max: MAX, php: playerHp, pmax: playerMax, phase: phase || 1,
        name: initialId ? LABEL[initialId] : 'exo mech' };
      if (NEU.danmaku && NEU.danmaku.hudPixi) NEU.danmaku.hudPixi(hud.on, F, hudOpts);
    } finally { ctx = saved; }
    gfx.present('exo', cv);
  }
  function draw() {
    if (!ctx || !NEU.gfx) return;
    drawPixi();
  }
  function keysEl() {
    var list = document.getElementsByClassName('exo__keys');
    return list && list.length ? list[0] : null;
  }
  function chooseHint(show) {
    var el = keysEl(), t, i;
    if (!el) return;
    if (!el.getAttribute('data-full')) el.setAttribute('data-full', el.textContent);
    t = el.getAttribute('data-full');
    if (show) { el.textContent = t; return; }
    i = t.indexOf('1 2 3');
    if (i < 0) return;
    el.textContent = t.slice(0, i).replace(/[\s\u00a0·.\u00b7]+$/, '');
  }
  function paintIcon(cv, id, lit) {
    var g = cv.getContext ? cv.getContext('2d') : null;
    if (!g || !g.fillRect || !art()) return;
    art().portrait(g, id, lit);
  }
  function mountIcons() {
    var buttons, n, cv, id;
    if (!pickEl) return;
    pickEl.style.minWidth = '400px';
    buttons = pickEl.getElementsByTagName('button');
    for (n = 0; n < buttons.length; n++) {
      if (buttons[n].getElementsByTagName('canvas').length) continue;
      buttons[n].style.padding = '8px 16px';
      id = buttons[n].getAttribute('data-mech');
      cv = document.createElement('canvas');
      cv.width = 96;
      cv.height = 64;
      cv.setAttribute('aria-hidden', 'true');
      cv.style.width = '192px';
      cv.style.height = '128px';
      cv.style.flex = 'none';
      cv.style.marginRight = '16px';
      cv.style.imageRendering = 'pixelated';
      paintIcon(cv, id, n === sel);
      buttons[n].insertBefore(cv, buttons[n].firstChild);
    }
  }
  function paintSel() {
    var buttons, n, cv;
    if (!pickEl) return;
    buttons = pickEl.getElementsByTagName('button');
    for (n = 0; n < buttons.length; n++) {
      cv = buttons[n].getElementsByTagName('canvas')[0];
      if (n === sel) buttons[n].className = 'is-sel';
      else buttons[n].className = '';
      buttons[n].style.display = 'flex';
      buttons[n].style.alignItems = 'center';
      buttons[n].style.borderWidth = '4px';
      buttons[n].style.borderColor = n === sel ? '#FFD34E' : '#3A4450';
      buttons[n].style.background = '#05070A';
      buttons[n].style.color = n === sel ? '#FFD34E' : '#D7DEE8';
      if (cv) paintIcon(cv, buttons[n].getAttribute('data-mech'), n === sel);
    }
  }
  function pick(id) {
    var at;
    if (mode !== 'select') return;
    if (ORDER.indexOf(id) < 0) return;
    at = ORDER.indexOf(id);
    initialId = id;
    compId = ORDER[(at + 1) % 3];
    finId = ORDER[(at + 2) % 3];
    dbg('exo', 'chain ' + initialId + ' > ' + compId + ' > ' + finId);
    sel = at;
    paintSel();
    chooseHint(false);
    layout();
    ensureKit();
    resetFight();
    /* the arena caption names the pick; no dialogue box over a live fight */
    caption('* ' + LABEL[id] + '.');
  }
  function routed(e) {
    var k = e.key, r;
    if (NEU.keys && NEU.keys.route) {
      r = NEU.keys.route(k, {});
      if (r.swallow) return '';
      k = r.to;
    }
    return k;
  }
  function pauseOpen() {
    if (wrap.hidden || paused || mode !== 'fight') return;
    paused = true; held = {};
    if (NEU.menu && NEU.menu.pause) NEU.menu.pause({ name: 'Exo Mechs', overlay: true, resume: pauseClose,
      exit: function () { paused = false; close(); } });
    else paused = false;
  }
  function pauseClose() { if (!paused) return; paused = false; acc = 0; }
  function onDown(e) {
    var k, dir;
    if (wrap.hidden) return;
    if (B.f3 && B.f3(e)) return;
    if (paused && ((NEU.menu && NEU.menu.active) || (NEU.settings && NEU.settings.open_))) return;   /* the pause panel owns the keys */
    k = routed(e);
    if (!k) return;
    if (k === 'Escape') {
      if (e.repeat || document.getElementById('confirmExit')) return;
      if (mode === 'fight' && NEU.menu && NEU.menu.pause) { pauseOpen(); return; }
      if (NEU.engine && NEU.engine.confirmExit) NEU.engine.confirmExit('Exo Mechs', close); else close();
      return;
    }
    if (mode === 'select') {
      if (k === '1' || k === '2' || k === '3') { pick(ORDER[Number(k) - 1]); return; }
      if (k === 'ArrowDown' || k === 's') { sel = (sel + 1) % 3; paintSel(); return; }
      if (k === 'ArrowUp' || k === 'w') { sel = (sel + 2) % 3; paintSel(); return; }
      if (k === 'Enter' || k === 'z') { pick(ORDER[sel]); return; }
      return;
    }
    if (mode !== 'fight') return;
    if (k === 'x' || k === 'X') {
      if (NEU.danmaku && NEU.danmaku.key) NEU.danmaku.key(F, { key: 'x' });
      return;
    }
    if (kit && (k === 'z' || k === 'c' || k === 'C')) { kit.hp = playerHp; kit.keydown(k); playerHp = Math.max(playerHp, kit.hp); publish(); return; }
    dir = k === 'ArrowLeft' || k === 'a' ? 'left' : k === 'ArrowRight' || k === 'd' ? 'right' :
      k === 'ArrowUp' || k === 'w' ? 'up' : k === 'ArrowDown' || k === 's' ? 'down' : k === 'Shift' ? 'focus' : '';
    if (dir) held[dir] = true;
  }
  function onUp(e) {
    var k = routed(e), dir;
    if (!k) return;
    dir = k === 'ArrowLeft' || k === 'a' ? 'left' : k === 'ArrowRight' || k === 'd' ? 'right' :
      k === 'ArrowUp' || k === 'w' ? 'up' : k === 'ArrowDown' || k === 's' ? 'down' : k === 'Shift' ? 'focus' : '';
    if (dir) held[dir] = false;
    if (kit && kit.keyup) kit.keyup(k);
  }
  function open(opts?) {
    practice = !!((opts && (opts.practice || opts.rush)) || (NEU.rush && NEU.rush.armedFor && NEU.rush.armedFor('exo')) || (NEU.save && NEU.save.flagged && NEU.save.flagged('exo_won')));
    paused = false;
    B.open('exo'); if (practice && NEU.save && NEU.save.flag) NEU.save.flag('boss_entered', 0);
    dbg('boss', 'exo open' + (practice ? ' practice' : ''));
    wrap.hidden = false;
    mode = 'select';
    held = {};
    lastVuln = null;
    lastHud = null;
    if (hudEl) hudEl.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);';
    if (pickEl) pickEl.hidden = false;
    chooseHint(true);
    if (vulnEl) vulnEl.textContent = '';
    paintSel();
    layout();
    NEU.activeMinigame = 'exo';
    document.body.classList.add('is-playing');
    if (NEU.kernel) NEU.kernel.push('exo');
    if (mode === 'select') drawBackdrop();
    publish();
  }
  function close() {
    paused = false;
    B.close('exo');
    dbg('boss', 'exo close');
    mode = 'select';
    if (NEU.kernel && NEU.kernel.current() === 'exo') NEU.kernel.pop();
    if (NEU.gfx) NEU.gfx.release('exo');
    clearPixi();
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('exo', -1);
    musicPhase = -1;
    wrap.hidden = true;
    document.body.classList.remove('is-playing');
    if (NEU.activeMinigame === 'exo') NEU.activeMinigame = null;
    if (NEU.rush && NEU.rush.afterClose) NEU.rush.afterClose('exo');
  }

  mountIcons();
  if (pickEl) {
    var buttons = pickEl.getElementsByTagName('button');
    for (i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', function (e) {
        pick((e.currentTarget as any).getAttribute('data-mech'));
      });
    }
  }
  addEventListener('keydown', onDown);
  addEventListener('keyup', onUp);
  addEventListener('blur', function () { held = {}; if (mode === 'fight') pauseOpen(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && mode === 'fight') pauseOpen(); });
  addEventListener('resize', function () { if (!wrap.hidden) layout(); });

  if (NEU.thanatosAtk) NEU.thanatosAtk.attach({
    warn: function () {},
    hit: function () { if (NEU.juice) NEU.juice.hit('small'); }
  });
  if (NEU.kernel) NEU.kernel.register('exo', {
    tick: function (dt) { step(dt); },
    open: open,
    close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'exo' ? NEU.gfx.snapshot() : cv; },
    running: function () { return !wrap.hidden && (mode === 'fight' || mode === 'won'); }
  });
  /* developer menu: the named mech leads, its partners arrive as in the fight */
  function devPick(id) { mode = 'select'; NEU.exo.pick(id); }
  function devHp(id, f) {
    mechs[id].hp = MAX * f;
    if (id === 'ares' && NEU.aresAtk) NEU.aresAtk.setHp(MAX * f);
    if (id === 'twins' && NEU.twinsAtk) NEU.twinsAtk.setHp(MAX * f);
  }
  var PAIR = { ThanatosAres: 'thanatos', AresTwins: 'ares', TwinsThanatos: 'twins' };   /* the lead whose first partner makes that pair */
  if (B.dev) B.dev.exo = {
    now: function () {
      var m = initialId && mechs[initialId];
      return { on: !wrap.hidden, attack: (NEU.exoCombos && NEU.exoCombos.current()) || state.attack || '', phase: phase >= 6 ? 5 : phase === 4 ? (finSummoned ? 4 : 3) : Math.max(0, phase - 1),
        hp: m ? m.hp : 0, max: MAX, hearts: playerHp, maxHearts: playerMax };
    },
    force: function (n) {
      var pre = PAIR[n.split('_')[0]], mods = { thanatos: NEU.thanatosAtk, ares: NEU.aresAtk, twins: NEU.twinsAtk }, id;
      if (pre) {
        if (initialId !== pre || !comboLive()) { devPick(pre); B.dev.exo.phase(3); stepCombo(); }
        return NEU.exoCombos.force(n);
      }
      for (id in mods) if (NEU.tune.get('boss.exo.' + id + '.' + n)) {
        if (initialId !== id || mode !== 'fight') devPick(id);
        return mods[id].force(n);
      }
      return false;
    },
    phases: ['first', 'below 85%', 'below 62%', 'two mechs', 'three mechs', 'last one standing'],
    phase: function (i) {
      devPick(initialId || 'thanatos');
      devHp(initialId, [1, 0.85, 0.625, 0.49, 0.49, 0.49][i]);
      noteGates(); syncSummon();
      if (i > 3) { devHp(compId, 0.49); syncSummon(); }
      if (i > 4) mechs[compId].alive = mechs[finId].alive = false;
      syncPhase(); publish();
      if (i > 4) ['aresAtk', 'twinsAtk'].forEach(function (k) { if (NEU[k]) NEU[k].phase(6); });
    },
    hp: function (f) { if (initialId) { devHp(initialId, Math.max(0.001, f)); noteGates(); syncSummon(); syncPhase(); } },
    hearts: function (n) { playerHp = n; if (kit) kit.hp = n; publish(); },
    lead: { get: function () { return initialId; }, set: devPick, names: LABEL },
    tables: ['boss.exo.thanatos', 'boss.exo.ares', 'boss.exo.twins', 'boss.exo.combos'],
    order: { 'Thanatos': 'boss.exo.order.thanatos.normal', 'Thanatos, last one standing': 'boss.exo.order.thanatos.final', 'Ares': 'boss.exo.order.ares.normal', 'Ares, last one standing': 'boss.exo.order.ares.final',
      'Artemis and Apollo': 'boss.exo.order.twins.normal', 'Artemis and Apollo, last ones standing': 'boss.exo.order.twins.final',
      'Thanatos with Ares': 'boss.exo.order.combos.thanatos+ares', 'Ares with the twins': 'boss.exo.order.combos.ares+twins', 'Thanatos with the twins': 'boss.exo.order.combos.thanatos+twins' },
    stats: ['dmg', 'hearts', 'healCd']
  };
  NEU.exo = {
    open: open,
    close: close,
    pick: pick,
    step: step,
    damage: damage,
    hurtPlayer: hurtPlayer,
    get paused() { return paused; }, get practice() { return practice; }, get hitboxes() { return B.showHitboxes; }, get running() { return !wrap.hidden && (mode === 'fight' || mode === 'won'); },
    god: function (on) { god = !!on; },
    state: state
  };
})();
