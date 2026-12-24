/* The deaths and the end. A death is <= 210 ticks: malfunction, chain pops, half a second of nothing, white, wreck falling.
   The last win is <= 300 and hands over to Draedon himself. Lane F4. */
import type { Mech, Script, TeamId } from './types.ts';
import type { Ctx } from './sim.ts';
import { bez, clamp, depth, face, floorLight, HOLO, holoOff, holoOn, lerp, mechs, out, pop, reset, smooth, stop, to, whiteOut, type Pt } from './cut-kit.ts';
import { lastLine } from './cut-lines.ts';
import { memo, record } from './cut.ts';

/** half a second of nothing: no sound, no light, no motion */
function* hush(c: Ctx, M: Mech[]): Script {
  c.s.emit('music', { s: 'interlude' });
  for (const m of M) { m.unstable = 0; m.heat = 0; m.jaw = 0.25; m.dark = 0.45; m.lens = 0; m.flame = 0; c.pose(m, 'idle'); for (const a of m.arms) { a.vx = a.vy = 0; a.charge = a.kick = 0; a.glow = 0; } }
  yield 30;
}

/** a loop round the box: head on top looking left, the tail back up the left side */
function ring(d: number): Pt {
  const L: [number, Pt, Pt, Pt, Pt][] = [
    [610, [430, 135], [633, 135], [837, 135], [1040, 135]], [180, [1040, 135], [1105, 135], [1155, 185], [1155, 250]],
    [240, [1155, 250], [1155, 330], [1155, 420], [1155, 500]], [180, [1155, 500], [1155, 565], [1105, 615], [1040, 615]],
    [800, [1040, 615], [773, 615], [507, 615], [240, 615]], [180, [240, 615], [175, 615], [125, 565], [125, 500]], [600, [125, 500], [125, 300], [125, 100], [125, -100]]];
  for (const [n, a, b, c, e] of L) { if (d <= n) return bez(a, b, c, e, d / n); d -= n; }
  return [125, -100];
}

/** link by link from the tail to the head, then the whole spine breaks in five and drops */
function* dieThanatos(c: Ctx): Script {
  const m = c.m('thanatos'), S = m.segs, from: Pt[] = [[m.x, m.y], ...S.map((s) => [s.x, s.y] as Pt)];
  m.stiff = 0; m.tz = 0; c.sfx('thanatos/charge', 1); c.sfx('thanatos/roar', 0.8);
  let e = 0;
  yield* c.over(44, (u, i) => {
    if (i % 11 < 8) e = smooth(u);                     /* it stutters on the way */
    to(m, lerp(from[0][0], 430, e), lerp(from[0][1], 135, e)); m.a = Math.PI;
    S.forEach((s, k) => { const p = ring((k + 1) * m.gap); s.x = lerp(from[k + 1][0], p[0], e); s.y = lerp(from[k + 1][1], p[1], e); });
    m.unstable = u; m.jaw = i % 9 < 5 ? u : u * 0.3; m.heat = i % 14 < 4 ? 0.5 : 0; c.vents(i % 10 < 7 ? 2 : 3);
    if (i % 7 === 0) { const s = S[c.r.int(S.length)]; c.burst(s.x, s.y, 8, 'spark', 0, 'cyan'); c.shake(0.15 + u * 0.2); }
  });
  c.vents(0);
  let n = S.length - 1;
  yield* c.over(68, (u) => {
    const want = Math.floor((1 - (1 - u) ** 0.55) * S.length);   /* the gaps shrink */
    for (let done = S.length - 1 - n; done < want && n >= 0; done++, n--) {
      const s = S[n]; s.dead = true; pop(c, s.x, s.y, 1 - n / S.length);
      if (n % 5 === 0) { stop(c, 2 + Math.round((1 - n / S.length) * 3)); c.s.emit('debris', { x: s.x, y: s.y, n: 8 }); }
    }
  });
  pop(c, m.x, m.y, 1, 'white'); stop(c, 10);
  yield* hush(c, [m]);
  whiteOut(c, m.x, m.y); m.heat = 1; m.dark = 0; m.jaw = 1; m.stiff = -1;       /* -1: the links are loose now */
  /* five pieces, each with its own throw and spin; the head is its own piece */
  const bits = Array.from({ length: 5 }, (_, k) => {
    const L = S.slice(k * 6, k * 6 + 6), x = L.reduce((a, s) => a + s.x, 0) / 6, y = L.reduce((a, s) => a + s.y, 0) / 6;
    return { L, x, y, vx: c.r.range(-3, 3) + (x - 640) / 220, vy: c.r.range(-7, -2), va: c.r.range(-0.035, 0.035), lit: false };
  });
  let hv = -6;
  yield* c.over(62, (_u, i) => {
    hv += 0.6; to(m, m.x - 1.2, m.y + hv); m.a += 0.05;
    for (const b of bits) {
      b.vy += 0.6; const co = Math.cos(b.va), si = Math.sin(b.va);
      for (const s of b.L) { const dx = s.x - b.x, dy = s.y - b.y; s.x = b.x + dx * co - dy * si + b.vx; s.y = b.y + dx * si + dy * co + b.vy; s.a += b.va; }
      b.x += b.vx; b.y += b.vy;
      if (i % 4 === 0 && b.y < 720) c.burst(b.x, b.y, 3, 'ember', -Math.PI / 2, 'orange');
      if (!b.lit && b.y > 540) { b.lit = true; floorLight(c, b.x); }
    }
    if (i % 3 === 0 && m.y < 760) { c.burst(m.x, m.y, 4, 'smoke', -Math.PI / 2, 'white'); c.burst(m.x, m.y, 4, 'ember', -Math.PI / 2, 'orange'); }
  });
}

