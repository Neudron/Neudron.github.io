/* A player for the sim alone: knows the way, walks, hops, climbs, breaks grilles, dawdles by seed, turns round at some of what it hears and
   stares the thing down, backs off while it is held, runs when the lamp dies.
   M is map.ts and sim.ts together; each() sees every step, with the events and where the thing stood before it.
   `seen`: s from its waking until it first stands in the light; `behind`: how often something made a sound at your back. */
export function play(M, seed, each, order = [0, 1, 2, 3]) {
  const { BREAKERS, DOOR, STONES, cellOf, floorAt, isDuct, at, makeSim } = M, DT = 1 / 60;
  const S = makeSim(seed), goals = [...order.map((k) => BREAKERS[k]), { i: DOOR.i - 1, j: DOOR.j }], n = {}; let yaw = 0, k = 0, near = 0, idle = 0, turn = 0, at0 = null, woke = 0, seen = 0, behind = 0, min = 99, stuck = 0, chase = 0, p = [], from = '', r = seed; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  while (!S.through && S.t < 1500) {
    const y = S.you, f = S.foe, [i, j] = cellOf(y.x, y.z), g = goals[k], here = i + ',' + j + ',' + k + S.broken; if (here !== from) { from = here; p = S.way(i, j, g.i, g.j); }
    let to = k === 4 && S.open >= 1 ? DOOR : p[1] || (k < 4 ? { x: g.wx, z: g.wz } : DOOR); const c = to.i === undefined ? '' : at(to.i, to.j);
    if (c === 'o') to = { ...to, ...STONES.reduce((a, b) => (Math.hypot(a.x - to.x, a.z - to.z) < Math.hypot(b.x - to.x, b.z - to.z) ? a : b)) };
    const want = Math.atan2(-(to.x - y.x), -(to.z - y.z));
    const calm = !y.air && !y.climb && at(i, j) !== 'o' && !y.wet, scared = calm && f.mood === 'hunt' && f.d < 7 && S.lit() && S.lamp.heat < 0.7;
    if (turn > 0) turn -= DT;
    const look = scared ? f : calm && turn > 0 && S.lamp.heat < 0.6 ? at0 : null;
    yaw = look ? Math.atan2(-(look.x - y.x), -(look.z - y.z)) : want;
    if (idle > 0) idle -= DT; else if (calm && rnd() < 0.0006) idle = 2 + rnd() * 6;
    const still = idle > 0 && f.mood !== 'hunt' ? 0 : 1, was = S.done(), at1 = { x: f.x, z: f.z, mood: f.mood };
    stuck = !look && still && y.speed < 0.2 && !y.climb ? stuck + DT : 0;
    /* hop where the ground ends, climb where it rises; what stands in the way of a vent is hit */
    const jump = !y.air && !y.climb && stuck > 0.15 && (c === 'o' || at(i, j) === 'o' || y.wet || floorAt(to.i ?? i, to.j ?? j) > y.y + 0.4 || floorAt(to.i ?? i, to.j ?? j) < y.y - 1);
    S.step(DT, { fwd: still * Math.cos(want - yaw), side: still * -Math.sin(want - yaw), run: calm && !isDuct(i, j) && c !== 'o' && c !== '~' && (S.lamp.dead > 1 || (f.mood === 'hunt' && f.d < 7 && !scared)), yaw, jump, use: p.length < 2 || (stuck > 0.3 && ('gns'.includes(c) || 'gns'.includes(at(i, j)))) });
    const ev = S.ev.splice(0);
    for (const e of ev) {
      n[e.k] = (n[e.k] || 0) + 1; if (e.k === 'wake') woke = S.t;
      const s = e.k === 'sign' ? S.sign : e.k === 'foestep' || e.k === 'breath' ? f : null;
      if (!s || Math.hypot(s.x - y.x, s.z - y.z) > 10 || -Math.sin(y.yaw) * (s.x - y.x) - Math.cos(y.yaw) * (s.z - y.z) > 0) continue;
      behind++; if (turn <= 0 && rnd() < 0.12) { turn = 1.2 + rnd() * 1.2; at0 = e.k === 'sign' ? { ...S.sign } : f; }
    }
    if (f.flat && f.mood !== 'gone' && y.duct && f.d < 12) chase += DT;
    if (f.held && !seen) seen = S.t - woke;
    each?.(S, ev, was, at1);
    if (f.mood !== 'off' && f.mood !== 'gone') { min = Math.min(min, f.d); if (f.d < 9) near += DT; }
    while (k < 4 && S.thrown[order[k]]) k++;
  }
  const o = { seed, won: S.through, t: Math.round(S.t), seen: +seen.toFixed(1), near: Math.round(near), min: +min.toFixed(1), behind, /** s with it in the same vent */ chase: Math.round(chase) };
  for (const e of ['caught', 'held', 'blink', 'lampout', 'peer', 'bang', 'left', 'sign', 'hop', 'climb', 'splash', 'grille']) o[e] = n[e] || 0;
  return o;
}
