import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineStatus } from '../../service/engine';
import type { EngineClient } from '../service-client';
import { Starting } from './Starting';

const stats = { peers: 3, discovered: 9, verifiedPieces: 0, badPieces: 0, evictedPieces: 0, downloadedBytes: 0, errors: 0 };
function client(statuses: EngineStatus[]): EngineClient {
  return {
    play: vi.fn(),
    stop: vi.fn(() => Promise.resolve()),
    streamUrl: (id) => `u/${id}`,
    log: vi.fn(),
    status: vi.fn(() => Promise.resolve(statuses.length > 1 ? (statuses.shift() as EngineStatus) : (statuses[0] as EngineStatus))),
  };
}
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Starting', () => {
  it('shows how many peers it found, then hands over the file to play', async () => {
    const engine = client([
      { phase: 'finding', id: 'x', stats },
      { phase: 'ready', id: 'x', stats, name: 'Sintel', fileIndex: 5, files: [], fileLength: 100 * 1048576, bufferedBytes: 2 * 1048576 },
      { phase: 'ready', id: 'x', stats, name: 'Sintel', fileIndex: 5, files: [], fileLength: 100 * 1048576, bufferedBytes: 8 * 1048576 },
    ]);
    const onReady = vi.fn();
    render(() => <Starting engine={engine} title="Sintel" onReady={onReady} onCancel={vi.fn()} />);
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByRole('status').textContent).toBe('Finding peers… · 3 connected');
    await vi.advanceTimersByTimeAsync(500);
    expect(screen.getByRole('status').textContent).toBe('Buffering 25% · 3 connected');
    expect(onReady).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(onReady).toHaveBeenCalledWith('x');
  });

  it('says so when the title fails or has nothing to play, and Back cancels', async () => {
    const onCancel = vi.fn();
    render(() => <Starting engine={client([{ phase: 'failed', id: 'x', error: 'no network' }])} title="T" onReady={vi.fn()} onCancel={onCancel} />);
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByRole('alert').textContent).toBe('no network');
    press(10009);
    expect(onCancel).toHaveBeenCalled();
    cleanup();
    render(() => <Starting engine={client([{ phase: 'ready', id: 'x', stats, files: [] }])} title="T" onReady={vi.fn()} onCancel={vi.fn()} />);
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByRole('alert').textContent).toBe('This title has no video file BingeIt can play.');
  });

  it('keeps waiting through an engine that is briefly unreachable or idle', async () => {
    const engine = client([{ phase: 'idle' }, { phase: 'finding', id: 'x', stats }]);
    (engine.status as ReturnType<typeof vi.fn>).mockImplementationOnce(() => Promise.reject(new Error('down')));
    render(() => <Starting engine={engine} title="T" onReady={vi.fn()} onCancel={vi.fn()} />);
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByRole('status').textContent).toBe('Finding peers…');
    await vi.advanceTimersByTimeAsync(1500);
    expect(screen.getByRole('status').textContent).toBe('Finding peers… · 3 connected');
    press(40); // not Back
  });
});
