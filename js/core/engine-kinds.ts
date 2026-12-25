/* engine-kinds.js — what each kind of entity does, looks like and emits.
   ───────────────────────────────────────────────────────────────────
   v1 decided this in two long `if (e.t === …)` chains, one in fire()
   and one in drawEnt(), and they had already drifted apart once: a
   "nearest" that returned blocks and plates silently ate every e press
   meant for a push, and every block puzzle in the game was unsolvable
   until someone noticed (see interactive() below). One record per kind
   means a new kind is one entry, not two edits that have to agree.

   A kind is:
     interactive(e)    can e be PRESSED (fire() does something)
     promptable(e)     does it get the "press z" cap above it
     fire(e, sys)      what pressing e does       (sim; verbatim from v1)
     draw(g, e, d)     what it looks like         (look; d = draw context)
     light(e, d)       what it emits, or null     (look)
     floor             drawn under everything, unsorted (plates)

   `sys` is the engine handing over exactly what a kind may touch: the
   hook API rooms get, say/go/flag, and burst at an entity. `d` carries
   the scale, the screen position, the time and the look kit.

   Unknown `t` falls back to `default`: its run hook if it has one, and a
   tinted figure — the same promise v1 made to room authors.          */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var K = {};

  function kind(t, def) { K[t] = def; return def; }
  function get(e) { return (e && K[e.t]) || K['default']; }
  function hasRun(e) { return typeof e.run === 'function'; }
  function tboxOpen() { return !!(NEU.tboxOpen && NEU.tboxOpen()); }
  function sfx(name) { if (NEU.sfx && NEU.sfx[name]) NEU.sfx[name](); }
  function dbgEco(kind,msg){try{if(NEU.debugger&&NEU.debugger.log)NEU.debugger.log(kind,msg);else if(NEU.settings&&NEU.settings.debug&&NEU.settings.debug.log)NEU.settings.debug.log(kind,msg);}catch(e){}}
  function L() { return NEU.engineLook; }

  /* A speech bubble over an npc that has something to say (e.hint): the
     one thing a shopkeeper's counter cannot show by itself. It bobs; the
     reduced-motion setting holds it still. */
  function hintBubble(g, d) {
    var S = d.S, reduced = !!(L() && L().reduced);
    var bob = reduced ? 0 : Math.round(Math.sin((d.now || 0) / 260)) * S;
    /* 14x9 so it fits the gap between a stall's awning and the head under it */
    var x = d.sx - 7 * S, y = d.sy - 32 * S + bob;
    g.fillStyle = '#120F18'; g.fillRect(x, y, 14 * S, 9 * S);
    g.fillStyle = '#EDE7DE'; g.fillRect(x + S, y + S, 12 * S, 7 * S);
    /* the tail: a dark wedge with an ivory core, pointing down at the head */
    g.fillStyle = '#120F18'; g.fillRect(x + 5 * S, y + 9 * S, 4 * S, 3 * S);
    g.fillStyle = '#EDE7DE'; g.fillRect(x + 6 * S, y + 9 * S, 2 * S, 2 * S);
    g.fillStyle = '#120F18';
    g.fillRect(x + 3 * S, y + 4 * S, 2 * S, S);
    g.fillRect(x + 6 * S, y + 4 * S, 2 * S, S);
    g.fillRect(x + 9 * S, y + 4 * S, 2 * S, S);
  }

  /* integer sprite scale for sheet art, so pixels stay square: item-
     sized art is drawn at half the world scale, larger art at a third —
     the proportions v1 tuned at its fixed scale of 3. */
  function sheetScale(sheet, S, e) {
    var small = sheet.fw <= 24 && sheet.fh <= 24;
    return Math.max(1, Math.round(S * (small ? 0.5 : 1 / 3))) * (e.scale || 1);
  }
  function drawSheet(g, e, d) {
    var sh = e.sheet && NEU.sheets && NEU.sheets[e.sheet];
    if (!sh) return false;
    if (NEU.sheetDraw && NEU.sheetDraw(g, e.sheet, d.sx, d.sy, {
          frame: sh.fps ? null : (e.frame || 0), col: e.col || 0,
          scale: sheetScale(sh, d.S, e), anchor: 'feet', now: d.now })) return true;
    /* Missing art is LOUD. A silently absent sprite gets mistaken for a
       logic bug and costs an hour; a magenta box does not. */
    g.fillStyle = '#FF00A0';
    g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S);
    return true;
  }
  function drawSheetPixi(root, e, d) {
    var sh = e.sheet && NEU.sheets && NEU.sheets[e.sheet];
    if (!sh) return false;
    if (NEU.sheetDrawPixi && NEU.sheetDrawPixi(root, e.sheet, d.sx, d.sy, {
          frame: sh.fps ? null : (e.frame || 0), col: e.col || 0,
          scale: sheetScale(sh, d.S, e), anchor: 'feet', now: d.now })) return true;
    var g = new NEU.gfx.pixi.Graphics();
    g.rect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S).fill(0xFF00A0);
    root.addChild(g);
    return true;
  }
  /* A shut sheet door (the fire door before her ashes are in): dim
     the sheet and bar it, so closed reads at a glance instead of as
     the open doorway the sheet picture alone shows. Open = the sheet
     plus its fire light (the exit kind's light), no bars. */
  function sheetBox(e, d) {
    var sh = e.sheet && NEU.sheets && NEU.sheets[e.sheet];
    if (!sh) return null;
    var sc = sheetScale(sh, d.S, e);
    return { x: d.sx - sh.fw * sc / 2, y: d.sy - sh.fh * sc, w: sh.fw * sc, h: sh.fh * sc, sc: sc };
  }
  function sheetShut(g, e, d) {
    var b = sheetBox(e, d);
    if (!b) return;
    g.globalAlpha = 0.45; g.fillStyle = '#0A0C18';
    g.fillRect(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h));
    g.globalAlpha = 1; g.fillStyle = '#574B66';
    var bh = Math.max(1, Math.round(3 * b.sc));
    g.fillRect(Math.round(b.x), Math.round(b.y + b.h * 0.3), Math.round(b.w), bh);
    g.fillRect(Math.round(b.x), Math.round(b.y + b.h * 0.62), Math.round(b.w), bh);
    g.fillRect(Math.round(b.x), Math.round(b.y + b.h * 0.82), Math.round(b.w), bh);
  }
  function sheetShutPixi(root, e, d) {
    var b = sheetBox(e, d);
    if (!b || !NEU.gfx || !NEU.gfx.pixi) return;
    var gr = new NEU.gfx.pixi.Graphics();
    gr.rect(b.x, b.y, b.w, b.h).fill({ color: 0x0A0C18, alpha: 0.45 });
    var bh = Math.max(1, Math.round(3 * b.sc));
    gr.rect(b.x, b.y + b.h * 0.3, b.w, bh).fill(0x574B66);
    gr.rect(b.x, b.y + b.h * 0.62, b.w, bh).fill(0x574B66);
    gr.rect(b.x, b.y + b.h * 0.82, b.w, bh).fill(0x574B66);
    root.addChild(gr);
  }
  function sheetWidth(e, S) {
    var sh = e.sheet && NEU.sheets && NEU.sheets[e.sheet];
    return sh ? sh.fw * sheetScale(sh, S, e) / S : 10;
  }

  /* ── mushrooms ───────────────────────────────────────────────────────
     The five the act sends you to cut. Cutting is still their whole
     purpose (the npc's run hook, rooms-g NEU.chop); what they add is a
     life of their own while you are near. Within four cells one winds up
     (strip col 0, rows 0-4, 90 ms each) and then dances (col 1, rows 0-3,
     120 ms each). Pressing Z on one squashes it for half a second while
     it reacts (col 2) and sheds a few spores. Reduced motion holds each
     pose still and drops the squash. Pure of the room: the state lives on
     the entity (e._m) and is read from the frame's clock.
     ponytail: four-cell range is one constant; upgrade to per-room
     range when a room needs a mushroom that notices from further off. */
  var MUSH = { range: 64, prep: 90, dance: 120, react: 160, hurt: 480, cut: 700, scale: 2 };
  var TILE = 16;   /* engine.js TILE: world units per cell */
  function mushPose(e, now, pl, reduced) {
    var m = e._m || (e._m = { since: -1, hurt: -1, now: now });
    m.now = now;
    var near = !!pl && Math.hypot(pl.x - (e.x + 0.5) * TILE, pl.y - (e.y + 1) * TILE) < MUSH.range;
    /* the mushrooms only find their feet once you are tripping (the vending
       machines). The chop is still the same act either way. */
    var high = !!(NEU.save && NEU.save.flagged('tripping'));
    /* mid-cut: rooms-g stamped e._cutAt on the swing; the mushroom
       squashes flat over the beat before NEU.take removes it. */
    if (e._cutAt !== undefined) {
      var cp = (now - e._cutAt) / MUSH.cut;
      if (cp >= 1) return { col: 2, row: 2, sx: 0.5, sy: 0.2 };
      if (reduced) return { col: 2, row: 0, sx: 1, sy: 1 };
      return { col: 2, row: Math.min(2, (cp * 3) | 0), sx: 1 - 0.3 * cp, sy: 1 - 0.6 * cp };
    }
    if (!near || !high) m.since = -1; else if (m.since < 0) m.since = now;
    if (m.hurt >= 0 && now - m.hurt >= MUSH.hurt) m.hurt = -1;
    if (m.hurt >= 0) {
      if (reduced) return { col: 2, row: 0, sx: 1, sy: 1 };
      var p = (now - m.hurt) / MUSH.hurt, amp = 0.18 * (1 - p);
      return { col: 2, row: Math.floor((now - m.hurt) / MUSH.react) % 3, sx: 1 + amp, sy: 1 - amp };
    }
    if (!near || !high) return { col: 0, row: 0, sx: 1, sy: 1 };
    if (reduced) return { col: 1, row: 0, sx: 1, sy: 1 };
    var t = now - m.since, windUp = MUSH.prep * 5;
    if (t < windUp) return { col: 0, row: Math.floor(t / MUSH.prep), sx: 1, sy: 1 };
    return { col: 1, row: Math.floor((t - windUp) / MUSH.dance) % 4, sx: 1, sy: 1 };
  }
  function mushHurt(e, sys) {
    var m = e._m || (e._m = { since: -1, hurt: -1, now: 0 });
    m.hurt = m.now;
    sys.burst(e, 6, '#F7A0B0');
  }
  function drawMushroom(g, e, d) {
    var sh = NEU.sheets && NEU.sheets.mushroom;
    var pl = d.api && d.api.player;
    var p = mushPose(e, d.now, pl, !!(L() && L().reduced));
    g.save();
    g.translate(d.sx, d.sy);
    if (p.sx !== 1 || p.sy !== 1) g.scale(p.sx, p.sy);
    var drawn = !!sh && NEU.sheetDraw && NEU.sheetDraw(g, 'mushroom', 0, 0, {
      frame: p.row, col: p.col, scale: MUSH.scale * sheetScale(sh, d.S, e), anchor: 'feet', now: d.now });
    /* the axe: two bright slashes sweep across the cap while it falls.
       Drawn in the entity's local space (origin = feet centre). */
    if (e._cutAt !== undefined && drawn) {
      var cp = Math.min(1, Math.max(0, ((d.now || 0) - e._cutAt) / MUSH.cut));
      var sw = 16 * d.S, sh2 = 34 * d.S;
      g.save();
      g.globalAlpha = 0.9 * (1 - cp * 0.5);
      g.strokeStyle = '#FFF6E0'; g.lineWidth = Math.max(1, d.S);
      g.beginPath();
      g.moveTo(-sw + sw * cp, -sh2);
      g.lineTo(sw - sw * cp, -sh2 * 0.35);
      g.stroke();
      g.globalAlpha *= 0.6;
      g.beginPath();
      g.moveTo(-sw * 0.6 + sw * 0.4 * cp, -sh2 * 0.8);
      g.lineTo(sw * 0.6 - sw * 0.4 * cp, -sh2 * 0.15);
      g.stroke();
      g.restore();
    }
    g.restore();
    if (!drawn) drawSheet(g, e, d);
  }
  function drawMushroomPixi(root, e, d) {
    var pixi = NEU.gfx.pixi;
    var sh = NEU.sheets && NEU.sheets.mushroom;
    var pl = d.api && d.api.player;
    var p = mushPose(e, d.now, pl, !!(L() && L().reduced));
    var grp = new pixi.Container();
    grp.position.set(d.sx, d.sy);
    if (p.sx !== 1 || p.sy !== 1) grp.scale.set(p.sx, p.sy);
    var drawn = !!sh && NEU.sheetDrawPixi && NEU.sheetDrawPixi(grp, 'mushroom', 0, 0, {
      frame: p.row, col: p.col, scale: MUSH.scale * sheetScale(sh, d.S, e), anchor: 'feet', now: d.now });
    if (e._cutAt !== undefined && drawn) {
      var cp = Math.min(1, Math.max(0, ((d.now || 0) - e._cutAt) / MUSH.cut));
      var sw = 16 * d.S, sh2 = 34 * d.S, a0 = 0.9 * (1 - cp * 0.5), lw = Math.max(1, d.S);
      var sg = new pixi.Graphics();
      sg.moveTo(-sw + sw * cp, -sh2).lineTo(sw - sw * cp, -sh2 * 0.35).stroke({ color: 0xFFF6E0, alpha: a0, width: lw });
      sg.moveTo(-sw * 0.6 + sw * 0.4 * cp, -sh2 * 0.8).lineTo(sw * 0.6 - sw * 0.4 * cp, -sh2 * 0.15).stroke({ color: 0xFFF6E0, alpha: a0 * 0.6, width: lw });
      grp.addChild(sg);
    }
    if (drawn) root.addChild(grp);
    else { grp.destroy({ children: true, context: true }); drawSheetPixi(root, e, d); }
  }

  /* A door's name plate: a few letters in a 3x5 pixel font, on the wall
     above it (the prize corridor's ranks). Gold once its lock is
     satisfied, grey while it is shut. Only the glyphs a plate needs. */
  var GLYPH = {
    T: ['111', '010', '010', '010', '010'], S: ['111', '100', '111', '001', '111'],
    A: ['010', '101', '111', '101', '101'], B: ['110', '101', '110', '101', '110'],
    C: ['011', '100', '100', '100', '011'], Z: ['111', '001', '010', '100', '111'],
    '\u2013': ['000', '000', '111', '000', '000']
  };
  function plate(g, text, x, y, S, open) {
    var n = text.length, w = (n * 4 + 3) * S, h = 9 * S, left = Math.round(x - w / 2), top = Math.round(y - h / 2);
    g.fillStyle = '#0A0810'; g.fillRect(left - S, top - S, w + 2 * S, h + 2 * S);
    g.fillStyle = open ? '#3A2A10' : '#14121C'; g.fillRect(left, top, w, h);
    g.fillStyle = open ? '#FFD34E' : '#6E6880';
    for (var k = 0; k < n; k++) {
      var gl = GLYPH[text.charAt(k)];
      if (!gl) continue;
      for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++) {
        if (gl[r].charAt(c) === '1') g.fillRect(left + (2 + k * 4 + c) * S, top + (2 + r) * S, S, S);
      }
    }
  }
  /* Open when no lock is set, the named flag is set, or any lockedAny
     flag is set (the fire door: Scal dead, or her ashes in the bowl). */
  function unlocked(e) {
    if (!e.locked && !(e.lockedAny && e.lockedAny.length)) return true;
    if (e.locked && NEU.save && NEU.save.flagged(e.locked)) return true;
    if (e.lockedAny) for (var i = 0; i < e.lockedAny.length; i++)
      if (NEU.save && NEU.save.flagged(e.lockedAny[i])) return true;
    return false;
  }

  /* ── exit ─────────────────────────────────────────────────────────── */
  /* Exits are entered by WALKING into them (engine.js walkExits); Z / E
     still fires one, and `walk: false` makes an exit press-only again
     (it then keeps its "press z" cap, which a walk-in exit does not).

     ART HOOK — js/core/engine-doors.js may define window.NEU.engineDoors:
       NEU.engineDoors.draw(g, e, d)  -> true if it drew the door (the
                                         fallback below is then skipped)
       NEU.engineDoors.light(e, d)    -> a light {r,col,glow,a}, null for
                                         none, or undefined to fall back
     For an exit, `d` carries the usual S, sx, sy (screen px of the cell's
     bottom-centre), now, api, entHere, plus:
       d.open     bool   unlocked (no `locked` flag, or the flag is set)
       d.side     'n'|'s'|'e'|'w'  side of the cell facing walkable floor
                         (also NEU.engine.exitSide(e))
       d.near     0..1   1 when the player touches it, 0 beyond ~3 tiles
       d.tileset  string room tileset name
       d.room     string room id   (exits only: other kinds get the room)
       d.T        16     tile size in world units
     e is the entity: e.x, e.y (cell), e.to, e.alt, e.label, e.sheet, e.locked,
     e.glowOpen, e.walk. light() always gets d. */
  kind('exit', {
    interactive: function () { return true; },
    noPrompt: function (e) { return e.walk !== false; },
    fire: function (e, sys) {
      /* A locked door says what it is waiting for. "Nothing happens"
         is the least useful sentence a game can produce. */
      if ((e.locked || e.lockedAny) && !unlocked(e)) {
        /* a door can answer for itself: the root asks for an axe, not for a flag */
        if (typeof e.run === 'function') { e.run(sys); return; }
        sys.say(e.lines || ['it will not move yet.'], 'narr');
        sfx('locked');
        if (NEU.juice) NEU.juice.hit('tick');
        return;
      }
      /* An exit that asks first (the prize corridor's trapdoor): the same
         dialog ESC gives every minigame. Walking into it and pressing Z both
         land here, so the question cannot be skipped by either. */
      if (e.confirm && NEU.engine && NEU.engine.confirmExit) {
        NEU.engine.confirmExit(e.confirm, function () { sys.go(e.to, e.spawn, e.via, e); }, e.confirmNote);
        return;
      }
      sys.go(e.to, e.spawn, e.via, e);
    },
    /* An exit carrying a `sheet` is a THING (b7_altar's fire door); a
       labelled one takes a plate. Every bare exit still draws a small
       door plate, so a doorway reads before you walk into it — and a
       locked one gets a small padlock so "this is a door, and it is
       shut" can be read at a glance. */
    drawn: function (e) { return true; },
    draw: function (g, e, d) {
      if (e.bare) return;   /* the room paints this way out itself */
      var DR = NEU.engineDoors;
      if (DR && DR.draw && DR.draw(g, e, d)) return;
      if (e.sheet) { drawSheet(g, e, d); if (!unlocked(e)) sheetShut(g, e, d); return; }
      var S = d.S, x = d.sx, y = d.sy - 14 * S;
      if (e.label) plate(g, e.label, d.sx, d.sy - 24 * S, d.S, unlocked(e));
      else {
        g.fillStyle = '#120F18'; g.fillRect(x - 3 * S, y - 3 * S, 6 * S, 7 * S);
        g.fillStyle = unlocked(e) ? '#C8A04A' : '#5A5160';
        g.fillRect(x - 2 * S, y, 4 * S, 3 * S);
      }
      if (unlocked(e)) return;
      g.fillStyle = '#C8A04A'; g.fillRect(x - 2 * S, y, 4 * S, 3 * S);
      g.fillStyle = '#8A7A4A'; g.fillRect(x - 2 * S, y - 2 * S, S, 2 * S); g.fillRect(x + S, y - 2 * S, S, 2 * S);
      g.fillRect(x - 2 * S, y - 3 * S, 4 * S, S);
      g.fillStyle = '#120F18'; g.fillRect(x, y + S, S, S);
    },
    drawPixi: function (root, e, d) {
      if (e.bare) return;
      var DR = NEU.engineDoors;
      if (DR && DR.drawPixi && DR.drawPixi(root, e, d)) return;
      if (e.sheet) { drawSheetPixi(root, e, d); if (!unlocked(e)) sheetShutPixi(root, e, d); return; }
      K['exit'].draw(L().pixiContext(root, { prefix: 'engine/' }), e, d);
    },
    width: function (e, S) { return e.sheet ? sheetWidth(e, S) : 0; },
    light: function (e, d) {
      if (e.bare) return null;
      var DR = NEU.engineDoors;
      if (DR && DR.light && d) { var r = DR.light(e, d); if (r !== undefined) return r; }
      if (e.sheet === 'firedoor') return unlocked(e)
        ? { r: 70, col: '#FF8A3A', glow: 0.22, flicker: true }
        : { r: 20, col: '#6E8CFF', glow: 0.08, a: 0.55 };
      /* A door that carries `glowOpen` glows in that colour once its lock
         is satisfied: the prize corridor's doors you earned, in the gold
         the show lit them with on its board a moment before. */
      if (e.glowOpen && (e.locked || e.lockedAny) && unlocked(e)) {
        return { r: 30, col: e.glowOpen, glow: 0.24 };
      }
      return null;
    }
  });

  /* ── pickup ───────────────────────────────────────────────────────── */
  kind('pickup', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (e.dead) return;
      e.dead = true;
      if (NEU.save) NEU.save.give(e.item);
      /* Taken stays taken even after the item is spent somewhere else.
         v1 read "taken" off the inventory alone, so a pickup came back
         the moment its item went into an altar. */
      if (NEU.save && sys.room()) NEU.save.flag(sys.key('p', e), 1);
      sys.say(e.lines || ['you take it.'], e.who || 'narr');
      sfx('snap');
      /* SMALL. A pickup must register without competing with a boss
         death — the tier table is what keeps that honest. */
      if (NEU.juice) { NEU.juice.hit('small'); sys.burst(e, 10, '#B892FF'); }
    },
    draw: function (g, e, d) {
      var lift = L().reduced ? 0 : Math.round(Math.sin(d.now / 380 + e.x) * 1.5) * d.S;
      if (e.sheet) { var sy = d.sy; d.sy = sy - 3 * d.S + lift; drawSheet(g, e, d); d.sy = sy; return; }
      /* a cut gem over its own contact shadow */
      var S = d.S, x = d.sx, y = d.sy - 7 * S + lift, col = e.colour || '#B892FF', i, hw;
      var r = function (c, dx, dy, w, h) { g.fillStyle = c; g.fillRect(x + dx * S, y + dy * S, w * S, h * S); };
      r('rgba(12,8,20,0.4)', -3, 6 - lift / S, 6, 2);
      var rows = [1, 2, 3, 4, 4, 3, 2, 1];
      for (i = 0; i < 8; i++) { hw = rows[i]; r('#1C1028', -hw - 1, i - 4, hw * 2 + 2, 1); }
      r('#1C1028', -1, -5, 2, 1); r('#1C1028', -1, 4, 2, 1);
      for (i = 0; i < 8; i++) {
        hw = rows[i]; r(col, -hw, i - 4, hw * 2, 1);
        if (i < 4) r('rgba(232,220,200,0.3)', -hw, i - 4, hw, 1); else r('rgba(28,8,56,0.45)', 0, i - 4, hw, 1);
      }
      r('#E8DCC8', -2, -2, 1, 2);
      if (!L().reduced && (d.now + e.x * 370) % 1600 < 200) { r('#E8DCC8', 4, -6, 1, 3); r('#E8DCC8', 3, -5, 3, 1); }
    },
    drawPixi: function (root, e, d) {
      var lift = L().reduced ? 0 : Math.round(Math.sin(d.now / 380 + e.x) * 1.5) * d.S;
      if (e.sheet) { var sy = d.sy; d.sy = sy - 3 * d.S + lift; drawSheetPixi(root, e, d); d.sy = sy; return; }
      K['pickup'].draw(L().pixiContext(root, { prefix: 'engine/' }), e, d);
    },
    width: function () { return 7; },
    light: function (e) { return { r: 22, col: e.colour || '#B892FF', glow: 0.25 }; }
  });

  /* ── save point ───────────────────────────────────────────────────── */
  var SAVE = { pal: { y: '#E4C46A', w: '#FFF2C4', k: '#8F7016' },
    rows: ['....k....', '....y....', '...kyk...', '.kkyywkk.', 'kyywwwyyk', '.kkyywkk.', '...kyk...', '....y....', '....k....'] };
  kind('save', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (sys.rest) sys.rest();
      if (NEU.save) { NEU.save.capture(); NEU.save.flush(); }
      /* P1-25: a bench, not a clipboard — resting here mends plat HP
         (a no-op outside a plat level, which caps it anyway). */
      if (NEU.plat && NEU.plat.heal) NEU.plat.heal(999);
      sys.say(['saved. you rest a moment.', 'the light here is glad to see you.'], 'narr');
      sfx('tick');
      if (NEU.juice) NEU.juice.hit('tick');
    },
    /* The save point breathes; it is the one thing in a room that is
       always glad to see you. */
    draw: function (g, e, d) {
      var t = d.now / 420, red = L().reduced;
      var lift = red ? 0 : Math.round(Math.sin(t) * 1) * d.S;
      g.globalAlpha = red ? 1 : 0.85 + Math.sin(t) * 0.15;
      L().stamp(g, SAVE.rows, SAVE.pal, d.sx, d.sy - 4 * d.S + lift, d.S);
      g.globalAlpha = 1;
    },
    drawPixi: function (root, e, d) {
      var t = d.now / 420, red = L().reduced;
      var lift = red ? 0 : Math.round(Math.sin(t) * 1) * d.S;
      var grp = new NEU.gfx.pixi.Container();
      grp.alpha = red ? 1 : 0.85 + Math.sin(t) * 0.15;
      L().stampPixi(grp, SAVE.rows, SAVE.pal, d.sx, d.sy - 4 * d.S + lift, d.S);
      root.addChild(grp);
    },
    width: function () { return 8; },
    light: function () { return { r: 46, col: '#FFE6A0', glow: 0.24 }; }
  });

  /* ── sign ─────────────────────────────────────────────────────────── */
  kind('sign', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      /* A hint the player asked for by walking up to it. Signs are read,
         never consumed, and always answer in narration. E while this
         sign's own box is still typing is a no-op — `say()` is untracked,
         so pressing again used to restart it from line 1. Run hooks do
         NOT get this guard: they carry their own state and must fire
         even while an unrelated box is open. */
      if (tboxOpen()) return;
      sys.say(e.lines || ['a wooden sign. nothing else.'], 'narr', e.textlessCue);
      sfx('tick');
      if (NEU.juice) NEU.juice.hit('tick');
    },
    draw: function (g, e, d) { L().drawProp(g, 'signpost', null, d.sx, d.sy, d.S, d.now, 0); },
    drawPixi: function (root, e, d) { L().drawPropPixi(root, 'signpost', null, d.sx, d.sy, d.S, d.now, 0); },
    width: function () { return 10; }
  });

  /* ── npc ──────────────────────────────────────────────────────────── */
  kind('npc', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      /* A run hook wins over lines: the mushrooms, the witch, the
         merchant answer differently depending on the state of the world
         and a fixed `lines` array cannot do that. */
      if (e.mush) mushHurt(e, sys);
      if (hasRun(e)) { e.run(sys.api); return; }
      /* E while THIS dialogue is showing is a no-op. */
      if (tboxOpen()) return;
      var room = sys.room();
      var dk = sys.key('d', e);
      var at = NEU.save ? (NEU.save.flag(dk) || 0) : 0;
      /* lines may be a function of (save, quest): resolved here, at talk
         time, so an npc can say what the player has already done. Give
         such an npc an explicit `look`, since sprite inference reads the
         first line of a plain array only. */
      var base = typeof e.lines === 'function' ? e.lines(NEU.save, NEU.quest) : (e.lines || ['...']);
      var total = base.length;
      var who = e.who || 'narr';
      /* Picked up where they left off: resume from the line they were
         at, capped with a closing beat. Finished talks replay whole. */
      var lines = (at > 0 && at < total) ? base.slice(at).concat(e.close || ['...']) : base;
      sys.say(lines, who, e.textlessCue);
      if (NEU.juice) NEU.juice.hit('tick');
      if (NEU.talkWatch) {
        /* seen is the 0-based index of the line on screen (init `at`
           covers the first line, whose watch call precedes registration):
           interrupting resumes AT that line, not past it. A natural end
           (total >= 0) replays whole by resetting the flag to 0. */
        var seen = at;
        NEU.talkWatch(function (i, t) {
          if (i < 0) {
            NEU.talkUnwatch();
            if (NEU.save) NEU.save.flag(dk, t >= 0 ? 0 : seen);
            return;
          }
          seen = at + i - 1;
        });
      }
    },
    draw: function (g, e, d) {
      if (e.mush) { drawMushroom(g, e, d); return; }
      if (e.sheet) { drawSheet(g, e, d); return; }
      var look = L().lookFor(e);
      /* the socket holds a flame once the room is solved */
      if (look === 'socket' && d.api.solved(d.room.id)) look = 'torch';
      L().drawProp(g, look, e.colour, d.sx, d.sy, d.S, d.now, e.x * 7 + e.y);
    },
    drawPixi: function (root, e, d) {
      if (e.mush) { drawMushroomPixi(root, e, d); return; }
      if (e.sheet) { drawSheetPixi(root, e, d); return; }
      var look = L().lookFor(e);
      if (look === 'socket' && d.api.solved(d.room.id)) look = 'torch';
      L().drawPropPixi(root, look, e.colour, d.sx, d.sy, d.S, d.now, e.x * 7 + e.y);
    },
    width: function (e, S) { return e.sheet ? sheetWidth(e, S) : L().propWidth(L().lookFor(e)); },
    light: function (e, d) {
      /* the mushroom glow moves to the pot once you carry all five */
      if (e.mush || (e.pot && NEU.mushrooms && NEU.mushrooms() >= 5)) return { r: 20, col: '#FF8AA0', glow: 0.16 };
      var look = L().lookFor(e);
      if (look === 'torch') return { r: 18, col: '#FFB347', glow: 0.3, flicker: true };
      if (look === 'socket' && d && d.api.solved(d.room.id)) return { r: 90, col: '#FFB347', glow: 0.26, flicker: true };
      if (look === 'vending') return { r: 44, col: '#9FE0FF', glow: 0.2 };
      if (look === 'sans' || look === 'merchant') return { r: 26, col: '#FFE6A0', glow: 0.1 };
      if (look === 'bigdoor') return { r: 60, col: '#7FA8FF', glow: 0.22 };
      if (look === 'gate') return { r: 54, col: '#FF6A5A', glow: 0.2 };
      return null;
    }
  });

  /* ── altar ────────────────────────────────────────────────────────── */
  var ALTAR = { pal: { k: '#2A2238', s: '#8A8598', l: '#C4B8CC', a: '#4A4560' },
    rows: ['...kkkkk...', '..klllllk..', '..klaaalk..', '..kklllkk..', '...kkkkk...', '....sss....',
           '....sss....', '...sssss...', '..kssssskk.', '..kkkkkkkk.'] };
  kind('altar', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      /* a room's altar may answer for itself (b7: the soul-choice) */
      if (hasRun(e)) { e.run(sys.api); return; }
      if (!NEU.save || !NEU.save.has(e.needs)) {
        sys.say(e.empty || ['it wants something you do not have.'], 'narr');
        return;
      }
      NEU.save.take(e.needs);
      dbgEco('altar', 'offer ' + e.needs + ' -> ' + e.gives);
      sys.flag(e.gives, 1);
      sys.say(e.lines || ['it takes it.'], 'narr');
    },
    draw: function (g, e, d) { L().stamp(g, ALTAR.rows, ALTAR.pal, d.sx, d.sy, d.S); },
    drawPixi: function (root, e, d) { L().stampPixi(root, ALTAR.rows, ALTAR.pal, d.sx, d.sy, d.S); },
    width: function () { return 9; },
    light: function (e) {
      return (NEU.save && NEU.save.flagged(e.gives)) ? { r: 40, col: '#FF8A3A', glow: 0.2 } : null;
    }
  });

  /* ── cached-texture Pixi draws ────────────────────────────────────
     The canvas draw renders once into a small offscreen at unit scale
     (keyed by variant), then every frame is one scaled Sprite. The
     block's drawX/drawY tween is sprite position only, never baked. */
  var kindTexCache = {};
  function kindDrawPixi(root, d, key, W, H, ax, ay, shiftX, shiftY, drawFn) {
    var gfx = NEU.gfx, lk = L();
    if (!gfx || !gfx.pixi || !lk || !lk.pxTexture) return false;
    var cv = kindTexCache[key];
    if (!cv) {
      cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var g = cv.getContext && cv.getContext('2d');
      if (!g) return false;
      drawFn(g);
      kindTexCache[key] = cv;
    }
    var sp = new gfx.pixi.Sprite(lk.pxTexture(gfx, 'engine/kind/', cv));
    sp.position.set(Math.round(d.sx - ax * d.S + shiftX), Math.round(d.sy - ay * d.S + shiftY));
    sp.width = W * d.S; sp.height = H * d.S;
    root.addChild(sp);
    return true;
  }

  /* ── block ────────────────────────────────────────────────────────── */
  kind('block', {
    /* pressing e against a block goes through tryPush, not fire */
    interactive: function () { return false; },
    promptable: function (e) { return !!e.push; },
    draw: function (g, e, d) {
      if (e.rod && (K as any).block.rod) { (K as any).block.rod(g, e, d); return; }   /* a room's own block look (storm.ts) */
      /* drawX/drawY is a grid-space tween (engine tweenEnts): shift the sprite only */
      var ox = e.drawX == null ? 0 : Math.round((e.drawX - e.x) * TILE * d.S);
      var oy = e.drawY == null ? 0 : Math.round((e.drawY - e.y) * TILE * d.S);
      var S = d.S, x = d.sx - 7 * S + ox, y = d.sy - 15 * S + oy;
      g.fillStyle = '#120F18'; g.fillRect(x - S, y - S, 16 * S, 16 * S);
      g.fillStyle = '#8A7E9C'; g.fillRect(x, y, 14 * S, 5 * S);           /* top */
      g.fillStyle = '#A89CBA'; g.fillRect(x, y, 14 * S, S);
      g.fillStyle = '#564B66'; g.fillRect(x, y + 5 * S, 14 * S, 9 * S);    /* face */
      g.fillStyle = '#463C56'; g.fillRect(x, y + 10 * S, 14 * S, 4 * S);
      g.fillStyle = '#6A5E7C'; g.fillRect(x + 2 * S, y + 7 * S, 10 * S, S);
      g.fillStyle = '#2E2638'; g.fillRect(x + 6 * S, y + 8 * S, 2 * S, 3 * S);
      /* P1-7 object-state hint: a stone that is not home glints after
         pushes or a reset (engine sets glint). Steady under reduced
         motion, blinking otherwise — never a sign saying the answer. */
      if (e.glint) {
        var lit = L().reduced ? true : ((d.now / 450) | 0) % 2 === 0;
        if (lit) { g.fillStyle = '#FFF2C4'; g.fillRect(x, y, 14 * S, S); g.fillRect(x, y, S, 5 * S); g.fillRect(x + 13 * S, y, S, 5 * S); }
      }
    },
    drawPixi: function (root, e, d) {
      if (e.rod && (K as any).block.rod) { (K as any).block.rod(L().pixiContext(root, { prefix: 'engine/room/' }), e, d); return; }
      var ox = e.drawX == null ? 0 : Math.round((e.drawX - e.x) * TILE * d.S);
      var oy = e.drawY == null ? 0 : Math.round((e.drawY - e.y) * TILE * d.S);
      var gph = e.glint ? (L().reduced ? '-g' : '-g' + (((d.now || 0) / 450) | 0) % 2) : '';
      var ok = kindDrawPixi(root, d, 'block' + gph, 32, 32, 16, 32, ox, oy, function (g) {
        var kx = e.drawX, ky = e.drawY; e.drawX = null; e.drawY = null;
        K['block'].draw(g, e, { S: 1, sx: 16, sy: 32, now: d.now });
        e.drawX = kx; e.drawY = ky;
      });
      if (!ok) K['block'].draw(L().pixiContext(root, { prefix: 'engine/' }), e, d);
    },
    width: function () { return 15; }
  });

  /* ── plate ────────────────────────────────────────────────────────── */
  kind('plate', {
    interactive: function () { return false; },
    floor: true,
    /* Drawn UNDER everything and inset, so a block sitting on one is
       still visibly a block on a plate. A slide-armed plate stays lit. */
    draw: function (g, e, d) {
      var lit = !!d.entHere(e.x, e.y, 'block') || !!e.armed;
      var S = d.S, x = d.sx - 6 * S, y = d.sy - 11 * S;
      g.fillStyle = '#120F18'; g.fillRect(x - S, y - S, 14 * S, 8 * S);
      g.fillStyle = lit ? '#3E8A4E' : '#3A3448'; g.fillRect(x, y, 12 * S, 6 * S);
      g.fillStyle = lit ? '#7BE38A' : '#5E567A';
      g.fillRect(x + 2 * S, y + 2 * S, 8 * S, S); g.fillRect(x + 5 * S, y + S, 2 * S, 4 * S);
    },
    drawPixi: function (root, e, d) {
      var lit = !!(d.entHere && d.entHere(e.x, e.y, 'block')) || !!e.armed;
      var ok = kindDrawPixi(root, d, lit ? 'plate-lit' : 'plate-unlit', 28, 24, 14, 24, 0, 0, function (g) {
        K['plate'].draw(g, e, { S: 1, sx: 14, sy: 24, now: d.now, entHere: function () { return lit ? {} : null; } });
      });
      if (!ok) K['plate'].draw(L().pixiContext(root, { prefix: 'engine/' }), e, d);
    },
    light: function (e, d) {
      return (d && (d.entHere(e.x, e.y, 'block') || e.armed)) ? { r: 20, col: '#7BE38A', glow: 0.2 } : null;
    }
  });

  /* ── brazier ──────────────────────────────────────────────────────── */
  kind('brazier', {
    interactive: function (e) { return hasRun(e); },
    fire: function (e, sys) { if (hasRun(e)) e.run(sys.api); },
    draw: function (g, e, d) {
      var S = d.S, x = d.sx, y = d.sy, on = !!e.lit;
      g.fillStyle = '#120F18'; g.fillRect(x - 5 * S, y - 9 * S, 10 * S, 9 * S);
      g.fillStyle = '#4A4058'; g.fillRect(x - 4 * S, y - 8 * S, 8 * S, 3 * S);   /* bowl */
      g.fillStyle = '#2E2638'; g.fillRect(x - S, y - 5 * S, 2 * S, 5 * S);       /* stem */
      g.fillRect(x - 3 * S, y - S, 6 * S, S);
      if (!on) { g.fillStyle = '#2A2A38'; g.fillRect(x - 3 * S, y - 9 * S, 6 * S, S); return; }
      var w = L().reduced ? 0 : ((d.now / 90) | 0) % 3;
      g.fillStyle = '#E4602A'; g.fillRect(x - 3 * S, y - (12 + w) * S, 6 * S, (4 + w) * S);
      g.fillStyle = '#FFB347'; g.fillRect(x - 2 * S, y - (14 + w) * S, 4 * S, (5 + w) * S);
      g.fillStyle = '#FFF2C4'; g.fillRect(x - S, y - (12 + w) * S, 2 * S, 3 * S);
    },
    drawPixi: function (root, e, d) {
      var on = !!e.lit;
      var wph = on ? (L().reduced ? 0 : (((d.now || 0) / 90) | 0) % 3) : -1;
      var ok = kindDrawPixi(root, d, on ? 'brazier-lit' + wph : 'brazier-unlit', 32, 32, 16, 32, 0, 0, function (g) {
        var keepLit = e.lit; e.lit = on;
        K['brazier'].draw(g, e, { S: 1, sx: 16, sy: 32, now: on ? wph * 90 : 0 });
        e.lit = keepLit;
      });
      if (!ok) K['brazier'].draw(L().pixiContext(root, { prefix: 'engine/' }), e, d);
    },
    width: function () { return 10; },
    /* unlit: a faint cold pool so the bowl still reads as something to light on dark brick */
    light: function (e) { return e.lit ? { r: 66, col: '#FFB347', glow: 0.26, flicker: true } : { r: 26, col: '#B8A8E0', glow: 0.14 }; }
  });

  /* ── the console ─────────────────────────────────────────────────────
     The desk in your room. Z asks "power it off?"; yes runs e.run, which is
     the ONLY way out of the console (ESC never leaves). */
  kind('consolepc', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (tboxOpen()) return;
      sfx('tick');
      var go = function () { if (hasRun(e)) e.run(sys.api); };
      if (NEU.engine && NEU.engine.confirmExit) NEU.engine.confirmExit('the console', go, 'power it off? your save is kept.');
      else go();
    },
    draw: function (g, e, d) {
      var S = d.S, x = d.sx - 5 * S, y = d.sy - 22 * S;
      g.fillStyle = '#0E0A08'; g.fillRect(x, y, 10 * S, 8 * S);
      g.fillStyle = '#7BE3FF'; g.fillRect(x + S, y + S, 8 * S, 6 * S);
      g.fillStyle = '#C9F4FF'; g.fillRect(x + 2 * S, y + 2 * S, 3 * S, S);
    },
    width: function () { return 10; },
    light: function () { return { r: 40, col: '#7BE3FF', glow: 0.2 }; }
  });

  /* ── trigger ──────────────────────────────────────────────────────── */
  kind('trigger', { interactive: function () { return false; }, hidden: true });

  /* ── default ──────────────────────────────────────────────────────── */
  kind('default', {
    interactive: function (e) { return hasRun(e); },
    fire: function (e, sys) { if (hasRun(e)) e.run(sys.api); },
    draw: function (g, e, d) {
      if (e.sheet) { drawSheet(g, e, d); return; }
      L().drawProp(g, L().lookFor(e), e.colour, d.sx, d.sy, d.S, d.now, e.x + e.y);
    },
    drawPixi: function (root, e, d) {
      if (e.sheet) { drawSheetPixi(root, e, d); return; }
      L().drawPropPixi(root, L().lookFor(e), e.colour, d.sx, d.sy, d.S, d.now, e.x + e.y);
    },
    width: function (e, S) { return e.sheet ? sheetWidth(e, S) : 9; }
  });

  /* ── decor ────────────────────────────────────────────────────────
     Set dressing: a prop (`look`) or a sheet, never pressed, never
     solid, so it can stand anywhere without changing a room's puzzle
     or its reachability. A wall torch or a street lamp still glows. */
  kind('decor', {
    interactive: function () { return false; },
    draw: K['default'].draw,
    drawPixi: K['default'].drawPixi,
    width: K['default'].width,
    light: function (e) {
      if (e.look === 'torch') return { r: 18, col: '#FFB347', glow: 0.3, flicker: true };
      if (e.look === 'lamp') return { r: 30, col: '#FFE6A0', glow: 0.18 };
      return null;
    }
  });
  /* ── queries the engine asks ──────────────────────────────────────── */
  /* What `fire` can actually DO something with. */
  function interactive(e) {
    var k = get(e);
    return !!(k.interactive && k.interactive(e)) || hasRun(e);
  }
  /* A pushable block is worth a prompt even though pressing e goes
     through tryPush; a plate is floor paint and never is. */
  function promptable(e) {
    var k = get(e);
    if (k.noPrompt && k.noPrompt(e)) return false;
    return interactive(e) || !!(k.promptable && k.promptable(e));
  }
  function fire(e, sys) { var k = get(e); if (k.fire) k.fire(e, sys); else if (hasRun(e)) e.run(sys.api); }

  function drawEntityPixi(root, e, d, opts) {
    var RA = NEU.roomArt;
    if (e.skin && RA && RA.skins && RA.skins[e.skin] && RA.skinPixi) {
      RA.skinPixi(root, e.skin, e, d);
      return;
    }
    if ((e.t === 'woodsfloor' || e.t === 'woodsprop' || e.t === 'woodsfx') && RA && RA.woodsPixi) {
      RA.woodsPixi(root, e.t, e, d);
      return;
    }
    var k = get(e);
    if (k.drawPixi) { k.drawPixi(root, e, d); return; }
    if (k.draw) k.draw(L().pixiContext(root, opts), e, d);
  }

  NEU.engineKinds = {
    kind: kind, get: get, all: K,
    interactive: interactive, promptable: promptable, fire: fire,
    drawPixi: drawEntityPixi,
    /* the speech bubble of an e.hint entity, drawn by the engine after the
       whole room (see engine.js draw) */
    hint: function (g, e, d) { hintBubble(g, d); },
    hintPixi: function (root, e, d) { hintBubble(L().pixiContext(root, { prefix: 'engine/' }), d); },
    known: function () { return Object.keys(K).filter(function (k) { return k !== 'default'; }); }
  };
})();
