/* Lane A1: pipe, chandelier, cage, raft.
   Pure positions come from at(thing, t, state); draw, collision and tests share it.
   State fields for skins (gfx/skins.ts):
     pipe:       e.hx (rest x, tiles), e.shiver (-1|0|1 px), e.active (at hi), e.phase ('rest'|'shiver'|'move')
     chandelier: e.x0, e.y0 (origin, tiles), e.cut (true once chain breaks -> hide chain), e.mode ('hang'|'creak'|'fall'|'land'), e.shiver (-1|0|1 px)
     cage:       e.home (rest y, tiles), e.moving (bool), e.riding (bool)
     raft:       e.baseY (initial waterline row, tiles), e.bob (tile offset), e.phaseOff (tick offset)
   Chandelier lamp comes from its skin (s.light in gfx/skins.ts), not from Kind.lights. */
import { reach as axeBox } from '../../polt/bot.ts';
import type { Dgn, Kind, Live, Thing } from '../types.ts';

const T = 16;
const PIPE_FLOOR = 45;
const PIPE_SHIVER = 8;
const PIPE_MOVE = 22;
const CHAND_PERIOD = 150;
const CHAND_CREAK = 10;
const CHAND_GRAV = 0.035;
const CHAND_MAX_VY = 0.5;
const CAGE_DOWN = 0.8 / T;
const CAGE_BACK = 0.4 / T;
const RAFT_PERIOD = 140;
const RAFT_AMP = 2 / T;
const TUNE: readonly number[] = [88, 94, 104];
const TUNE_WIN = 360;

export interface MoverState {
  pipe?: { set: 'A' | 'B'; fromY: number; toY: number; start: number; reduced?: boolean };
  chandelier?: { x0: number; y0: number; sw: number; phase: number; mode: 'hang' | 'creak' | 'fall' | 'land'; start: number; cutX: number; y: number; reduced?: boolean };
  cage?: { y: number };
  raft?: { line: number; phase: number; reduced?: boolean };
}

export interface MoverPos { x: number; y: number; h: number; shiver: number; }

/** Pure position of a mover at tick `t` (tile units, +y down). */
export function at(thing: Thing | Live, t: number, state: MoverState = {}): MoverPos {
  if (thing.t === 'pipe') {
    const ps = state.pipe;
    const hi = thing.hi ?? thing.y;
    const lo = thing.lo ?? thing.y;
    const base = (thing.set ?? 'A') === (ps?.set ?? 'A') ? hi : lo;
    const hx = (thing as Live).hx ?? thing.x;
    if (!ps) return { x: hx, y: base, h: PIPE_FLOOR - base, shiver: 0 };
    const dt = t - ps.start;
    if (dt < 0 || ps.reduced || dt >= PIPE_SHIVER + PIPE_MOVE) {
      const y = dt < 0 ? ps.fromY : ps.toY;
      return { x: hx, y, h: PIPE_FLOOR - y, shiver: 0 };
    }
    if (dt < PIPE_SHIVER) {
      const sh = (Math.floor(dt) >> 1) & 1 ? 1 : -1;
      return { x: hx + sh / T, y: ps.fromY, h: PIPE_FLOOR - ps.fromY, shiver: sh };
    }
    const u = Math.min(1, Math.max(0, (dt - PIPE_SHIVER) / PIPE_MOVE));
    const k = u * u * (3 - 2 * u);
    const y = ps.fromY + (ps.toY - ps.fromY) * k;
    return { x: hx, y, h: PIPE_FLOOR - y, shiver: 0 };
  }
  if (thing.t === 'chandelier') {
    const cs = state.chandelier;
    const x0 = cs?.x0 ?? (thing as Live).x0 ?? thing.x;
    const y0 = cs?.y0 ?? (thing as Live).y0 ?? thing.y;
    const sw = cs?.sw ?? (thing.sw || 0);
    const phase = cs?.phase ?? (thing as Live).phaseOff ?? 0;
    const mode = cs?.mode ?? 'hang';
    if (mode === 'hang') {
      const x = cs?.reduced ? x0 : x0 + sw * Math.sin((2 * Math.PI * (t + phase)) / CHAND_PERIOD);
      return { x, y: y0, h: 1, shiver: 0 };
    }
    if (mode === 'creak') {
      const dt = t - (cs?.start ?? 0);
      const sh = cs?.reduced ? 0 : ((Math.floor(dt) >> 1) & 1 ? 1 : -1);
      return { x: (cs?.cutX ?? x0) + sh / T, y: y0, h: 1, shiver: sh };
    }
    return { x: cs?.cutX ?? x0, y: cs?.y ?? y0, h: 1, shiver: 0 };
  }
  if (thing.t === 'cage') {
    const home = thing.up ? (thing.hi ?? thing.y) : (thing.lo ?? thing.y);
    return { x: thing.x, y: state.cage ? state.cage.y : home, h: 1, shiver: 0 };
  }
  if (thing.t === 'raft') {
    const rs = state.raft;
    const line = rs ? rs.line : (thing.y + 1) * T;
    const bob = rs?.reduced ? 0 : RAFT_AMP * Math.sin((2 * Math.PI * (t + (rs?.phase ?? 0))) / RAFT_PERIOD);
    return { x: thing.x, y: line / T - 1 + bob, h: 1, shiver: 0 };
  }
  return { x: thing.x, y: thing.y, h: thing.h || 1, shiver: 0 };
}

