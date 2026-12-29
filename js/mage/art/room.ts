/* The man in the room (d5), 78 px wide, facing the way you come from. `draw(x, y, now, near)`: x, y = the floor under him,
   in the px of whatever holds `view`; near = you are within 8 tiles. The room lights him; `light` is where his lamp sits. */
import { Container, Sprite, Texture } from 'pixi.js';
import { atlas, cut, hash, image, BASE, type Atlas } from './atlas';

export interface RoomMage {
  readonly view: Container;
  readonly ready: Promise<void>;
  /** his candlelight, relative to x, y */
  readonly light: { x: number; y: number; r: number };
  draw(x: number, y: number, now: number, near: boolean): void;
  destroy(): void;
}

const FLAME_TINT = 0xfce8be, FLAME_RIM = 0xdc7844;

export function createRoomMage(opts: { base?: string; reduced?: () => boolean } = {}): RoomMage {
  const view = new Container(), body = new Sprite(Texture.EMPTY), base = opts.base ?? BASE;
  view.addChild(body);
  let data: Atlas['room'] | null = null, dead = false, turn = 0, last = 0;
  const frames: Texture[] = [], glows: Sprite[] = [], wicks: Sprite[] = [], tips: Sprite[] = [];
  const px = (tint: number, w: number, h: number): Sprite => { const s = new Sprite(Texture.WHITE); s.width = w; s.height = h; s.tint = tint; view.addChild(s); return s; };
  let eye!: Sprite, far!: Sprite, drop!: Sprite;

  const ready = Promise.all([atlas(base), image(base + 'room.png')]).then(([all, tex]) => {
    if (dead) return;
    data = all.room;
    for (let i = 0; i < data.frames; i++) frames.push(cut(tex, i * data.w, 0, data.w, data.h));
    for (let i = 0; i < data.flames.length; i++) { const g = px(FLAME_RIM, 6, 6); g.alpha = 0.09; glows.push(g); }
    for (let i = 0; i < data.flames.length; i++) { wicks.push(px(FLAME_RIM, 2, 2)); tips.push(px(FLAME_TINT, 2, 2)); }
    eye = px(FLAME_TINT, 2, 2); far = px(FLAME_RIM, 2, 2); drop = px(0xcec4ac, 2, 2);
  });

  return {
    view, ready, light: { x: 0, y: -66, r: 120 },
    draw(x, y, now, near) {
      if (!data) return;
      const f = now * 0.06, dt = Math.min(6, Math.max(0, f - last)), still = !!opts.reduced?.();
      last = f;
      view.position.set((Math.round(x) - data.anchor.x) & ~1, (Math.round(y) - data.anchor.y) & ~1);
      /* breath 96 f; a cut of the deck once every 7 s, five poses at 6 f */
      const up = !still && (f / 48 & 1) ? 1 : 0, c = f % 420, cutting = !still && c < 30;
      body.texture = frames[cutting ? 2 + (c / 6 | 0) : up];
      for (let i = 0; i < data.flames.length; i++) {
        const p = data.flames[i], dy = up && !cutting && p.up ? -2 : 0, pose = still ? 0 : ((f + (hash(i, 5) * 24 | 0)) / 8 | 0) % 3;
        const fx = p.x & ~1, fy = p.y & ~1;
        glows[i].position.set(fx - 2, fy - 2 + dy);
        wicks[i].position.set(fx, fy + dy);
        tips[i].position.set(fx + (pose === 2 ? 2 : 0), fy - (pose === 1 ? 0 : 2) + dy);
      }
      /* come close and both eyes are on you, over 12 f. he says nothing */
      turn = Math.max(0, Math.min(12, turn + (near ? dt : -dt)));
      const dx = turn >= 6 ? -2 : 0, ex = data.eye.x & ~1, ey = (data.eye.y & ~1) - (up && !cutting ? 2 : 0);
      eye.position.set(ex + dx, ey);
      far.visible = turn >= 12; far.position.set(ex + 2, ey);
      /* one drop off the beard every 5 to 9 s: the k-th starts at k * 7 s, give or take 2 */
      const k = f / 420 | 0, start = k * 420 + hash(k, 11) * 120, t = (f - start) / 30;
      drop.visible = t >= 0 && t < 1;
      drop.position.set(data.drip.x & ~1, (data.drip.y + Math.round(t * t * 16)) & ~1);
    },
    destroy() { dead = true; view.destroy({ children: true }); }
  };
}
