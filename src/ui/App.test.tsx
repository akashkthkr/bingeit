import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Health } from '../shared/protocol';
import { App } from './App';
import type { VideoPlayer } from './player/video-player';
import type { EngineClient } from './service-client';

const health: Health = { app: 'bingeit', version: '1.0.0', runtime: 'node v12.16.3', uptimeSeconds: 1 };
const stats = { peers: 2, verifiedPieces: 0, badPieces: 0, evictedPieces: 0, downloadedBytes: 0, errors: 0 };
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
const tick = () => vi.advanceTimersByTimeAsync(0);

function engine(overrides: Partial<EngineClient> = {}): EngineClient {
  return {
    play: vi.fn(() => Promise.resolve('abc')),
    status: vi.fn(() => Promise.resolve({ phase: 'ready' as const, id: 'abc', stats, files: [], fileIndex: 0 })),
    stop: vi.fn(() => Promise.resolve()),
    streamUrl: (id) => `http://127.0.0.1:8642/stream/${id}`,
    log: vi.fn(),
    ...overrides,
  };
}
function player(): VideoPlayer {
  return {
    open: vi.fn(() => Promise.resolve({ durationMs: 1000 })),
    play: vi.fn(),
    pause: vi.fn(),
    seek: vi.fn(() => Promise.resolve()),
    currentMs: () => 0,
    onEvent: vi.fn(),
    close: vi.fn(),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('App', () => {
  it('shows that the engine is starting, then the titles', async () => {
    let resolve!: (h: Health) => void;
    render(() => <App connect={() => new Promise((r) => (resolve = r))} engine={engine()} createPlayer={player} />);
    expect(screen.getByRole('status').textContent).toBe('Starting the engine…');
    resolve(health);
    await tick();
    expect(screen.getByText('Sintel')).toBeTruthy();
  });

  it('shows the failure when the engine does not start', async () => {
    render(() => <App connect={() => Promise.reject(new Error('The BingeIt engine did not start'))} engine={engine()} createPlayer={player} />);
    await tick();
    expect(screen.getByRole('alert').textContent).toBe('The BingeIt engine did not start');
  });

  it('plays a picked title through the engine, and Back returns home and stops it', async () => {
    const e = engine();
    const p = player();
    render(() => <App connect={() => Promise.resolve(health)} engine={e} createPlayer={() => p} />);
    await tick();
    press(13); // Sintel
    expect(e.play).toHaveBeenCalledWith(expect.stringContaining('08ada5a7a6183aae1e09d831df6748d566095a10'));
    await tick();
    expect(p.open).toHaveBeenCalledWith('http://127.0.0.1:8642/stream/abc');
    expect(document.body.classList.contains('playing')).toBe(true);
    press(10009);
    await tick();
    expect(e.stop).toHaveBeenCalled();
    expect(document.body.classList.contains('playing')).toBe(false);
    expect(screen.getByText('Sintel')).toBeTruthy();
  });

  it('cancels while starting, and reports a title the engine refuses', async () => {
    const slow = engine({ status: vi.fn(() => Promise.resolve({ phase: 'finding' as const, id: 'abc', stats })) });
    render(() => <App connect={() => Promise.resolve(health)} engine={slow} createPlayer={player} />);
    await tick();
    press(13);
    await tick();
    press(10009);
    await tick();
    expect(slow.stop).toHaveBeenCalled();
    cleanup();
    const refusing = engine({ play: vi.fn(() => Promise.reject(new Error('not a magnet link'))) });
    render(() => <App connect={() => Promise.resolve(health)} engine={refusing} createPlayer={player} titles={[{ title: 'Bad', magnet: 'x' }]} />);
    await tick();
    press(13);
    await tick();
    expect(screen.getByRole('alert').textContent).toBe('not a magnet link');
  });
});