/** Solid stone or another live solid entity (never `self`). */
function solidOther(d: Dgn, self: Live, px: number, py: number): boolean {
  if (d.P.solid(Math.floor(px / T), Math.floor(py / T))) return true;
  const tx = px / T, ty = py / T;
  for (const o of d.level.entities as Live[]) {
    if (o === self || o.dead || !(o.solid || o.t === 'dashwall')) continue;
    if (tx >= o.x && ty >= o.y && tx < o.x + (o.w || 1) && ty < o.y + (o.h || 1)) return true;
  }
  return false;
}

/** True when moving `e` to `(nx, ny, nh)` would pin the hero against stone or another solid. */
function wouldCrush(e: Live, nx: number, ny: number, nh: number, d: Dgn): boolean {
  const h = d.hero();
  if (!h || h.dead > 0) return false;
  const hw = d.P.hw || 8, hh = d.P.hh || 22, w = e.w || 1, eh = e.h || 1;
  const hx0 = h.x - hw, hx1 = h.x + hw, hy0 = h.y - hh, hy1 = h.y;
  const ox0 = e.x * T, ox1 = (e.x + w) * T, oy0 = e.y * T, oy1 = (e.y + eh) * T;
  const nx0 = nx * T, nx1 = (nx + w) * T, ny0 = ny * T, ny1 = (ny + nh) * T;
  if (ny < e.y && hx1 > nx0 + 1 && hx0 < nx1 - 1 && ((hy1 <= oy0 + 6 && hy1 >= ny0 - 2) || (hy1 > ny0 && hy0 < ny1))) {
    if (solidOther(d, e, hx0 + 2, hy0 - 2) || solidOther(d, e, h.x, hy0 - 2) || solidOther(d, e, hx1 - 2, hy0 - 2)) return true;
  }
  if (ny > e.y && hx1 > nx0 + 1 && hx0 < nx1 - 1 && hy0 >= oy1 - 6 && hy0 < ny1 + 2) {
    if (solidOther(d, e, hx0 + 2, hy1 + 2) || solidOther(d, e, h.x, hy1 + 2) || solidOther(d, e, hx1 - 2, hy1 + 2)) return true;
  }
  if (nx < e.x && hy1 > ny0 + 1 && hy0 < ny1 - 1 && hx0 < ox0 + 4 && hx1 > nx0 - 2) {
    if (solidOther(d, e, hx0 - 2, hy0 + 2) || solidOther(d, e, hx0 - 2, (hy0 + hy1) / 2) || solidOther(d, e, hx0 - 2, hy1 - 2)) return true;
  }
  if (nx > e.x && hy1 > ny0 + 1 && hy0 < ny1 - 1 && hx1 > ox1 - 4 && hx0 < nx1 + 2) {
    if (solidOther(d, e, hx1 + 2, hy0 + 2) || solidOther(d, e, hx1 + 2, (hy0 + hy1) / 2) || solidOther(d, e, hx1 + 2, hy1 - 2)) return true;
  }
  return false;
}