/** its arms go first; with the last one it reaches for you */
function* dieAres(c: Ctx): Script {
  const m = c.m('ares'), x = m.x, y = m.y, last = c.p.x > 640 ? 2 : 1;
  m.tz = 0; c.sfx('ares/laugh', 0.8); c.sfx('ares/overheat', 1);
  for (const a of m.arms) { a.swing = -1; a.charge = 0; }
  yield* c.over(38, (u, i) => {
    const e = i % 12 < 8 ? smooth(u) : smooth(Math.floor(i / 12) * 12 / 38);
    to(m, lerp(x, 640, e), lerp(y, 150, e)); m.a = Math.sin(i * 0.9) * 0.14 * u; m.unstable = u; c.pose(m, i % 20 < 9 ? 'laugh' : 'idle');
    m.arms.forEach((a, k) => { a.ta = Math.PI / 2 + Math.sin(i * 0.5 + k * 2) * 1.2 * u; a.turn = 0.3; });
    if (i % 6 === 0) { c.burst(m.x + c.r.range(-90, 90), m.y + c.r.range(-70, 70), 9, 'spark', 0, 'cyan'); c.shake(0.15 + u * 0.2); }
  });
  c.pose(m, 'idle');
  const lose = (i: number, u: number): void => {
    const a = m.arms[i]; a.on = false; pop(c, a.x, a.y, u); c.s.emit('debris', { x: a.x, y: a.y, n: 18 }); c.sfx('twins/shatter', 0.8); stop(c, 3 + Math.round(u * 7));
    m.a += a.x < m.x ? -0.22 : 0.22; to(m, m.x + (m.x - a.x) * 0.08, m.y - 12);
  };
  const others = [0, 3, last === 2 ? 1 : 2];
  for (let k = 0; k < 3; k++) {
    lose(others[k], k / 4);
    yield* c.over([14, 11, 8][k], (u) => { m.a *= 0.86; to(m, lerp(m.x, 640, u * 0.3), lerp(m.y, 150, u * 0.3)); });
  }
  /* the last arm: toward the soul, shaking, never there */
  const a = m.arms[last], gx = c.p.x, gy = c.p.y;
  a.k = 0.035; c.sfx('ares/charge', 0.5);
  yield* c.over(42, (u, i) => {
    const e = out(clamp(u * 1.2)), px = lerp(a.x, gx, 0.02);
    a.tx = lerp(a.tx, gx - m.x - (gx - m.x) * 0.12, e * 0.12); a.ty = lerp(a.ty, gy - m.y - 74, e * 0.12);
    a.ta = Math.atan2(c.p.y - a.y, c.p.x - px); a.turn = 0.06; a.glow = u > 0.6 && i % 6 < 3 ? 0.1 : 1; a.charge = u < 0.75 ? u * 0.55 : 0; m.a *= 0.9; m.unstable = 0.25 * (1 - u);
    if (i % 9 === 0) c.burst(a.x, a.y, 4, 'spark', Math.PI / 2, 'gold');
  });
  a.charge = 0; a.glow = 0; a.ta = Math.PI / 2; a.ty += 110; a.tx *= 0.6; a.k = 0.1; c.sfx('ares/reverse', 0.5);
  yield 6;
  lose(last, 1);
  yield* hush(c, [m]);
  whiteOut(c, m.x, m.y); m.dark = 1; m.a = 0;                /* the black shape with the skull in it */
  yield 6;
  let v = -5;
  yield* c.over(46, (_u, i) => {
    v += 0.62; to(m, m.x + 1, m.y + v); m.a += 0.012;
    if (i > 16) m.dark = Math.max(0.2, m.dark - 0.05);
    if (i % 3 === 0 && m.y < 760) { c.burst(m.x + c.r.range(-70, 70), m.y - 40, 5, 'ember', -Math.PI / 2, 'orange'); c.burst(m.x, m.y - 60, 3, 'smoke', -Math.PI / 2, 'white'); }
    if (i === 24) floorLight(c, m.x);
    if (i === 40) { c.s.emit('impact', { x: m.x, y: 700, n: 1.8, s: 'boom', tone: 'orange' }); c.s.emit('debris', { x: m.x, y: 690, n: 24 }); }
  });
}

