import type * as PIXI from 'pixi.js';

export interface PoltGfx {
  begin(w: number, h: number): PIXI.Container | null;
  stamp(stage: PIXI.Container, texture: PIXI.Texture, x: number, y: number, r: number, alpha: number): void;
  end(parent: PIXI.Container, w: number, h: number): void;
  release(): void;
}

export function attachPolt(pixi: typeof PIXI, app: PIXI.Application): PoltGfx {
  let rt: PIXI.RenderTexture | null = null;
  let rtW = 0;
  let rtH = 0;
  let glowStage: PIXI.Container | null = null;
  let outSprite: PIXI.Sprite | null = null;
  const pool: PIXI.Sprite[] = [];
  let used = 0;

  function begin(w: number, h: number): PIXI.Container | null {
    const bw = Math.max(1, w >> 1);
    const bh = Math.max(1, h >> 1);
    if (!rt || rt.destroyed) {
      rt = pixi.RenderTexture.create({ width: bw, height: bh, scaleMode: 'nearest', dynamic: true });
      rtW = bw;
      rtH = bh;
    } else if (rtW !== bw || rtH !== bh) {
      rt.resize(bw, bh);
      rtW = bw;
      rtH = bh;
    }
    if (!glowStage || glowStage.destroyed) {
      glowStage = new pixi.Container();
    }
    glowStage.scale.set(0.5, 0.5);
    used = 0;
    return glowStage;
  }

  function stamp(stage: PIXI.Container, texture: PIXI.Texture, x: number, y: number, r: number, alpha: number): void {
    if (!stage || stage !== glowStage || !texture) return;
    let sprite = pool[used];
    if (!sprite || sprite.destroyed) {
      sprite = new pixi.Sprite(texture);
      pool[used] = sprite;
    } else {
      sprite.texture = texture;
    }
    used++;
    const s = Math.max(2, r | 0);
    sprite.position.set((x - s) | 0, (y - s) | 0);
    sprite.width = s << 1;
    sprite.height = s << 1;
    sprite.alpha = alpha;
    sprite.blendMode = 'add';
    sprite.visible = true;
    if (sprite.parent !== stage) stage.addChild(sprite);
  }

  function end(parent: PIXI.Container, w: number, h: number): void {
    if (!rt || rt.destroyed || !glowStage || glowStage.destroyed || !parent) return;
    for (let i = used; i < pool.length; i++) {
      if (pool[i] && !pool[i].destroyed) pool[i].visible = false;
    }
    app.renderer.render({ container: glowStage, target: rt, clear: true, clearColor: [0, 0, 0, 0] });
    if (!outSprite || outSprite.destroyed) {
      outSprite = new pixi.Sprite(rt);
    } else {
      outSprite.texture = rt;
    }
    outSprite.position.set(0, 0);
    outSprite.width = w;
    outSprite.height = h;
    outSprite.alpha = 0.35;
    outSprite.blendMode = 'normal';
    outSprite.visible = true;
    if (outSprite.parent !== parent) parent.addChild(outSprite);
  }

  function release(): void {
    if (outSprite && !outSprite.destroyed) outSprite.destroy();
    outSprite = null;
    if (glowStage && !glowStage.destroyed) glowStage.destroy({ children: true, context: true });
    glowStage = null;
    pool.length = 0;
    used = 0;
    if (rt && !rt.destroyed) rt.destroy(true);
    rt = null;
    rtW = 0;
    rtH = 0;
  }

  return { begin, stamp, end, release };
}
