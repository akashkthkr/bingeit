// The renderer's patches (scripts/renderer-patches.mjs) still find their passages in the renderer as installed,
// and the ones that rewrite its fixed buffers give the same bytes as the loops they replace.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a build script, plain JavaScript
import { PATCHES, patchRenderer } from '../../scripts/renderer-patches.mjs';

const MAX_QUADS = 16384;
const dist = createRequire(import.meta.url).resolve('@solidtv/renderer').replace(/\/dist\/.*$/, '/dist/src/');
/** The binding's own files, from the renderer's. */
const binding = '../../../solid/dist/src/';
const files: Record<string, string> = {
  node: 'core/CoreNode.js',
  element: `${binding}core/elementNode.js`,
  sdf: 'core/text-rendering/SdfFontHandler.js',
  texture: 'core/renderers/webgl/WebGlCtxTexture.js',
  manager: 'core/CoreTextureManager.js',
  renderer: 'core/renderers/webgl/WebGlRenderer.js',
  utils: 'core/renderers/webgl/internal/RendererUtils.js',
};
const patched = (name: string) => {
  const id = resolve(dist + files[name]);
  return patchRenderer(readFileSync(id, 'utf8'), id) as string;
};

describe('the renderer\'s patches', () => {
  it('each find their passage once in the renderer as installed', () => {
    expect((PATCHES as unknown[]).length).toBe(Object.keys(files).length);
    for (const name of Object.keys(files)) expect(patched(name)).not.toBe(readFileSync(dist + files[name], 'utf8'));
    expect(patchRenderer('unpatched', '/elsewhere.js')).toBe('unpatched');
    expect(() => patchRenderer('nothing here', dist + files.sdf)).toThrow(/is not in .* exactly once/);
  });

  it('stop the animation running on a property when it is set anew, with other settings or at once', () => {
    // The renderer's own: a new animation of the property, the old one stopped first.
    const core = patched('node');
    const animateProp = core.slice(core.indexOf('    animateProp(name, value, settings) {'), core.indexOf('    animateToTarget(prop) {'));
    const started: string[] = [];
    const stopped: string[] = [];
    const createAnimation = (_manager: unknown, _node: unknown, props: Record<string, number>) => {
      const id = `${Object.keys(props)[0]}=${Object.values(props)[0]}`;
      return { props: undefined, start: () => (started.push(id), id), stop: () => void stopped.push(id) };
    };
    const node = new Function('createAnimation', `return { stage: {}, _animations: null, ${animateProp.trim().replace(/^animateProp/, 'animateProp')} };`)(createAnimation) as { animateProp(name: string, value: number, settings: object): unknown };
    const fade = { duration: 260 };
    node.animateProp('alpha', 0, fade);
    node.animateProp('x', 5, fade); // another property: nothing of alpha's is touched
    expect(stopped).toEqual([]);
    node.animateProp('alpha', 1, { duration: 1 }); // other settings: a new animation
    expect([started, stopped]).toEqual([['alpha=0', 'x=5', 'alpha=1'], ['alpha=0']]);
    // The binding's: a value set at once.
    const element = patched('element');
    const send = element.slice(element.indexOf('    _sendToLightningAnimatable(name, value) {'), element.indexOf('    _fireAnimationEvents('));
    const stops: string[] = [];
    const lng: Record<string, unknown> = { _animations: { alpha: { controller: { stop: () => void stops.push('alpha') } } } };
    const bound = new Function('Config', 'getPropertyAlias', `return { rendered: true, transition: false, ${send.trim()} };`)({ animationsEnabled: true }, (n: string) => n) as { lng: unknown; _sendToLightningAnimatable(name: string, value: number): void };
    bound.lng = lng;
    bound._sendToLightningAnimatable('alpha', 1);
    bound._sendToLightningAnimatable('y', 2); // nothing running on it
    expect([stops, lng.alpha, lng.y]).toEqual([['alpha'], 1, 2]);
    lng._animations = null; // a node never animated
    bound._sendToLightningAnimatable('alpha', 0);
    expect(lng.alpha).toBe(0);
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