/** Feet within 5 px of the top (from the old dgn-halls.ts riding()). */
function riding(e: Live, d: Dgn): boolean {
  const h = d.hero();
  if (!h || h.dead > 0 || !h.onGround) return false;
  const y = e.y * T;
  return Math.abs(h.y - y) <= 5 && h.x + 8 > e.x * T && h.x - 8 < (e.x + (e.w || 3)) * T;
}

interface OrganState { set: 'A' | 'B'; tick: number; step: number; tuneStart: number; }
const ORGANS = new WeakMap<object, OrganState>();
function organOf(d: Dgn): OrganState {
  let o = ORGANS.get(d.level);
  if (!o) { o = { set: 'A', tick: 0, step: 0, tuneStart: -9999 }; ORGANS.set(d.level, o); }
  return o;
}

const pipe: Kind = {
  solid: true,
  init(e, d) {
    const o = organOf(d);
    if (e === d.all('pipe')[0]) { o.set = 'A'; o.tick = 0; o.step = 0; o.tuneStart = -9999; }
    e.hx ??= e.x;
    e.x = e.hx;
    e.active = e.set === o.set;
    e.fromY = e.toY = e.y = e.active ? e.hi! : e.lo!;
    e.h = PIPE_FLOOR - e.y;
    e.moveStart = -9999;
    e.shiver = 0;
    e.phase = 'rest';
  },
  rung(e, bell, d) {
    if (!bell.swap) return;
    const pipes = d.all('pipe');
    if (e !== pipes[0]) return;
    const o = organOf(d);
    o.set = o.set === 'A' ? 'B' : 'A';
    for (const p of pipes) {
      p.active = p.set === o.set;
      p.fromY = p.y;
      p.toY = p.active ? p.hi! : p.lo!;
      p.moveStart = o.tick;
      p.phase = d.reduced() ? 'rest' : 'shiver';
    }
    d.sound('organ/breath', bell);
    if (!d.flag('dgn_forge')) {
      if (bell.x === TUNE[0]) { o.step = 1; o.tuneStart = o.tick; }
      else if (o.step === 1 && bell.x === TUNE[1] && o.tick - o.tuneStart <= TUNE_WIN) o.step = 2;
      else if (o.step === 2 && bell.x === TUNE[2] && o.tick - o.tuneStart <= TUNE_WIN) {
        o.step = 0;
        d.setFlag('dgn_forge');
        d.sound('organ/breath', bell, { gain: 1.2 });
        d.say('* three notes. someone taught it to open for three notes.');
      } else o.step = 0;
    }
  },
  tick(e, d) {
    const o = organOf(d);
    if (e === d.all('pipe')[0]) o.tick++;
    const reduced = d.reduced();
    const p = at(e, o.tick, { pipe: { set: o.set, fromY: e.fromY, toY: e.toY, start: e.moveStart, reduced } });
    const dt = o.tick - e.moveStart;
    e.phase = reduced || dt < 0 || dt >= PIPE_SHIVER + PIPE_MOVE ? 'rest' : dt < PIPE_SHIVER ? 'shiver' : 'move';
    e.shiver = p.shiver;
    if (wouldCrush(e, p.x, p.y, p.h, d)) {
      /* hold position until the hero steps clear */
      e.fromY = e.y;
      e.moveStart = o.tick - PIPE_SHIVER;
      return;
    }
    e.x = p.x; e.y = p.y; e.h = p.h;
  }
};

