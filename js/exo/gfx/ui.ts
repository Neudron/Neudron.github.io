/* What the HUD and the select screen share: their scale, the way from the world to their px, and baked text. */
import { Sprite, Texture, type Container } from 'pixi.js';
import type { Stage } from './stage.ts';

/** Both grow with the picture: half a step for every whole step of the art pixel (1080p = 1.5). They are laid out in px of that size;
    text is baked at its real size, so it stays sharp. */
export let K = 1;
export function fitUi(st: Stage, root: Container): { w: number; h: number } {
  K = Math.max(1, Math.floor(Math.min(st.w / 640, st.h / 302) / st.dpr) / 2);
  root.scale.set(K);
  return { w: st.w / st.dpr / K, h: st.h / st.dpr / K };
}
export const css = (st: Stage, x: number, y: number): { x: number; y: number } => { const p = st.css(x, y); p.x /= K; p.y /= K; return p; };

export class Label {
  sp = new Sprite();
  private key = '';
  constructor(parent: Container, ax = 0, ay = 0) { this.sp.anchor.set(ax, ay); parent.addChild(this.sp); }
  set(N: any, str: string, size: number, fill: string, stroke?: string, strokeW = 0, bold = false): void {
    const k = [str, size, fill, stroke, strokeW, bold, K].join('\0');
    if (k === this.key && (!str || (this.sp.texture && !this.sp.texture.destroyed))) return;
    this.key = k; this.sp.visible = !!str;
    if (!str) { this.sp.texture = Texture.EMPTY; return; }
    const style: any = { fontFamily: '"Pixelify Sans"', fontSize: size * K, fill };
    if (bold) style.fontWeight = 'bold';
    if (stroke && strokeW > 0) style.stroke = { color: stroke, width: strokeW * K };
    const t = N.gfx.text(str, style);
    this.sp.texture = t.texture; this.sp.scale.set(t.scale.x / K, t.scale.y / K);
    t.destroy();
  }
}