/** one of them dies; the other sees it, turns, and goes down after it */
function* dieTwins(c: Ctx): Script {
  const M = mechs(c, 'twins'), k = c.r.int(2), V = M[k], O = M[1 - k], at: Pt[] = [[430, 130], [850, 130]];
  const from = M.map((m) => [m.x, m.y] as Pt);
  for (const m of M) { m.tz = 0; m.lens = 0; c.pose(m, 'idle'); m.flame = 0.6; }
  yield* c.over(30, (u) => { M.forEach((m, i) => { to(m, lerp(from[i][0], at[i][0], smooth(u)), lerp(from[i][1], at[i][1], smooth(u))); face(c, m, 0.1); }); V.unstable = u * 0.6; });
  c.sfx('twins/shatter', 0.6);
  for (let p = 0; p < 5; p++) {
    const u = (p + 1) / 5, x = V.x + c.r.range(-46, 46), y = V.y + c.r.range(-40, 40);
    pop(c, x, y, u, p & 1 ? 'white' : 'orange'); stop(c, 2 + p); V.unstable = 0.6 + u * 0.4; V.a += c.r.range(-0.5, 0.5); to(V, V.x + (V.x - x) * 0.14, V.y + (V.y - y) * 0.14);
    yield [12, 10, 8, 7, 5][p];
  }
  yield* hush(c, M);
  whiteOut(c, V.x, V.y); c.pose(V, 'dead'); V.dark = 0.15; V.heat = 1; O.dark = 0;
  let vy = -3;
  const fall = (i: number): void => { if (V.y > 820) return; vy += 0.2; to(V, V.x + (k ? 1.4 : -1.4), V.y + vy); V.a += 0.07; if (i % 3 === 0) { c.burst(V.x, V.y - 30, 4, 'smoke', -Math.PI / 2, 'white'); c.burst(V.x, V.y, 3, 'ember', -Math.PI / 2, 'orange'); } };
  yield* c.over(22, (_u, i) => fall(i));
  c.sfx('twins/lens', 1);
  yield* c.over(26, (u, i) => { fall(i + 22); face(c, O, 0.04 + u * 0.1); O.a += Math.atan2(Math.sin(Math.atan2(V.y - O.y, V.x - O.x) - O.a), Math.cos(Math.atan2(V.y - O.y, V.x - O.x) - O.a)) * 0.2; O.lens = Math.sin(clamp((u - 0.4) * 2) * Math.PI); });
  O.lens = 0; c.pose(O, 'charge'); O.flame = 1; c.sfx('twins/dash', 1.2); c.ring(O.x, O.y, 100, 'white');
  const ox = O.x, oy = O.y, tx = V.x;
  yield* c.over(38, (u, i) => {
    fall(i + 48); to(O, lerp(ox, tx, smooth(u)), lerp(oy, 860, u * u), true); c.burst(O.x, O.y - 40, 3, 'ember', -Math.PI / 2, 'white');
    if (i === 24) floorLight(c, O.x);
  });
  c.flash(0.7); c.shake(0.9); c.ring(tx, 720, 500, 'white'); c.warp(tx, 700, 420, 36); c.sfx('nuke/boom', 0.8); stop(c, 8);
  c.s.emit('impact', { x: tx, y: 680, n: 2, s: 'boom', tone: 'white' }); c.s.emit('debris', { x: tx, y: 680, n: 30 });
  yield 8;
}