function cutChandelier(e: Live, d: Dgn): boolean {
  if (e.mode !== 'hang') return false;
  e.mode = 'creak';
  e.cutX = e.x;
  e.cutAt = e.f || 0;
  e.vy = 0;
  d.sound('chain', e);
  if (!d.flag('dgn_bridge')) {
    d.setFlag('dgn_bridge');
    d.say('* it was going to fall anyway. you just picked when.');
  }
  return true;
}

const chandelier: Kind = {
  solid: true,
  reach: 0,
  target: () => false,
  init(e, d) {
    const idx = d.all('chandelier').indexOf(e);
    e.x0 ??= e.x; e.y0 ??= e.y;
    e.x = e.x0; e.y = e.y0; e.h = 1;
    e.phaseOff = Math.max(0, idx % 3) * 50;
    e.mode = 'hang'; e.cut = false; e.cutX = e.x0; e.cutAt = 0; e.f = 0; e.vy = 0; e.shiver = 0;
  },
  shot(e, d, by) {
    if (by !== 'axe' && by !== 'full') return false;
    return cutChandelier(e, d);
  },
  tick(e, d) {
    e.f = (e.f || 0) + 1;
    const reduced = d.reduced();
    if (e.mode === 'hang') {
      /* allow swinging at the chain overhead (e.g. from a beam above the chandelier) */
      const h = d.hero();
      if (h && h.dead <= 0 && h.swing === d.P.C.swing && (e.chain || 0) > 0) {
        const [x0, y0, x1, y1] = axeBox(h.x, h.y, h.face, !!h.swingDown, h.swingPow === 2);
        const cx0 = e.x * T + 20, cx1 = e.x * T + 44, cy0 = (e.y0 - e.chain!) * T, cy1 = e.y * T;
        if (x1 > cx0 && x0 < cx1 && y1 > cy0 && y0 < cy1) { cutChandelier(e, d); return; }
      }
      const p = at(e, e.f, { chandelier: { x0: e.x0, y0: e.y0, sw: e.sw || 0, phase: e.phaseOff, mode: 'hang', start: 0, cutX: e.x0, y: e.y0, reduced } });
      e.shiver = p.shiver;
      if (!wouldCrush(e, p.x, p.y, p.h, d)) { e.x = p.x; e.y = p.y; }
      return;
    }
    if (e.mode === 'creak') {
      const p = at(e, e.f, { chandelier: { x0: e.x0, y0: e.y0, sw: e.sw || 0, phase: e.phaseOff, mode: 'creak', start: e.cutAt, cutX: e.cutX, y: e.y0, reduced } });
      e.x = p.x; e.y = p.y; e.shiver = p.shiver;
      if (reduced || e.f - e.cutAt >= CHAND_CREAK) {
        e.mode = 'fall'; e.cut = true; e.x = e.cutX; e.shiver = 0; e.vy = 0;
      }
      return;
    }
    if (e.mode === 'fall') {
      e.vy = Math.min(CHAND_MAX_VY, (e.vy || 0) + CHAND_GRAV);
      let ny = e.y + e.vy;
      const tx0 = Math.floor(e.cutX + 0.05), tx1 = Math.floor(e.cutX + (e.w || 4) - 0.05);
      const foot = Math.floor(ny + 1);
      let hit = false;
      for (let tx = tx0; tx <= tx1; tx++) if (d.P.solid(tx, foot)) { hit = true; break; }
      if (hit) ny = foot - 1;
      if (wouldCrush(e, e.cutX, ny, 1, d)) { e.vy = 0; return; }
      const p = at(e, e.f, { chandelier: { x0: e.x0, y0: e.y0, sw: e.sw || 0, phase: e.phaseOff, mode: 'fall', start: e.cutAt, cutX: e.cutX, y: ny, reduced } });
      e.x = p.x; e.y = p.y;
      /* weight on a head: crush foes caught under the falling body */
      const foes = d.NEU.dgnFoes?.foes;
      if (foes && d.NEU.dgnFoes.hit) {
        const bx0 = e.x * T, bx1 = (e.x + (e.w || 4)) * T, by0 = e.y * T, by1 = (e.y + 1) * T + 4;
        for (const f of foes) {
          if (f.dead) continue;
          if (f.x + (f.w || 16) / 2 > bx0 && f.x - (f.w || 16) / 2 < bx1 && f.y > by0 && f.y - (f.h || 20) < by1) d.NEU.dgnFoes.hit(f, 99, 0);
        }
      }
      if (hit) { e.mode = 'land'; e.vy = 0; d.sound('plug/collapse', e, { gain: 0.45 }); }
    }
  }
};

