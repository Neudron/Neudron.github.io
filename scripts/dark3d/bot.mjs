/* A player for the sim alone: knows the way, walks, dawdles by seed, looks round when it is close, backs off while it is held.
   M is map.ts and sim.ts together; each() sees every step, with the events and where the thing stood before it. */
export function play(M, seed, each) {
  const { BREAKERS, DOOR, cellOf, makeSim, route } = M, DT = 1 / 60;
  const S = makeSim(seed), goals = [...BREAKERS, { i: DOOR.i - 1, j: DOOR.j }], n = {}; let yaw = 0, k = 0, near = 0, idle = 0, r = seed; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  while (!S.through && S.t < 1200) {
    const y = S.you, f = S.foe, [i, j] = cellOf(y.x, y.z), g = goals[k], p = route(i, j, g.i, g.j, false);
    const to = k === 4 && S.open >= 1 ? DOOR : p[1] || (k < 4 ? { x: g.wx, z: g.wz } : DOOR), want = Math.atan2(-(to.x - y.x), -(to.z - y.z));
    const scared = f.shown && f.mood === 'hunt' && f.d < 7 && S.lamp.dead <= 0 && S.lamp.heat < 0.7;
    yaw = scared ? Math.atan2(-(f.x - y.x), -(f.z - y.z)) : want;
    if (idle > 0) idle -= DT; else if (rnd() < 0.0012) idle = 2 + rnd() * 14;
    const still = idle > 0 && f.mood !== 'hunt' ? 0 : 1, was = S.done(), at = { x: f.x, z: f.z, mood: f.mood };
    S.step(DT, { fwd: still * Math.cos(want - yaw), side: still * -Math.sin(want - yaw), run: S.lamp.dead > 0 || (f.mood === 'hunt' && f.d < 7 && !scared), yaw, use: p.length < 2 });
    const ev = S.ev.splice(0);
    for (const e of ev) n[e.k] = (n[e.k] || 0) + 1;
    each?.(S, ev, was, at);
    if (f.shown && f.d < 8) near += DT;
    while (k < 4 && S.thrown[k]) k++;
  }
  return { seed, won: S.through, t: Math.round(S.t), near: Math.round(near), caught: n.caught || 0, held: n.held || 0, lampout: n.lampout || 0, left: n.left || 0, knock: n.knock || 0 };
}
