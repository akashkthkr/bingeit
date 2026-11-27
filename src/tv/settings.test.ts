import { describe, expect, it } from 'vitest';
import { workerPlatform } from './platform';
import { rendererSettings } from './settings';

describe('rendererSettings', () => {
  it('draws on the design canvas scaled to the screen, from the page\'s canvas, transparent over video', () => {
    const canvas = {} as OffscreenCanvas;
    const platform = workerPlatform(undefined);
    const at = (width: number, height: number) => rendererSettings(canvas, { width, height }, platform);
    expect(at(1920, 1080)).toMatchObject({ appWidth: 1920, appHeight: 1080, deviceLogicalPixelRatio: 1, devicePhysicalPixelRatio: 1, canvas, platform, clearColor: 0 });
    expect(at(1280, 720).deviceLogicalPixelRatio).toBeCloseTo(2 / 3);
    expect(at(3840, 2160).deviceLogicalPixelRatio).toBe(2);
    expect(at(1920, 1200).deviceLogicalPixelRatio).toBe(1); // letterboxed, never stretched
  });
});
