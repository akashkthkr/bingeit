import { describe, expect, it } from 'vitest';
import { probeGpu, type StageLike } from './gpu-probe';

describe('probeGpu', () => {
  it('reports uploads and text drawing a second after the last, naming the slow ones', () => {
    let clock = 0;
    const lines: string[] = [];
    const timers: Array<() => void> = [];
    const stage: StageLike = {
      txManager: { uploadTexture: (t) => ((clock += t.dimensions === undefined ? 1 : 20), t.props?.src !== 'loaded') },
      textRenderers: { canvas: { renderText: (p) => ((clock += p.text.length), 'layout') } },
    };
    probeGpu(stage, (l) => lines.push(l), () => clock, (f) => timers.push(f));
    expect(stage.txManager.uploadTexture({ dimensions: { w: 1920, h: 1080 } })).toBe(true);
    expect(stage.txManager.uploadTexture({ dimensions: null })).toBe(true);
    expect(stage.txManager.uploadTexture({ props: { src: 'loaded' } })).toBe(false); // nothing uploaded: not counted
    expect(stage.textRenderers['canvas']?.renderText({ text: 'A skilled bodyguard is assigned' })).toBe('layout');
    expect(stage.textRenderers['canvas']?.renderText({ text: 'Hi' })).toBe('layout');
    expect(timers.length).toBe(1);
    timers[0]?.();
    expect(lines).toEqual(['gpu: 2 uploads 40 ms, 2 texts 33 ms; upload 1920x1080 20 ms, upload ? 20 ms, text "A skilled bodygu" 31 ms']);
    stage.textRenderers['canvas']?.renderText({ text: 'x' });
    timers[1]?.();
    expect(lines[1]).toBe('gpu: 0 uploads 0 ms, 1 texts 1 ms');
  });

  it('works without a canvas text engine, and with the real timer', () => {
    const stage: StageLike = { txManager: { uploadTexture: () => true }, textRenderers: {} };
    expect(() => probeGpu(stage, () => {}, () => 0)).not.toThrow();
    expect(() => probeGpu({ txManager: { uploadTexture: () => true } }, () => {}, () => 0)).not.toThrow();
    expect(() => probeGpu({}, () => {}, () => 0)).not.toThrow(); // the DOM renderer, under test
  });
});
