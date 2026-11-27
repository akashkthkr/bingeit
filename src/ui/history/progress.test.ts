import { describe, expect, it } from 'vitest';
import { episodeOf, progressOf } from './progress';

describe('episodeOf', () => {
  it('reads a series episode, an anime episode (numbered within the show) and nothing from a film', () => {
    expect(episodeOf('tt0903747:2:5')).toEqual({ season: 2, episode: 5 });
    expect(episodeOf('kitsu:7442:3')).toEqual({ season: 1, episode: 3 });
    expect(episodeOf('tt1375666')).toBeUndefined();
    expect(episodeOf('kitsu:7442')).toBeUndefined();
  });
});

describe('progressOf', () => {
  it('says the time left, with the episode, and how far in', () => {
    expect(progressOf({ playKey: 'tt1:1:3', positionMs: 1_200_000, durationMs: 3_000_000 })).toEqual({ label: 'S1:E3 · 30 min left', fraction: 0.4 });
    expect(progressOf({ playKey: 'kitsu:1:12', positionMs: 0, durationMs: 1_440_000 }).label).toBe('S1:E12 · 24 min left');
    expect(progressOf({ playKey: 'tt1', positionMs: 0, durationMs: 10_000 }).label).toBe('1 min left');
  });
});