const DIE: Record<TeamId, (c: Ctx) => Script> = { thanatos: dieThanatos, ares: dieAres, twins: dieTwins };
export function* die(c: Ctx, t: TeamId): Script {
  const M = mechs(c, t);
  memo.last = t; c.s.kill('holo'); c.m('draedon').on = false;
  for (const m of M) { m.on = true; m.alive = m.touch = false; m.vx = m.vy = m.va = 0; m.hurt = 0; m.heat = 0; }
  stop(c, 12); c.s.emit('impact', { x: M[0].x, y: M[0].y, n: 1.8, s: 'boom', tone: 'white' });
  yield* DIE[t](c);
  for (const m of M) m.on = false;
}

/** the last wreck, far off and still burning */
function wreck(c: Ctx, t: TeamId): Mech[] {
  const M = mechs(c, t);
  for (const m of M) { reset(m); m.on = true; depth(m, 2.2); m.dark = 0.25; m.heat = 0.7; }
  if (t === 'thanatos') { const m = M[0]; m.stiff = -1; c.put(m, 150, 520, -0.5); m.segs.forEach((s, i) => { s.dead = true; s.x = 150 + i * 13; s.y = 540 + Math.sin(i * 0.7) * 26 + i; s.a = Math.PI + Math.cos(i * 0.7) * 0.6; }); }
  else if (t === 'ares') { const m = M[0]; c.put(m, 190, 520, 0.55); for (const a of m.arms) a.on = false; }
  else M.forEach((m, i) => { c.put(m, 140 + i * 120, 530 + i * 24, i ? 0.6 : 2.4); m.pose = 'dead'; });
  return M;
}

export function* win(c: Ctx): Script {
  const M = wreck(c, memo.last), line = lastLine(record(c)), d = c.m('draedon'), X = HOLO[0] - 20;
  c.s.kill('holo'); d.on = false; c.s.mood = 0.1;
  c.s.emit('music', { s: 'interlude' }); c.s.emit('sky', { s: 'calm' });
  c.s.spawn((function* () { for (let i = 0; i < 280; i += 5) { const m = M[c.r.int(M.length)], x = m.x + c.r.range(-70, 70); c.burst(x, m.y, 2, 'ember', -Math.PI / 2, 'orange'); if (i % 15 === 0) c.burst(x, m.y - 20, 2, 'smoke', -Math.PI / 2, 'white'); yield 5; } })(), 'holo');
  yield 52;
  /* the storm opens: one shaft of pale light ('shaft' is for the sky lane; until then, the dust hanging in it) */
  c.s.emit('sky', { s: 'shaft' }); c.flash(0.18); c.sfx('beam/end', 0.4);
  c.s.spawn((function* () { for (let i = 0; i < 80; i++) { c.burst(X + c.r.range(-52, 52), c.r.range(0, 560), 1, 'pixel', Math.PI / 2, 'white'); yield 3; } })(), 'holo');
  yield 34;
  holoOn(c);
  yield 26;
  c.pose(d, 'holo-talk'); c.say(line, 130); c.sfx('draedon/talk', 0.8);
  yield 84;
  c.pose(d, 'holo'); yield 12;
  yield* holoOff(c);
  yield 14;
  /* and then the man himself, through the broken roof, chair and all */
  d.on = true; d.dark = 1; depth(d, 0); to(d, 640, -150); d.pose = 'idle'; d.poseT = 0;
  c.sfx('portal/pass', 0.6);
  yield* c.over(54, (u, i) => {
    to(d, 640, lerp(-150, 118, out(u)));
    if (i % 6 === 0) { c.burst(c.r.range(520, 760), 6, 2, 'shard', Math.PI / 2, 'white'); c.burst(d.x, d.y + 50, 3, 'ember', Math.PI / 2, 'cyan'); }
    if (i === 40) { c.ring(640, 118, 200, 'cyan'); c.shake(0.3); c.sfx('twins/box', 0.6); }
  });
  d.dark = 0.7;
  yield 10;
}
