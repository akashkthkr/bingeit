import { describe, expect, it, vi } from 'vitest';
import { workerPlatform } from './platform';

describe('workerPlatform', () => {
  it('gives the renderer a new scratch canvas every time, never the screen\'s', () => {
    const made: unknown[] = [];
    const Platform = workerPlatform(undefined, new Set(), () => {
      const canvas = { width: 1, height: 1 } as unknown as OffscreenCanvas;
      made.push(canvas);
      return canvas;
    });
    const platform = new Platform();
    const a = platform.createCanvas();
    const b = platform.createCanvas();
    expect(a).not.toBe(b);
    expect(made).toEqual([a, b]);
  });

  it('mounts nowhere: the canvas is already on screen', () => {
    const element = new (workerPlatform(undefined))().getElementById('app') as unknown as { appendChild(): void; removeChild(): void };
    expect(() => element.appendChild()).not.toThrow();
    expect(() => element.removeChild()).not.toThrow();
  });

  it('leaves out the faces of fonts the worker registers itself', () => {
    const add = vi.fn();
    const Platform = workerPlatform({ add }, new Set(['Bricolage Grotesque']));
    new Platform().addFont({ family: '"Bricolage Grotesque"' } as FontFace);
    new Platform().addFont({ family: 'Other' } as FontFace);
    expect(add.mock.calls.map(([f]) => f.family)).toEqual(['Other']);
  });

  it('adds fonts to the worker\'s font set, when it has one', () => {
    const add = vi.fn();
    const font = { family: 'Manrope' } as FontFace;
    new (workerPlatform({ add }))().addFont(font);
    expect(add).toHaveBeenCalledWith(font);
    expect(() => new (workerPlatform(undefined))().addFont(font)).not.toThrow();
  });

  it('makes real scratch canvases by default', () => {
    class FakeOffscreen {
      constructor(
        readonly width: number,
        readonly height: number,
      ) {}
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreen);
    expect(new (workerPlatform(undefined))().createCanvas()).toEqual(new FakeOffscreen(1, 1));
    vi.unstubAllGlobals();
  });
});
