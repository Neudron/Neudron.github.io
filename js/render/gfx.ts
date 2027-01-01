/* Pixi loads after discovery; scene painters opt in separately. */
import { Application, CanvasSource, Color, ColorMatrixFilter, Container, DefaultBatcher, GlProgram, Graphics, Matrix, Rectangle, RenderTexture, Sprite, Text, Texture, TextureStyle, TilingSprite, BufferImageSource, Geometry, Mesh, Shader, UniformGroup } from 'pixi.js';
import { makeGrade } from './grade';
import { attachLight } from './light';
import { attachPolt } from './polt';
import { attachScal } from '../scal/gfx/index.ts';
import { Host } from '../exo/host.ts';
import { registerDev } from '../exo/dev.ts';
import { WalkHost } from '../exo/walk-host.ts';
import { mountPolt } from '../polt/host.ts';
import { mountMage } from '../mage/index.ts';
import { createArt } from '../mage/art/index.ts';
import { createRoomMage } from '../mage/art/room.ts';
import { mountDungeon } from '../dungeon/kinds/index.ts';
import { mountScene } from '../dungeon/gfx/layer.ts';
import { SRC as GRADE } from './grade';
import { SRC as LIGHT } from './light';
import { SRC as ECTO } from './polt-ecto';
import { SRC as HALL } from '../polt/gfx/hall-layer.ts';
import { SRC as STONE } from '../dungeon/gfx/layer.ts';
import { SRC as MAGE } from '../mage/art/light.ts';
import { SRC as S1 } from '../scal/gfx/marks.ts';
import { SRC as S2 } from '../scal/gfx/place.ts';
import { SRC as S3 } from '../scal/gfx/post.ts';
import { SRC as S4 } from '../scal/gfx/beams.ts';
import { SRC as S5 } from '../scal/gfx/witch.ts';
import { SRC as S6 } from '../scal/gfx/shots.ts';
import { SRC as S7 } from '../scal/gfx/cast.ts';
import { SRC as S8 } from '../scal/gfx/fx.ts';
import { SRC as E1 } from '../exo/gfx/shaders.ts';
import { SRC as E2 } from '../exo/gfx/sky.ts';
import { SRC as E3 } from '../exo/gfx/box.ts';
import { SRC as E4 } from '../exo/gfx/post.ts';

