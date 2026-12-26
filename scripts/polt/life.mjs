/* The fight's life in the dungeon, without a browser: enter by the door, die, retry, win, leave. node scripts/polt/life.mjs */
import { boot, arena } from '../../tests/lib/dgnpolt.mjs';
const N = arena(boot(), { tier: 2 }), P = N.plat, D = N.dgnPolt, st = (n, k = {}) => { for (let i = 0; i < n; i++) P.step(1 / 60, k); }, h = () => P.hero(), at = () => [(h().x / 16 - 120).toFixed(1), (h().y / 16 - 120).toFixed(1)].join(',');
const say = (k, ...v) => console.log(k.padEnd(28), ...v);
say('entered', D.on(), 'hearts', h().hp, 'spawn', JSON.stringify(P.level0().spawn), 'frame', JSON.stringify(D.frame()), 'at', at());
st(20); const bars = () => P.level0().entities.filter((e) => e.t === 'poltbar').map((e) => !e.dead).join(); say('grille down', bars());
h().x = (120 + 3) * 16; st(90, { left: true }); say('walks into the grille', 'x', (h().x / 16 - 120).toFixed(2), '(must stay over 2)');
h().inv = 0; const hp0 = h().hp; P.hurt(1, 1); say('one hit', hp0, '->', h().hp, 'mercy s', h().inv.toFixed(2));
D.sim.b.hp = D.sim.b.max * 0.5; D.reset(); say('reset', 'phase', D.phase, 'hp', D.boss.hp);
D.hit(1e6); st(400); say('hp stops at the gate', D.boss.hp, 'phase', D.phase, 'water', D.sim && D.sim.water, 'act', D.sim && D.sim.act);
h().inv = 0; h().hp = 1; P.hurt(9, 1); say('dead', h().dead > 0); st(200); say('after death', 'on', D.on(), 'phase', D.phase, 'hearts', h().hp, 'at', at(), 'hp', D.boss.hp, 'grille', bars());
P.close(); say('left', 'on', D.on()); P.open('d10'); say('back in d10', 'hearts cap', P.level0().hp, 'grille', bars(), 'on', D.on());
process.exit(0);
