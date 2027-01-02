/* Shared globals for TS sources. Runtime shape lives in the ES5 js/ files. */
interface Window {
  NEU: {
    gfx?: {
      pixi: Pick<typeof import('pixi.js'), 'Application' | 'CanvasSource' | 'Color' | 'ColorMatrixFilter' | 'Container' | 'Graphics' | 'Matrix' | 'Rectangle' | 'RenderTexture' | 'Sprite' | 'Text' | 'Texture' | 'TextureStyle' | 'TilingSprite'>;
      renderer: import('pixi.js').Renderer;
      on(name: string): boolean;
      root(name: string): import('pixi.js').Container;
      top: import('pixi.js').Container;
      texture(key: string, bake: () => HTMLCanvasElement): import('pixi.js').Texture;
      present(name: string, canvas: HTMLCanvasElement): void;
      snapshot(): HTMLCanvasElement;
      release(name: string): void;
      mounted: string | null;
    };
    pageGfx?: {
      pixi: Pick<typeof import('pixi.js'), 'WebGLRenderer' | 'Container' | 'Sprite' | 'Texture' | 'Graphics' | 'CanvasSource'>;
      renderer: import('pixi.js').WebGLRenderer;
      stage(id: string): import('pixi.js').Container;
      render(id: string): void;
    };
    touch?: {
      refresh(): void;
      releaseAll(): void;
      setMode(mode: 'auto' | 'on' | 'off'): void;
      setLayout(layout: 'stick' | 'dpad'): void;
      setSize(size: 's' | 'm' | 'l'): void;
      setOpacity(opacity: 'low' | 'mid' | 'high'): void;
      setHaptics(on: boolean): void;
      setSwap(on: boolean): void;
      setEditMode(on: boolean): void;
      resetPositions(): void;
      toggleExpand(open?: boolean): void;
      toggleShiftLock(on?: boolean): void;
      context(): string;
      isEnabled(): boolean;
      isVisible(): boolean;
      held(): string[];
    };
    preferM4a?: () => boolean;
    audioUrl?: (url: string) => string;
    [key: string]: any;
  };
}
