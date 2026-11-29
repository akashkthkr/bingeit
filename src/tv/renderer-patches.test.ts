// The renderer's patches (scripts/renderer-patches.mjs) still find their passages in the renderer as installed,
// and the ones that rewrite its fixed buffers give the same bytes as the loops they replace.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a build script, plain JavaScript
import { PATCHES, patchRenderer } from '../../scripts/renderer-patches.mjs';

const MAX_QUADS = 16384;
const dist = createRequire(import.meta.url).resolve('@solidtv/renderer').replace(/\/dist\/.*$/, '/dist/src/');
const files: Record<string, string> = {
  sdf: 'core/text-rendering/SdfFontHandler.js',
  texture: 'core/renderers/webgl/WebGlCtxTexture.js',
  manager: 'core/CoreTextureManager.js',
  renderer: 'core/renderers/webgl/WebGlRenderer.js',
  utils: 'core/renderers/webgl/internal/RendererUtils.js',
};
const patched = (name: string) => {
  const id = dist + files[name];
  return patchRenderer(readFileSync(id, 'utf8'), id) as string;
};

describe('the renderer\'s patches', () => {
  it('each find their passage once in the renderer as installed', () => {
    expect((PATCHES as unknown[]).length).toBe(Object.keys(files).length);
    for (const name of Object.keys(files)) expect(patched(name)).not.toBe(readFileSync(dist + files[name], 'utf8'));
    expect(patchRenderer('unpatched', '/elsewhere.js')).toBe('unpatched');
    expect(() => patchRenderer('nothing here', dist + files.sdf)).toThrow(/is not in .* exactly once/);
  });

  it('fill the index buffer as the loop did', () => {
    const code = patched('utils');
    const source = code.slice(code.indexOf('function createIndexBuffer'), code.indexOf('return buffer;', code.indexOf('function createIndexBuffer')) + 'return buffer;\n}'.length);
    let made: Uint16Array | undefined;
    const glw = { createBuffer: () => ({}), STATIC_DRAW: 1, elementArrayBufferData: (_buffer: unknown, data: Uint16Array) => void (made = data) };
    new Function('MAX_QUADS', `${source}; return createIndexBuffer;`)(MAX_QUADS)(glw);
    const want = new Uint16Array(MAX_QUADS * 6);
    for (let i = 0, j = 0; i < MAX_QUADS * 6; i += 6, j += 4) want.set([j, j + 1, j + 2, j + 2, j + 1, j + 3], i);
    expect(made).toEqual(want);
  });

  it('fill the quads\' corners as the loop did', () => {
    const fill = (PATCHES as Array<{ edits: Array<[string, string]> }>)[3]?.edits[0]?.[1] as string;
    const coords = new Float32Array(MAX_QUADS * 8);
    new Function('MAX_QUADS', 'nodeCoords', fill)(MAX_QUADS, coords);
    const want = new Float32Array(MAX_QUADS * 8);
    for (let i = 0; i < MAX_QUADS * 8; i += 8) want.set([0, 0, 1, 0, 0, 1, 1, 1], i);
    expect(coords).toEqual(want);
  });
});
