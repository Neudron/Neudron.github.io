/* A player for the sim alone: knows the way, walks, dawdles by seed, turns round at some of what it hears and stares the thing down,
   backs off while it is held, runs when the lamp dies.
   M is map.ts and sim.ts together; each() sees every step, with the events and where the thing stood before it.
   `seen`: s from its waking until it first stands in the light; `behind`: how often something made a sound at your back. */
export function play(M, seed, each) {
  const { BREAKERS, DOOR, cellOf, makeSim, route } = M, DT = 1 / 60;
  const S = makeSim(seed), goals = [...BREAKERS, { i: DOOR.i - 1, j: DOOR.j }], n = {}; let yaw = 0, k = 0, near = 0, idle = 0, turn = 0, at0 = null, woke = 0, seen = 0, behind = 0, min = 99, r = seed; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  while (!S.through && S.t < 1200) {
    const y = S.you, f = S.foe, [i, j] = cellOf(y.x, y.z), g = goals[k], p = route(i, j, g.i, g.j, false);
    const to = k === 4 && S.open >= 1 ? DOOR : p[1] || (k < 4 ? { x: g.wx, z: g.wz } : DOOR), want = Math.atan2(-(to.x - y.x), -(to.z - y.z));
    const scared = f.mood === 'hunt' && f.d < 7 && S.lit() && S.lamp.heat < 0.7;
    if (turn > 0) turn -= DT;
    const look = scared ? f : turn > 0 && S.lamp.heat < 0.6 ? at0 : null;
    yaw = look ? Math.atan2(-(look.x - y.x), -(look.z - y.z)) : want;
    if (idle > 0) idle -= DT; else if (rnd() < 0.0008) idle = 2 + rnd() * 8;
    const still = idle > 0 && f.mood !== 'hunt' ? 0 : 1, was = S.done(), at = { x: f.x, z: f.z, mood: f.mood };
    S.step(DT, { fwd: still * Math.cos(want - yaw), side: still * -Math.sin(want - yaw), run: S.lamp.dead > 1 || (f.mood === 'hunt' && f.d < 7 && !scared), yaw, use: p.length < 2 });
    const ev = S.ev.splice(0);
    for (const e of ev) {
      n[e.k] = (n[e.k] || 0) + 1; if (e.k === 'wake') woke = S.t;
      const s = e.k === 'sign' ? S.sign : e.k === 'foestep' || e.k === 'breath' ? f : null;
      if (!s || Math.hypot(s.x - y.x, s.z - y.z) > 10 || -Math.sin(y.yaw) * (s.x - y.x) - Math.cos(y.yaw) * (s.z - y.z) > 0) continue;
      behind++; if (turn <= 0 && rnd() < 0.12) { turn = 1.2 + rnd() * 1.2; at0 = e.k === 'sign' ? { ...S.sign } : f; }
    }
    if (f.held && !seen) seen = S.t - woke;
    each?.(S, ev, was, at);
    if (f.mood !== 'off' && f.mood !== 'gone') { min = Math.min(min, f.d); if (f.d < 9) near += DT; }
    while (k < 4 && S.thrown[k]) k++;
  }
  return { seed, won: S.through, t: Math.round(S.t), seen: +seen.toFixed(1), near: Math.round(near), min: +min.toFixed(1), behind, caught: n.caught || 0, held: n.held || 0, blink: n.blink || 0, lampout: n.lampout || 0, left: n.left || 0, sign: n.sign || 0 };
}
