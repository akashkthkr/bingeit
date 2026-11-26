import { describe, expect, it } from 'vitest';
import { selectQuality, type QualityOption } from './select-quality';

const option = (overrides: Partial<QualityOption>): QualityOption => ({
  label: '1080p',
  height: 1080,
  sizeBytes: 2_000_000_000,
  seeds: 50,
  ...overrides,
});

// A two-hour film; sizes below are chosen so bitrate = sizeBytes * 8 / 7200.
const DURATION = 7200;
const p720 = option({ label: '720p', height: 720, sizeBytes: 900_000_000 }); // 1.0 Mbps
const p1080 = option({ label: '1080p', height: 1080, sizeBytes: 1_800_000_000 }); // 2.0 Mbps
const p2160 = option({ label: '2160p', height: 2160, sizeBytes: 9_000_000_000 }); // 10 Mbps

describe('selectQuality', () => {
  it('returns undefined when there are no options', () => {
    expect(selectQuality([], { bandwidthBps: 50e6, durationSeconds: DURATION })).toBeUndefined();
  });

  it('picks the highest resolution the connection can sustain', () => {
    const picked = selectQuality([p720, p2160, p1080], { bandwidthBps: 50e6, durationSeconds: DURATION });
    expect(picked).toBe(p2160);
  });

  it('keeps headroom, so a stream needing all of the bandwidth is skipped', () => {
    const picked = selectQuality([p720, p1080, p2160], { bandwidthBps: 10e6, durationSeconds: DURATION });
    expect(picked).toBe(p1080);
  });

  it('skips options nobody is seeding', () => {
    const dead = { ...p2160, seeds: 0 };
    const picked = selectQuality([p720, p1080, dead], { bandwidthBps: 50e6, durationSeconds: DURATION });
    expect(picked).toBe(p1080);
  });

  it('falls back to the lightest seeded option when nothing fits the bandwidth', () => {
    const picked = selectQuality([p2160, p1080, p720], { bandwidthBps: 0.5e6, durationSeconds: DURATION });
    expect(picked).toBe(p720);
  });

  it('returns undefined when no option is seeded', () => {
    const picked = selectQuality([{ ...p720, seeds: 0 }], { bandwidthBps: 50e6, durationSeconds: DURATION });
    expect(picked).toBeUndefined();
  });

  it('prefers the better seeded option at the same resolution', () => {
    const weak = option({ seeds: 3, sizeBytes: 1_800_000_000 });
    const strong = option({ seeds: 300, sizeBytes: 1_800_000_000 });
    const picked = selectQuality([weak, strong], { bandwidthBps: 50e6, durationSeconds: DURATION });
    expect(picked).toBe(strong);
  });
});
