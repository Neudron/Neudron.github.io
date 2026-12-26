/* The Calamitas picture: seven parts painted into one small target (1 texel = 1 world px), bloomed, then blown up onto the stage.
   The fight calls begin(), says what is there through the parts, then end(). */
import { Container, Graphics, Matrix, Sprite, type Application } from 'pixi.js';
import { makePost } from './post.ts';
import { makePlace } from './place.ts';
import { makeMarks } from './marks.ts';
import { makeBeams } from './beams.ts';
import { makeShots } from './shots.ts';
import { makeWitch } from './witch.ts';
import { makeCast } from './cast.ts';
import { makeFx } from './fx.ts';
import { scalSound, closeScalSound } from '../audio.ts';
import type { Ev, Frame, Layers, Part } from './types.ts';

/** world px painted past every side of the view, so a tilted shake shows no corner */
const EDGE = 24;
export type Look = Omit<Frame, 'seen' | 'ticks'>;
const ORDER: (keyof Layers)[] = ['back', 'floor', 'body', 'shots', 'light', 'front'];

export function attachScal(app: Application, NEU: any) {
  let built: ReturnType<typeof build> | null = null, lastT = -1;
  function build() {
    const L = {} as Layers, world = new Container(), out = new Sprite(), loose = new Container(), m = new Matrix();
    for (const n of ORDER) { L[n] = new Container(); world.addChild(L[n]); }
    L.light.blendMode = 'add'; world.addChild(loose);
    const post = makePost(), fx = makeFx(post);
    const parts = { place: makePlace(), marks: makeMarks(), beams: makeBeams(), shots: makeShots(), witch: makeWitch(), cast: makeCast(), fx };
    out.texture = post.out;
    return { L, world, out, loose, m, post, parts, list: Object.values(parts) as Part[], w: 0, h: 0, f: null as Frame | null };
  }
  const B = () => built || (built = build());
  /* a shader compiles, and a burst is painted, the first time it is drawn: up to 450 ms in the middle of a dodge.
     So every kind of thing is drawn once into the target before her entrance, and then forgotten. */
  function warm(b: ReturnType<typeof build>, f: Frame): void {
    const { marks, beams, shots, witch, cast, fx } = b.parts, { x, y, w, h } = f.box, X = x + w / 2, Y = y + h / 2;
    f = { ...f, tele: true, dark: 0.5, rage: 7, ph: 3 };
    b.post.step(f); for (const p of b.list) p.begin(f, b.L);
    marks.lane(x, Y, X, Y, 7, 0.9); marks.ring(X, Y, 40, 0.5); marks.scar(x, y, X, Y, 0.1); marks.eye(X, Y, 1, 1); marks.bone(X, y, Y, 6, true, 1, 1);
    for (const k of ['cast', 'hex', 'portal', 'ritual'] as const) marks.seal(X, Y, 50, 0.5, k);
    beams.ray(x, Y, X, Y, 6, { mouth: true, splash: true }); beams.ray(x, y, X, y, 3, { wall: true }); beams.giant(x, Y, 0, w, 20, 1, 1);
    beams.pillar(X, y, y + h, 16, 1, 1); beams.bolt([{ x0: x, y0: Y, x1: X, y1: Y }], 7, 1); beams.cut(x, y, X, Y, 12, 0.3);
    beams.lava(x, x + w, y + h - 20, y + h, 1, true); beams.ceiling(y + 20, 1, true); beams.veil({ x: x + 20, y: y + 20, w: w - 40, h: h - 40 });
    for (let i = 0; i < 48; i++) shots.burst(X, Y, 56, i / 48);
    shots.orb(X, Y, 11, 0.5); shots.mine(X, Y, 0, -300, true, 1); shots.mine(X, Y, 0, -300, false, 1);
    witch.witch({ x: X, y: Y, vx: 0, vy: 0, frame: 0, col: 0, mode: 'fight', age: 1, shield: 1, cast: 0.5, wind: 0.5, hurt: 0.5, dash: true });
    for (const kind of ['fist', 'blade'] as const) cast.bro({ kind, x: X, y: Y, vx: 0, vy: 0, face: 1, frame: 0, wind: 0.5, dash: true, mad: true, hurt: 0.5, id: 0 });
    cast.heart(X, Y, 0.5, 0); cast.seeker(X, Y, 0, 0.5, 0.5, 0);
    for (const e of ['desperation', 'bombBurst', 'rendCut', 'pillarRise', 'hexClose', 'brosSpawn', 'broSlash', 'broPunch', 'rayFire', 'hit'] as const) for (const p of b.list) p.event?.(e, X, Y, 1);
    fx.heat(X, Y, 60, 1);
    const many = b.loose.addChild(new Graphics()); for (let i = 0; i < 99; i++) many.rect(X, Y, 2, 2);   /* past 400 corners Pixi changes shader */
    many.fill(0);
    for (const p of b.list) p.end();
    b.post.render(app, b.world, b.L.light, b.m.identity().translate(b.world.x, b.world.y));
    for (let i = 0; i < 4; i++) {   /* what follows an event comes 8 ticks after it */
      f = { ...f, t: f.t + 0.1, ticks: 6 }; b.post.step(f);
      for (const p of b.list) p.begin(f, b.L);
      witch.witch({ x: X + i * 20, y: Y, vx: 900, vy: 0, frame: 0, col: 0, mode: 'fight', age: 1 + i, shield: 1, cast: 0, wind: 0, hurt: 0, dash: true });
      for (const p of b.list) p.end();
      b.post.render(app, b.world, b.L.light, b.m);
    }
    for (const p of b.list) p.reset?.();
  }
  const api = {
    get place() { return B().parts.place; }, get marks() { return B().parts.marks; }, get beams() { return B().parts.beams; }, get shots() { return B().parts.shots; },
    get witch() { return B().parts.witch; }, get cast() { return B().parts.cast; }, get fx() { return B().parts.fx; },
    /** call before the stage is wiped: the picture's own pieces outlive the frame */
    detach(): void { built?.out.parent?.removeChild(built.out); },
    /** start a frame. cam: danmaku's camera (view px = x + world * z), vw x vh the view. Returns the container for what the fight still draws by hand (world px, wiped each frame) */
    begin(look: Look, cam: { x: number; y: number; z: number }, vw: number, vh: number): Container {
      const b = B(), x = Math.floor(-cam.x / cam.z) - EDGE, y = Math.floor(-cam.y / cam.z) - EDGE, w = Math.ceil(vw / cam.z) + 1 + EDGE * 2, h = Math.ceil(vh / cam.z) + 1 + EDGE * 2;
      const first = !b.w; if (w !== b.w || h !== b.h) { b.w = w; b.h = h; b.post.size(w, h); }
      const fresh = lastT < 0 || look.t < lastT; if (look.t < lastT) for (const p of b.list) p.reset?.();
      const ticks = fresh ? 1 : Math.min(6, (look.t - lastT) * 60); lastT = look.t;
      b.f = { ...look, ticks, seen: { x, y, w, h } };
      b.world.position.set(-x, -y);
      b.out.scale.set(cam.z); b.out.position.set(cam.x + x * cam.z, cam.y + y * cam.z);
      if (first) warm(b, b.f);
      b.loose.removeChildren().forEach((c) => c.destroy({ children: true, context: true } as any));
      b.post.step(b.f);
      for (const p of b.list) p.begin(b.f, b.L);
      return b.loose;
    },
    /** paint it and hang it on `parent` */
    end(parent: Container): void {
      const b = B();
      for (const p of b.list) p.end();
      b.m.identity().translate(b.world.x, b.world.y);
      b.post.render(app, b.world, b.L.light, b.m);
      parent.addChild(b.out);
    },
    /** something happened: sparks, bent air, flashes, sound. Safe to call at any time, never touches the fight */
    event(name: Ev, x = 0, y = 0, n = 1): void {
      if (!Number.isFinite(x + y + n)) return;
      if (built && name === 'intro') { for (const p of built.list) p.reset?.(); lastT = 0; }   /* it comes before the new fight's first frame */
      if (built) for (const p of built.list) p.event?.(name, x, y, n);
      scalSound(NEU, name, x, n, built?.f?.box);
    },
    close(): void { closeScalSound(); lastT = -1; },
    release(): void { if (!built) return; api.detach(); for (const p of built.list) p.release(); built.post.release(); built.world.destroy({ children: true }); built.out.destroy(); built = null; }
  };
  return api;
}
