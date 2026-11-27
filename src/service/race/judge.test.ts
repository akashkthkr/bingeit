import { describe, expect, it } from 'vitest';
import { judgeRace, type Sample } from './judge';

const s = (over: Partial<Sample>): Sample => ({ metadata: true, peers: 5, rateBps: 4e6, bitrateBps: 2e6, height: 1080, ...over });

describe('judgeRace', () => {
  it('keeps waiting in the first seconds', () => {
    expect(judgeRace([s({})], 1000)).toEqual({ decision: 'wait' });
  });

  it('commits early to a healthy version nothing still warming up could beat', () => {
    const verdict = judgeRace([s({ height: 2160, bitrateBps: 20e6, rateBps: 35e6 }), s({ height: 1080 })], 4000);
    expect(verdict).toEqual({ decision: 'commit', winner: 0, order: [0, 1] });
  });

  it('waits while a higher quality might still turn healthy, then takes the best healthy at the deadline', () => {
    const warming = [s({ height: 2160, bitrateBps: 20e6, rateBps: 5e6 }), s({ height: 1080 })];
    expect(judgeRace(warming, 5000)).toEqual({ decision: 'wait' });
    expect(judgeRace(warming, 10_000)).toEqual({ decision: 'commit', winner: 1, order: [1, 0] });
  });

  it("counts as healthy only with metadata, 3 peers and 1.5x the version's own bitrate", () => {
    const unhealthy = [s({ peers: 2 }), s({ rateBps: 2.9e6 }), s({ metadata: false, rateBps: 9e9 })];
    expect(judgeRace(unhealthy, 5000)).toEqual({ decision: 'wait' }); // they may still improve
    // none healthy at the deadline: the best speed-to-bitrate among those with metadata
    expect(judgeRace(unhealthy, 10_000)).toEqual({ decision: 'commit', winner: 0, order: [0, 1, 2] });
  });

  it('gives up when nobody answered with metadata by 25 s, and keeps waiting for one before that', () => {
    const dead = [s({ metadata: false, peers: 0, rateBps: 0 }), s({ metadata: false, peers: 0, rateBps: 0 })];
    expect(judgeRace(dead, 12_000)).toEqual({ decision: 'wait' });
    expect(judgeRace(dead, 25_000)).toEqual({ decision: 'nobody' });
  });

  it('takes the version played last time as soon as it is healthy, whatever else is better', () => {
    const resume = [s({ height: 2160, bitrateBps: 20e6, rateBps: 40e6 }), s({ height: 1080, preferred: true })];
    expect(judgeRace(resume, 3000)).toEqual({ decision: 'commit', winner: 1, order: [1, 0] });
    const unhealthy = [s({ height: 2160, bitrateBps: 20e6, rateBps: 40e6 }), s({ height: 1080, preferred: true, peers: 0 })];
    expect(judgeRace(unhealthy, 3000)).toMatchObject({ winner: 0 }); // not healthy: no favour
  });

  it('breaks quality ties by headroom', () => {
    const verdict = judgeRace([s({ rateBps: 4e6 }), s({ rateBps: 9e6 })], 10_000);
    expect(verdict).toMatchObject({ winner: 1, order: [1, 0] });
  });

  it('treats an unknown bitrate as small', () => {
    expect(judgeRace([s({ bitrateBps: 0, rateBps: 1 })], 4000)).toMatchObject({ decision: 'commit', winner: 0 });
  });
});