(function () {
  const NEU: any = ((window as any).NEU = (window as any).NEU || {});
  function on(_name: string): boolean { return true; }
  /* a bullet has to be seen against its arena: these fights take the grade at part strength. The quiz and the photo desk are half page layers: css grades them whole (#ash) */
  const FIGHT: Record<string, number> = { scal: 1, exo: 1, draedon: 1, bullet: 1, dark: 1, quiz: 0, photo: 0 };   /* 1 = part strength (MOOD.fight), 0 = none */
  /* pixelation grid target (short-side virtual lines): 1080 lines = one device pixel up to 1080p, Neu's F2 choice; HUD strips stay unpixelated */
  const PIX_FINE = new Set(['scal', 'exo', 'draedon', 'bullet', 'dark', 'polt', 'rhythm']);
  const HUD_GUARD: Record<string, number> = { plat: -56, scal: 54, exo: 54, draedon: 54, bullet: 54, dark: 54, polt: 54, rhythm: 54 };

  /* the grade's live knobs (js/studio edits them): colour kept, darkness, darkness in a fight, pixel lines, pixel lines in a fight */
  const MOOD = { keep: 1, dark: 0.90, fight: 0.54, lines: 1080, fightLines: 1080 };

  /* No 2D fallback for players (ruling R4/C11): if WebGL cannot start, the
     recovery screen (DOM) replaces the game. ?renderer=2d is a capture
     flag only: it skips WebGL so painters stay on their 2D paths for
     screenshots. It never ships as a player path. */
  const capture2d = new URLSearchParams(location.search).get('renderer') === '2d';
  function notice(): void {
    if (document.getElementById('gfxRecovery')) return;
    const el = document.createElement('div');
    el.id = 'gfxRecovery';
    el.setAttribute('role', 'alert');
    el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#08080B;color:#EDE7DE;' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;font-family:"Pixelify Sans"';
    const h = document.createElement('h1'); h.textContent = 'Graphics could not start';
    h.style.cssText = 'font-size:32px;line-height:1.2;margin:0';
    const p = document.createElement('p');
    p.textContent = 'This game needs WebGL. Try enabling hardware acceleration, updating the browser, or another browser. The page below still works.';
    p.style.cssText = 'font-size:16px;line-height:1.5;max-width:560px;margin:0';
    const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'try again';
    btn.style.cssText = 'font:16px "Pixelify Sans";white-space:nowrap;padding:8px 16px;background:#08080B;color:#EDE7DE;border:1px solid #8C2F4A;cursor:pointer';
    btn.addEventListener('click', () => location.reload());
    const shelf = document.createElement('div');
    shelf.id = 'gfxDemoShelf';
    shelf.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px';
    const cap = document.createElement('p'); cap.textContent = 'demo shelf (runs without WebGL):';
    cap.style.cssText = 'font-size:16px;margin:0;color:#8A8598';
    const dc = document.createElement('canvas'); dc.width = 256; dc.height = 144;
    dc.style.cssText = 'border:1px solid #2a2a35;image-rendering:pixelated;background:#050507';
    shelf.appendChild(cap); shelf.appendChild(dc);
    el.appendChild(h); el.appendChild(p); el.appendChild(btn); el.appendChild(shelf);
    document.body.appendChild(el);
    const g = dc.getContext('2d');
    if (!g) return;
    let reduced = false;
    try { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
    const frame = (t: number) => {
      g.imageSmoothingEnabled = false; g.fillStyle = '#050507'; g.fillRect(0, 0, 256, 144);
      const x = reduced ? 120 : Math.round(16 + (t / 14) % 208), y = reduced ? 64 : Math.round(64 + Math.sin(t / 300) * 40);
      g.fillStyle = '#E23B55'; g.fillRect(x, y, 16, 16); g.fillStyle = '#EDE7DE'; g.fillRect(x, y, 16, 4);
      g.fillStyle = '#C9C2D8'; g.font = 'bold 32px "Pixelify Sans"'; g.fillText('neu.ac', 8, 32);
      if (!reduced && document.getElementById('gfxRecovery')) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  window.addEventListener('neu-webgl-fail', () => notice());
  if ((NEU as any).webglFail) notice();   /* page renderer may have failed before this module loaded */

  /* A failed failIfMajorPerformanceCaveat:true init poisons later context
     creation on software GL (SwiftShader): the retry then fails too and no
     renderer ever starts ("graphics failed: <room>"). Probe the renderer
     on a throwaway canvas first, and only refuse the caveat on hardware. */
  function softwareGL(): boolean {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return false;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const rend = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return /swiftshader|llvmpipe|software rasterizer/i.test(rend);
    } catch (_) { return false; }
  }

  /* Pixi asks for a shader the moment it is first drawn, and then the page stands still until the driver has built it: 30 in a
     row froze the way into the Calamitas fight for 3 to 6 s. Linked here beforehand and not asked about until they are done, the same
     sources come back from the browser's cache. Every room's own go first, together. The fights' go one at a time, and only while the
     player stands still in a room or on the page: some drivers hold the picture while they build one. */
  function prelink(renderer: any): void {
    const gl: WebGL2RenderingContext = renderer.gl, ext = gl.getExtension('KHR_parallel_shader_compile');
    if (!ext) return;   /* without it there is no asking whether one is done */
    const link = (p: GlProgram, done: () => void): void => {
      const g = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, p.vertex!], [gl.FRAGMENT_SHADER, p.fragment!]] as [number, string][]) {
        const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(g, s); gl.deleteShader(s);
      }
      gl.linkProgram(g);
      const ask = (): void => { if (gl.isContextLost()) return; if (!gl.getProgramParameter(g, ext.COMPLETION_STATUS_KHR)) { setTimeout(ask, 30); return; } gl.deleteProgram(g); done(); };
      setTimeout(ask, 30);
    };
    const later = [STONE, HALL, ECTO, MAGE, S1, S2, S3, S4, S5, S6, S7, S8, E1, E2, E3, E4].flat();
    let stir = performance.now(); const held = new Set<string>();   /* a gamepad's key comes down once and does not repeat */
    for (const on of ['keydown', 'keyup', 'blur', 'pointerdown', 'pointermove', 'wheel']) addEventListener(on, (e: any) => {
      stir = performance.now(); if (on === 'keydown') held.add(e.code); else if (on === 'keyup') held.delete(e.code); else if (on === 'blur') held.clear();
    }, { capture: true, passive: true });
    const next = (): void => {
      if (!later.length) return;
      const at = NEU.kernel?.current();
      if ((at && at !== 'engine') || held.size || performance.now() - stir < 1500) { setTimeout(next, 300); return; }
      link(GlProgram.from(later.shift()!), next);
    };
    const first = [new DefaultBatcher({ maxTextures: renderer.limits.maxBatchableTextures }).shader.glProgram /* the one Pixi shares */, renderer.renderPipes.graphics?._adaptor?.shader?.glProgram, ...[LIGHT, GRADE].flat().map((src) => GlProgram.from(src))].filter(Boolean);
    let left = first.length; for (const p of first) link(p, () => { if (!--left) next(); });
  }

  /* Painters reach Pixi through NEU.gfx.pixi; name only what they use so the bundle treeshakes the rest. */
  const pixi = { Application, BufferImageSource, CanvasSource, Color, ColorMatrixFilter, Container, Geometry, GlProgram, Graphics, Matrix, Mesh, Rectangle, RenderTexture, Shader, Sprite, Text, Texture, TextureStyle, TilingSprite, UniformGroup };
  (async () => {
    if (capture2d) { (NEU as any).gfxCapture2d = true; return; }
    pixi.TextureStyle.defaultOptions.scaleMode = 'nearest';
    const soft = softwareGL();
    if (soft) { (NEU as any).lowEnd = true; if (NEU.perf && NEU.perf.applyLowEnd) NEU.perf.applyLowEnd(); }
    let app!: InstanceType<typeof pixi.Application>;
    /* first try refuses software GL; the retry accepts it (skipped when the probe already knows) */
    for (const caveat of (soft ? [false] : [true, false])) {
      try {
        app = new pixi.Application();
        await app.init({ autoStart: false, backgroundAlpha: 0, antialias: false, roundPixels: true,
          preference: ['webgl'], failIfMajorPerformanceCaveat: caveat, resolution: 1 });
        break;
      } catch (_) {
        try { app.destroy(); } catch (_e) { /* half-built */ }
        if (!caveat) { notice(); return; }
      }
    }
    try { prelink(app.renderer); } catch (_) { /* they are built when they are first drawn */ }
    let contextLost = false;
    const lost = (): boolean => contextLost || !!(app.renderer as any).gl?.isContextLost?.();
    const roots = new Map<string, Container>();
    const textures = new Map<string, { texture: Texture, bake: () => HTMLCanvasElement }>();
    const textCache = new Map<string, { texture: Texture, bake: () => HTMLCanvasElement, frame: number }>();
    let renderFrame = 0;
    function collectTextures(node: any, out: Set<Texture>): void {
      if (!node || node.destroyed) return;
      if (node.texture) out.add(node.texture);
      const ch = node.children;
      if (ch) for (let i = 0; i < ch.length; i++) collectTextures(ch[i], out);
    }
    function pruneTextCache(target: number): void {
      if (textCache.size <= target) return;
      const inUse = new Set<Texture>();
      collectTextures(app.stage, inUse);
      for (const [k, e] of Array.from(textCache.entries())) {
        if (textCache.size <= target) break;
        if (e.frame === renderFrame || inUse.has(e.texture)) {
          textCache.delete(k);
          textCache.set(k, e);
          continue;
        }
        if (!e.texture.destroyed) e.texture.destroy(true);
        textCache.delete(k);
      }
    }
    const top = new pixi.Container();
    app.stage.addChild(top);
    let original: HTMLCanvasElement | null = null;
    const polt = attachPolt(app);
    const light = attachLight(app), grade = makeGrade();
    /* js/exo paints its own art-pixel picture and its own dark: the page grade stays off it */
    const OWN = new Set(['exo', 'draedon', 'scal', 'mage', 'cards']);
    const scal = attachScal(app, NEU);
    let exoHost: Host | null = null;
    const exo = { host: () => exoHost || (exoHost = new Host(app, NEU)) };
    let drHost: Host | null = null;
    const draedon = { host: () => drHost || (drHost = new Host(app, NEU)) };
    app.stage.filters = [grade];
    const api = { pixi, renderer: app.renderer, root, top, texture, text, present, repaint, snapshot, release, polt, scal, light, grade, exo, draedon, walk: new WalkHost(NEU), mood: MOOD, mounted: null as string | null, zoom: 1 /* the fight camera's, while its world is drawn */,
      /* boxes of small text the pixel grid must not touch, by name: [x, y, w, h] in the scene's px. It keeps one pixel of each block, which eats 16px letters. */
      sharp: {} as Record<string, number[]> };

    function root(name: string): Container {
      let child = roots.get(name);
      if (!child) {
        child = new pixi.Container();
        child.visible = false;
        roots.set(name, child);
        app.stage.addChildAt(child, app.stage.children.length - 1);
      }
      return child;
    }
    function texture(key: string, bake: () => HTMLCanvasElement): Texture {
      let entry = textures.get(key);
      if (!entry || entry.texture.destroyed) {
        entry = { texture: new pixi.Texture({ source: new pixi.CanvasSource({ resource: bake(), scaleMode: 'nearest' }) }), bake };
        textures.set(key, entry);
      }
      return entry.texture;
    }
    let measureCtx: CanvasRenderingContext2D | null = null;
    function text(str: string, style: any = {}): any {
      const s = String(str ?? '');
      const fam = Array.isArray(style.fontFamily)
        ? style.fontFamily.map((f: string) => /[\s,]/.test(f) && !/^["']/.test(f) ? `"${f}"` : f).join(', ')
        : (style.fontFamily || 'Pixelify Sans');
      /* Bake at the mounted root's device scale (fight scale x DPR) and draw the sprite at 1/k:
         a 16px label magnified 3x by nearest filtering was the pixelated fight text. */
      const mr = api.mounted ? roots.get(api.mounted) : null;
      const k = mr ? Math.min(4, Math.max(1, Math.round((mr.scale.x || 1) * api.zoom * 4) / 4)) : 1;
      const sz = (style.fontSize || 16) * k;
      const wt = style.fontWeight ? style.fontWeight + ' ' : '';
      const st = style.fontStyle ? style.fontStyle + ' ' : '';
      const font = `${st}${wt}${sz}px ${fam}`;
      const fill = style.fill !== undefined ? String(style.fill) : '#ffffff';
      const sk = style.stroke;
      const skCol = sk && sk.color ? String(sk.color) : '';
      const skW = (sk && sk.width ? Number(sk.width) : 0) * k;
      const key = `${s}\x00${font}\x00${fill}\x00${skCol}\x00${skW}`;
      let entry = textCache.get(key);
      if (entry && !entry.texture.destroyed) {
        entry.frame = renderFrame;
        textCache.delete(key);
        textCache.set(key, entry);
      } else {
        const bake = () => {
          if (!measureCtx) {
            const mc = document.createElement('canvas');
            measureCtx = mc.getContext('2d');
          }
          /* ZWNJ after f breaks Pixelify fi/fl ligatures on canvas (ctx.fontVariantLigatures is absent in Chromium); measured width then matches DOM liga-off. */
          const lines = s.split('\n').map((l) => l.replace(/f(?=[fil])/gi, 'f\u200C'));
          const lh = Math.ceil(sz * 1.25);
          const pad = Math.ceil(skW) + 2;
          let maxW = 1;
          if (measureCtx) {
            measureCtx.font = font;
            for (let i = 0; i < lines.length; i++) {
              const w = Math.ceil(measureCtx.measureText(lines[i]).width);
              if (w > maxW) maxW = w;
            }
          }
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, maxW + pad * 2);
          cv.height = Math.max(1, lines.length * lh + pad * 2);
          const g = cv.getContext('2d');
          if (g) {
            g.imageSmoothingEnabled = false;
            g.font = font;
            g.textBaseline = 'top';
            g.textAlign = 'left';
            for (let i = 0; i < lines.length; i++) {
              const y = pad + i * lh;
              if (skW > 0 && skCol) {
                g.lineJoin = 'round';
                g.strokeStyle = skCol;
                g.lineWidth = skW;
                g.strokeText(lines[i], pad, y);
              }
              if (fill !== 'transparent') {
                g.fillStyle = fill;
                g.fillText(lines[i], pad, y);
              }
            }
          }
          return cv;
        };
        if (textCache.size >= 512) pruneTextCache(384);
        entry = { texture: new pixi.Texture({ source: new pixi.CanvasSource({ resource: bake(), scaleMode: 'nearest' }) }), bake, frame: renderFrame };
        textCache.set(key, entry);
      }
      const sp = new pixi.Sprite(entry.texture) as any;
      sp.scale.set(1 / k);
      sp.text = s;
      sp.style = style;
      return sp;
    }
    /* a snapshot goes back through the stage in a transition, so it is taken before the grade; only a canvas that leaves the stage keeps it */
    function snapshot(graded = false): HTMLCanvasElement {
      grade.enabled = graded && !OWN.has(api.mounted || '');
      try {
        return app.renderer.extract.canvas({ target: app.stage,
          frame: new pixi.Rectangle(0, 0, app.canvas.width, app.canvas.height) }) as HTMLCanvasElement;
      } finally { grade.enabled = !OWN.has(api.mounted || ''); }
    }
    function swapOut(copy: boolean): void {
      if (!original) return;
      try {
        if (copy && !lost()) {
          app.render();
          const ctx = original.getContext('2d');
          if (ctx) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, original.width, original.height); ctx.drawImage(snapshot(true), 0, 0); ctx.restore(); }
        }
      } finally {
        app.canvas.replaceWith(original);
        original = null;
        if (api.mounted) root(api.mounted).visible = false;
        api.mounted = null; api.sharp = {};
      }
    }
    function present(name: string, cv: HTMLCanvasElement): void {
      if (!name || !cv || !NEU.kernel || name !== NEU.kernel.current()) return;
      if (api.mounted && (api.mounted !== name || original !== cv)) swapOut(true);
      if (!on(name)) return;
      if (!original) {
        if (!cv.parentNode) return;
        for (const attr of Array.from(app.canvas.attributes)) app.canvas.removeAttribute(attr.name);
        for (const attr of Array.from(cv.attributes)) app.canvas.setAttribute(attr.name, attr.value);
        cv.replaceWith(app.canvas);
        original = cv;
        api.mounted = name;
        root(name).visible = true;
      }
      /* the attribute copy above already set canvas.width, so compare the renderer's own size */
      if (app.renderer.width !== cv.width || app.renderer.height !== cv.height) app.renderer.resize(cv.width, cv.height);
      app.canvas.style.cssText = cv.style.cssText;
      const transform = cv.getContext('2d')?.getTransform();
      if (transform) root(name).setFromMatrix(new pixi.Matrix(transform.a, transform.b, transform.c, transform.d, transform.e, transform.f));
      const mood = grade.resources.fu.uniforms.uMood;
      mood[0] = MOOD.keep;
      mood[1] = name in FIGHT ? FIGHT[name] * MOOD.fight : MOOD.dark * (name === 'plat' ? NEU.plat?.level0?.()?.scene?.mood ?? 1 : 1);   /* a level with a scene brings its own dark (js/dungeon/gfx/layer.ts) */
      mood[2] = Math.max(1, Math.round(Math.min(cv.width, cv.height) / (PIX_FINE.has(name) ? MOOD.fightLines : MOOD.lines)));
      mood[3] = HUD_GUARD[name] ?? 0;
      const boxes = Object.values(api.sharp), T = transform || { a: 1, d: 1, e: 0, f: 0 };
      grade.resources.fu.uniforms.uSharp.fill(0);
      boxes.slice(0, 4).forEach(([x, y, w, h], i) => grade.resources.fu.uniforms.uSharp.set([x * T.a + T.e, y * T.d + T.f, (x + w) * T.a + T.e, (y + h) * T.d + T.f], i * 4));
      grade.resources.fu.update();
      grade.enabled = !OWN.has(name);
      renderFrame++;
      if (!lost()) app.render();
    }
    function repaint(): void {
      if (api.mounted && original) present(api.mounted, original);
    }
    function release(name: string): void {
      const matches = (key: string) => key === name || key.startsWith(name + '/');
      if (api.mounted && matches(api.mounted)) swapOut(true);
      for (const [key, child] of roots) if (matches(key)) { child.destroy({ children: true, context: true }); roots.delete(key); }
      for (const [key, entry] of textures) if (matches(key)) { entry.texture.destroy(true); textures.delete(key); }
      if (matches('polt')) polt.release();
      if (matches('scal')) scal.release();
      pruneTextCache(256);
    }
    /* Pixi's GlContextSystem preventDefaults the loss; simulation and input keep running, present() just skips the render. */
    app.canvas.addEventListener('webglcontextlost', () => { contextLost = true; });
    app.canvas.addEventListener('webglcontextrestored', () => {
      contextLost = false;
      for (const entry of textures.values()) {
        if (entry.texture.destroyed) continue;
        try { entry.texture.source.resource = entry.bake(); entry.texture.source.update(); } catch (_) { /* keep old pixels */ }
      }
      for (const entry of textCache.values()) {
        if (entry.texture.destroyed) continue;
        try { entry.texture.source.resource = entry.bake(); entry.texture.source.update(); } catch (_) { /* keep old pixels */ }
      }
    });
    /* Text baked before the webfont arrived keeps fallback glyphs/metrics
       forever: the cache key carries no loaded-state. Re-bake once fonts
       are in, same recovery as the context-restore path above. */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        for (const entry of textCache.values()) {
          if (entry.texture.destroyed) continue;
          try { entry.texture.source.resource = entry.bake(); entry.texture.source.update(); } catch (_) { /* keep old pixels */ }
        }
      }, () => {});
    }
    NEU.gfx = api;
    registerDev(NEU, exo.host, draedon.host); mountPolt(NEU); mountMage(NEU, createArt); mountScene(NEU); mountDungeon(NEU, createRoomMage);
    /* the dungeon's first stone, painted a few ms at a time while he is by the crack above it: on the way in it was a freeze */
    let painting = false;
    NEU.prewarm = (): void => {
      if (painting) return; painting = true;
      setTimeout(function paint(): void {
        const P = NEU.plat, at = P?.levels?.d0?.spawn, scene = P?.levels?.dgn?.scene;
        if (at && scene && NEU.activeMinigame !== 'plat' && !scene.warm(at.x * 16, at.y * 16, performance.now() + 4)) setTimeout(paint, 30);
      }, 600);
    };
  })().catch(() => { delete NEU.gfx; notice(); });
})();
