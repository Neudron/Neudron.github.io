/* Drives the mage art alone, on a clock you set: bundled and injected by shot.mjs. */
import { Application, TextureStyle } from 'pixi.js';
import { createArt } from '../../js/mage/art/index.ts';
import { createRoomMage } from '../../js/mage/art/room.ts';
import type { Stage } from '../../js/mage/types.ts';

(async () => {
  TextureStyle.defaultOptions.scaleMode = 'nearest';
  const app = new Application();
  await app.init({ width: 640, height: 360, autoStart: false, antialias: false, preference: 'webgl', background: 0x05040a, preserveDrawingBuffer: true });
  document.body.appendChild(app.canvas);
  app.canvas.style.cssText = 'width:1280px;height:720px;image-rendering:pixelated;display:block';
  const art = createArt(app.renderer, {
    motion: { reduced: () => !!(window as any).reduced, calmFlash: () => !!(window as any).reduced },
    icon: (id) => { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d')!; g.fillStyle = id === 'blade' ? '#e9d9a6' : '#d49aff'; g.fillRect(7, 1, 2, 14); g.fillRect(3, 9, 10, 2); return c; }
  }), room = createRoomMage();
  app.stage.addChild(art.view, room.view);
  await Promise.all([art.ready, room.ready]);
  let stage: Stage = { him: 18, you: 15, look: 0, mood: 'still', hand: 'rest', wax: 0, hat: 0 };
  let now = 1000;
  const step = (frames: number): void => { for (let i = 0; i < frames; i++) { now += 1000 / 60; if (art.view.visible) art.draw(stage, now); if (room.view.visible) room.draw(320, 250, now, near); } app.render(); };
  let near = false;
  room.view.visible = false;
  (window as any).m = {
    art, room, step,
    again: () => { app.stage.removeChild(art.view); app.stage.addChildAt(art.view, 0); },
    set: (s: Partial<Stage>, frames = 30) => { stage = { ...stage, ...s }; step(frames); },
    scene: (isRoom: boolean, isNear = false) => { room.view.visible = isRoom; art.view.visible = !isRoom; near = isNear; step(20); },
    now: () => now
  };
})();
