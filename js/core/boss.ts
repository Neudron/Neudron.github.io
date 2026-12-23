/* boss.js — the one surface a fight uses to read the chosen tier.
   Health and phase stay where they already live (kit.js for Draedon/Exo,
   the fight module for its own bar). This shell only owns the per-fight
   latch and the scaling of the shared knobs, so a tier cannot be half read. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var cur = null;

  /* Per-fight knobs on top of the tier: multipliers, and an exact heart count (0 = the tier's). All neutral as shipped;
     the developer menu (js/studio/boss.ts) edits them through NEU.tune. */
  var STATS: any = {};
  ['scal', 'polt', 'plat', 'exo', 'draedon'].forEach(function (id) {
    STATS[id] = { bossHp: 1, dmg: 1, hearts: 0, iframes: 1, healCd: 1, bulletSpeed: 1, gap: 1, tele: 1 };
  });
  if (NEU.tune) { NEU.tune.table('boss.stats', STATS); if (NEU.diff && NEU.diff.table) NEU.tune.table('boss.tiers', NEU.diff.table()); }
  function own(k, none) { var s = cur && STATS[cur]; return s && s[k] !== undefined ? s[k] : none; }
  function mul(k) { return (NEU.diff && NEU.diff.f ? NEU.diff.f(k) : 1) * own(k, 1); }
  function pick(a, fallback) { return NEU.diff && NEU.diff.fpick ? NEU.diff.fpick(a) : fallback; }

  /* Debug funnel: boss-framing transitions only, never per frame. The
     NEU.debugger facade lands in a parallel change; until it does the
     settings logger takes the same calls, and with neither they are a no-op. */
  function dbg(kind, msg) {
    var d = NEU.debugger || (NEU.settings && NEU.settings.debug);
    if (d && d.log) d.log(kind, msg);
  }
  function dbgT(why) {
    var d = NEU.debugger || (NEU.settings && NEU.settings.debug);
    if (d && d.transition) d.transition(why);
  }
  var lastTier = null;

  var B = {
    /* one latch per open: NEU.diff owns the tier, this only says which
       fight is reading it and when the read ends. */
    showHitboxes: false,   /* P1-8: the shared F3 overlay toggle (Scal/Polt/Exo/Draedon) */
    f3: function (e) {
      if (e && e.key === 'F3') { B.showHitboxes = !B.showHitboxes; return true; }
      return false;
    },
    open: function (name, opts) {
      if (NEU.diff && NEU.diff.begin) NEU.diff.begin();
      cur = name || 'fight';
      dbg('fight', 'start ' + cur + ' (' + B.tier + ')');
      if (lastTier !== null && lastTier !== B.tier) dbg('tier', lastTier + ' -> ' + B.tier);
      lastTier = B.tier;
      dbgT('fight');
      /* P1-14: boss-entered marker — a reload mid-fight reopens the
         encounter intro (engine.reopenEntered). Practice writes nothing. */
      if (!opts || !opts.practice) {
        if (NEU.save && NEU.save.flag && 'scal polt exo draedon'.split(' ').indexOf(cur) >= 0)
          NEU.save.flag('boss_entered', cur);
      }
      if (NEU.settings && NEU.settings.debug) { NEU.settings.debug.log('fight', 'start ' + cur + ' (' + B.tier + ')'); NEU.settings.debug.transition('fight'); }
      return cur;
    },
    close: function (name) {
      var was = cur;
      if (was && NEU.save && NEU.save.flag && NEU.save.flag('boss_entered') === was)
        NEU.save.flag('boss_entered', 0);   /* P1-14: a clean exit/kill clears the marker */
      if (!name || name === cur) cur = null;
      if (was) { dbg('fight', 'end ' + was); dbgT('fight'); }
    },
    /* raw multiplier for the attacks module (its own speed/tele/gap maths) */
    mul: mul,
    /* outgoing player damage; incoming i-frames; boss and player life */
    hit: function (n) { return n * mul('dmg'); },
    iframes: function (s) { return s * mul('iframes'); },
    hp: function (base) { return Math.max(1, Math.round(base * mul('bossHp'))); },
    /* Heart of Credit: +1 to a positive cap, after every tier/crystal lookup. */
    withHeart: function (base) { return base > 0 ? base + Number(!!(NEU.save && NEU.save.has && NEU.save.has('heart_of_credit'))) : 0; },
    playerHp: function (base) { return own('hearts', 0) || B.withHeart(pick([12, 9, 6, 5, 4, 3, 1], base)); },
    hearts: function () { return own('hearts', 0); },
    /* what the developer menu drives, one entry per fight: { now, force, phases, phase, hp, tables, order, extra, stats } */
    dev: {},
    /* timing and density */
    gap: function (f) { return f * mul('gap'); },
    tele: function (f) { return f * mul('tele'); },
    speed: function (v) { return v * mul('bulletSpeed'); },
    /* kit.js keeps the heal authority; it reads these at fight open */
    healCd: function (s) { return s * mul('healCd'); },
    heals: function () { return mul('heals') > 0; },
    /* one guarded funnel for the boss modules' own framing events */
    dbg: dbg, dbgT: dbgT,
    get active() { return cur; },
    get tier() { return NEU.diff && NEU.diff.fid ? NEU.diff.fid() : 'medium'; }
  };
  NEU.boss = B;
})();
