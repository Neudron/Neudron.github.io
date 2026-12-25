/* Play the dodge rooms without a browser: the bot walks every chamber. Reach = it can be crossed; hits = how hard it is.
   node scripts/exo/walk.mjs                          every chamber, 8 seeds, medium
   node scripts/exo/walk.mjs x_steel/a 12 0.84        one room or chamber: seeds, difficulty 0..1 (medium 0.46, hardest 1)
   node scripts/exo/walk.mjs all 4 0.46 0             fourth number: 1 dodges, 0 runs blind, -1 runs blind and dashes */
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { load } from './headless.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..'), T = 32;
export async function specs() {
  const NEU = await load(), defs = {}, sets = {};
  if (!NEU.gauntlet) {
    NEU.engine = Object.assign(NEU.engine || {}, { register: (id, d) => { defs[id] = d; }, tileset: (n, d) => { sets[n] = d; }, alias() {}, decor() {} });
    NEU.gauntletDefs = { defs, sets };
    /* the castle's gallery hangs on a merged room; the local-only room loader knows how to build one */
    const reach = path.join(ROOT, 'tests/reach.mjs');
    if (fs.existsSync(reach)) { const r = (await import(pathToFileURL(reach).href)).loadRooms(ROOT, ['rooms-a.js']); NEU.castleDef = defs.b_world = r.rooms.b_world; Object.assign(sets, r.tilesets); }
    await import(pathToFileURL(path.join(ROOT, 'js/act4/gauntlet.ts')).href);
    for (const f of fs.readdirSync(path.join(ROOT, 'js/act4')).filter((n) => /^wing-.*\.ts$/.test(n))) await import(pathToFileURL(path.join(ROOT, 'js/act4', f)).href);
  }
  return NEU;
}
/** hearts lost and seconds taken by one walk through one chamber */
export async function walk(NEU, room, ch, { seed = 1, hard = 0.46, max = 90 * 60, skill = 1 } = {}) {
  const { WalkSim, RUN, FOCUS, CHEST } = await import('../../js/exo/walk.ts'), { makeBot } = await import('../../js/exo/bot.ts');
  const def = NEU.gauntletDefs.defs[room], wall = NEU.gauntletDefs.sets[def.tileset]?.solid || '#', rows = def.tiles.split('\n').filter((r) => r.length);
  const props = new Set((def.entities || []).filter((e) => e.solid && e.t !== 'gdoor').map((e) => e.x + ',' + e.y));
  const solid = (x, y) => !rows[y] || x < 0 || x >= rows[y].length || wall.includes(rows[y][x]), blocked = (x, y) => solid(x, y) || props.has(x + ',' + y);
  const s = new WalkSim({ seed, hard, god: true, solid }), bot = makeBot(skill), [a, b, c, d] = ch.rect, inside = (x, y) => x >= a && x <= c && y >= b && y <= d && !blocked(x, y);
  s.start(ch);
  /* steps to the way out, from every tile */
  const far = {}, q = [];
  if (ch.out) for (let y = ch.out[1]; y <= ch.out[3]; y++) for (let x = ch.out[0]; x <= ch.out[2]; x++) if (inside(x, y)) { far[x + ',' + y] = 0; q.push([x, y]); }
  for (let i = 0; i < q.length; i++) for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = q[i][0] + ox, y = q[i][1] + oy, k = x + ',' + y; if (inside(x, y) && far[k] === undefined) { far[k] = far[q[i].join()] + 1; q.push([x, y]); } }
  let best = null; for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) if (inside(x, y)) { const g = Math.hypot(x - ch.back.x, y - ch.back.y); if (!best || g < best[2]) best = [x, y, g]; }
  if (ch.out && far[best[0] + ',' + best[1]] === undefined) return { room, id: ch.id, reach: false, hits: 0, secs: 0, why: 'no floor from the entry to out' };
  const orphans = new Set(); let x = (best[0] + 0.5) * T, y = (best[1] + 0.5) * T, peak = 0;
  const open = (u, v) => [[-9, 0], [9, 0], [-9, 14], [9, 14]].every(([i, j]) => { const X = Math.floor((u + i) / T), Y = Math.floor((v + j) / T); return !blocked(X, Y) && X >= a && X <= c && Y >= b && Y <= d; });
  /* the carrot never goes round a corner: the bot steers straight at it */
  const clear = (u, v) => [1, 2, 3, 4, 5, 6, 7, 8].every((k) => open(x + (u - x) * k / 8, y + (v - CHEST - y) * k / 8));
  while (!s.won && s.t < max) {
    if (ch.out) {   /* a carrot five tiles ahead on the shortest way */
      let tx = Math.floor(x / T), ty = Math.floor((y + CHEST) / T); if (far[tx + ',' + ty] === undefined) ty = Math.floor(y / T);
      for (let i = 0; i < 5; i++) { let n = null; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const f = far[(tx + ox) + ',' + (ty + oy)]; if (f !== undefined && f < (n ? n[2] : far[tx + ',' + ty] ?? 1e9)) n = [tx + ox, ty + oy, f]; } if (!n || i && !clear((n[0] + 0.5) * T, (n[1] + 0.5) * T)) break; tx = n[0]; ty = n[1]; }
      /* the bot weighs where it would be in 0.7 s, so a near carrot is pushed out along the same line */
      const gx = (tx + 0.5) * T - x, gy = (ty + 0.5) * T - y, k = ch.out && inside(Math.floor(x / T), Math.floor(y / T)) ? Math.max(1, 150 / (Math.hypot(gx, gy) || 1)) : 1;
      s.fb.cx = x + gx * k; s.fb.cy = y + gy * k - s.rect.AH * 0.12;
    }
    /* skill -1 is skill 0 that dashes whenever it can.
       skill 0 never looks: it runs for the way out, or stands still. A chamber it crosses unhurt is no threat to anyone */
    const o = skill > 0 ? bot(s) : ch.out ? { left: s.fb.cx < x - 6, right: s.fb.cx > x + 6, up: s.fb.cy + s.rect.AH * 0.12 < y - 6, down: s.fb.cy + s.rect.AH * 0.12 > y + 6 } : {}, ix = (o.right ? 1 : 0) - (o.left ? 1 : 0), iy = (o.down ? 1 : 0) - (o.up ? 1 : 0), l = Math.hypot(ix, iy) || 1;
    if (o.dash || skill < 0 && s.F.dashCd <= 0 && (ix || iy)) s.dash(ix, iy);
    const vx = s.F.dashT > 0 ? s.F.dvx : ix / l * (o.focus ? FOCUS : RUN), vy = s.F.dashT > 0 ? s.F.dvy : iy / l * (o.focus ? FOCUS : RUN);
    /* a player slips round a corner he clips; the bot gets the same */
    if (vx && !vy && !open(x + vx, y)) { const u = [-1, 1].find((w) => [4, 8, 12].some((n) => open(x + vx, y + w * n))); if (u && open(x, y + u * 3)) y += u * 3; }
    if (vy && !vx && !open(x, y + vy)) { const u = [-1, 1].find((w) => [4, 8, 12].some((n) => open(x + w * n, y + vy))); if (u && open(x + u * 3, y)) x += u * 3; }
    if (open(x + vx, y)) x += vx; if (open(x, y + vy)) y += vy;
    s.tick(x, y); if (open(x + s.push.x, y + s.push.y)) { x += s.push.x; y += s.push.y; } s.ev.length = 0;
    /* a beam with nothing standing at its mouth */
    for (const h of s.hz) if ((h.k === 'beam' || h.k === 'arc') && h.on > 0 && !h.dead && h.t < h.warn + h.on && !s.foes.some((f) => !f.hide && Math.hypot(f.x - h.x, f.y - h.y) < 80)) orphans.add(h.id);
    peak = Math.max(peak, s.hz.length);
  }
  return { room, id: ch.id, reach: s.won, hits: s.stats.hits, by: s.stats.by, secs: s.t / 60, peak, orphans: orphans.size };
}
if (process.argv[1] === import.meta.filename) {
  const NEU = await specs(), [id = 'all', n = '8', hard = '0.46', skill = '1'] = process.argv.slice(2); let bad = 0;
  const list = Object.values(NEU.gauntlet.specs).flatMap((p) => p.chambers.map((c) => p.room + '/' + c.id)).filter((k) => id === 'all' || k === id || k.startsWith(id + '/'));
  if (list.length > 1) {   /* one process a chamber, half the cores */
    const run = async () => { for (let k; (k = list.shift());) await new Promise((done) => execFile(process.execPath, [import.meta.filename, k, n, hard, skill], (e, out) => { if (e) bad++; process.stdout.write(out); done(); })); };
    await Promise.all(Array.from({ length: Math.max(1, os.cpus().length >> 1) }, run)); process.exit(bad ? 1 : 0);
  }
  for (const room in NEU.gauntlet.specs) for (const ch of NEU.gauntlet.specs[room].chambers) {
    if (room + '/' + ch.id !== list[0]) continue;
    const R = []; for (let i = 1; i <= +n; i++) R.push(await walk(NEU, room, ch, { seed: i, hard: +hard, skill: +skill }));
    const lost = R.filter((r) => !r.reach).length, by = {}; for (const r of R) for (const k in r.by) by[k] = (by[k] || 0) + r.by[k];
    if (lost) bad++;
    console.log((room + '/' + ch.id).padEnd(18), ch.goal.padEnd(6), 'hits', (R.reduce((q, r) => q + r.hits, 0) / R.length).toFixed(1), '| secs', (R.reduce((q, r) => q + r.secs, 0) / R.length).toFixed(0), '| peak', Math.max(...R.map((r) => r.peak || 0)), lost ? '| NOT REACHED x' + lost + ' ' + (R.find((r) => r.why)?.why || '') : '', R.some((r) => r.orphans) ? '| BEAMS FROM NOWHERE ' + R.reduce((q, r) => q + (r.orphans || 0), 0) : '', JSON.stringify(by));
  }
  process.exit(bad ? 1 : 0);
}