const cage: Kind = {
  solid: true,
  init(e) {
    e.home = e.up ? e.hi! : e.lo!;
    e.y = e.home;
    e.h = 1;
    e.moving = false;
    e.riding = false;
  },
  tick(e, d) {
    const pair = d.all('cage').filter((c) => c.pair === e.pair);
    if (pair.length !== 2 || e !== pair[0]) return;
    const [a, b] = pair;
    const ra = riding(a, d), rb = riding(b, d);
    a.riding = ra; b.riding = rb;
    let na = a.y, nb = b.y;
    if (ra) {
      const dy = Math.min(CAGE_DOWN, a.lo! - a.y, b.y - b.hi!);
      na = a.y + dy; nb = b.y - dy;
    } else if (rb) {
      const dy = Math.min(CAGE_DOWN, b.lo! - b.y, a.y - a.hi!);
      nb = b.y + dy; na = a.y - dy;
    } else {
      na = a.y < a.home ? Math.min(a.home, a.y + CAGE_BACK) : Math.max(a.home, a.y - CAGE_BACK);
      nb = b.y < b.home ? Math.min(b.home, b.y + CAGE_BACK) : Math.max(b.home, b.y - CAGE_BACK);
    }
    const pa = at(a, 0, { cage: { y: na } }), pb = at(b, 0, { cage: { y: nb } });
    if (wouldCrush(a, pa.x, pa.y, pa.h, d) || wouldCrush(b, pb.x, pb.y, pb.h, d)) {
      a.moving = b.moving = false;
      return;
    }
    const was = !!a.moving || !!b.moving;
    const now = Math.abs(pa.y - a.y) > 1e-6 || Math.abs(pb.y - b.y) > 1e-6;
    if ((ra || rb) && now && !was) d.sound('cage', ra ? a : b);
    else if ((ra || rb) && !now && was) d.sound('cage', ra ? a : b, { gain: 0.7 });
    a.moving = b.moving = now;
    a.y = pa.y; b.y = pb.y;
  }
};

const raft: Kind = {
  solid: true,
  init(e, d) {
    e.baseY ??= e.y + 1;
    e.phaseOff = Math.max(0, d.all('raft').indexOf(e)) * 45;
    e.f = 0;
    e.h = 1;
    e.bob = 0;
    e.dead = d.flag('dgn_drain');
    const water = d.all('water')[0];
    const line = water?.line ?? e.baseY * T;
    e.y = at(e, 0, { raft: { line, phase: e.phaseOff, reduced: true } }).y;
  },
  tick(e, d) {
    if (d.flag('dgn_drain')) { e.dead = true; return; }
    e.dead = false;
    e.f = (e.f || 0) + 1;
    const water = d.all('water')[0];
    const line = water?.line ?? e.baseY * T;
    const p = at(e, e.f, { raft: { line, phase: e.phaseOff, reduced: d.reduced() } });
    if (wouldCrush(e, p.x, p.y, p.h, d)) return;
    e.bob = p.y - (line / T - 1);
    e.x = p.x; e.y = p.y;
  }
};

export const MOVERS: Record<string, Kind> = { pipe, chandelier, cage, raft };
