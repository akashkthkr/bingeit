import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineStatus } from '../../service/engine';
import type { EngineClient } from '../service-client';
import { Starting } from './Starting';

const stats = { peers: 3, discovered: 9, verifiedPieces: 0, badPieces: 0, evictedPieces: 0, downloadedBytes: 0, downloadBps: 2 * 1048576, errors: 0 };
const label = () => screen.getByTestId('loading-label').textContent;
const live = () => screen.getByTestId('loading-stats').textContent;
function client(statuses: EngineStatus[]): EngineClient {
  return {
    play: vi.fn(),
    race: vi.fn(),
    stop: vi.fn(() => Promise.resolve()),
    streamUrl: (id) => `u/${id}`,
    log: vi.fn(),
    seekHint: vi.fn(),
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
    render(() => <Starting engine={engine} title="Sintel" subtitle="S1 E1" backdrop="b" onReady={onReady} onCancel={vi.fn()} />);
    await vi.advanceTimersByTimeAsync(0);
    expect(label()).toBe('Connecting to peers…');
    expect(live()).toBe('3 peers connected · 2.0 MB/s · 9 found');
    expect(screen.getByText('S1 E1')).toBeTruthy();
    await vi.advanceTimersByTimeAsync(500);
    expect(label()).toBe('Buffering 25%');
    expect(onReady).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(onReady).toHaveBeenCalledWith('x', 'Sintel', 5);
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
    expect(label()).toBe('Connecting to peers…');
    expect(live()).toBe('');
    await vi.advanceTimersByTimeAsync(1500);
    expect(live()).toBe('3 peers connected · 2.0 MB/s · 9 found');
    press(40); // not Back
  });

  it('opens a film smaller than the buffer once it is all here', async () => {
    const onReady = vi.fn();
    render(() => <Starting engine={client([{ phase: 'ready', id: 'x', stats, fileIndex: 0, files: [], fileLength: 1000, bufferedBytes: 1000 }])} title="T" onReady={onReady} onCancel={vi.fn()} />);
    await vi.advanceTimersByTimeAsync(0);
    expect(onReady).toHaveBeenCalledWith('x', undefined, 0);
  });

  it('shows a race between versions: how many, and the best so far', async () => {
    const racing = (candidates: Array<{ label: string; metadata: boolean; peers: number; downloadBps: number }>) => ({ phase: 'racing' as const, id: 'race', candidates: candidates.map((c) => ({ height: 1080, ...c })) });
    const engine = client([
      racing([
        { label: '2160p · 15 GB', metadata: false, peers: 0, downloadBps: 0 },
        { label: '1080p · 2 GB', metadata: true, peers: 7, downloadBps: 3 * 1048576 },
        { label: '1080p · 1 GB', metadata: true, peers: 7, downloadBps: 1048576 },
      ]),
      racing([{ label: 'only', metadata: false, peers: 0, downloadBps: 0 }]),
      racing([]),
    ]);
    render(() => <Starting engine={engine} title="T" onReady={vi.fn()} onCancel={vi.fn()} />);
    await vi.advanceTimersByTimeAsync(0);
    expect(label()).toBe('Checking 3 versions…');
    expect(screen.getByTestId('loading-note').textContent).toBe('Best so far: 1080p · 2 GB');
    expect(live()).toBe('7 peers connected · 3.0 MB/s');
    await vi.advanceTimersByTimeAsync(500);
    expect(label()).toBe('Connecting to peers…');
    await vi.advanceTimersByTimeAsync(500);
    expect(label()).toBe('Checking 0 versions…');
  });

  it('says nobody is sharing a single version after 25 s without a peer', async () => {
    render(() => <Starting engine={client([{ phase: 'finding', id: 'x', stats: { ...stats, peers: 0 } }])} title="T" onReady={vi.fn()} onCancel={vi.fn()} />);
    await vi.advanceTimersByTimeAsync(24_000);
    expect(label()).toBe('Connecting to peers…');
    await vi.advanceTimersByTimeAsync(1500);
    expect(screen.getByRole('alert').textContent).toBe('Nobody is sharing this version right now. Press Back to choose another.');
    cleanup();
    render(() => <Starting engine={client([{ phase: 'finding', id: 'x' }])} title="T" onReady={vi.fn()} onCancel={vi.fn()} />);
    await vi.advanceTimersByTimeAsync(26_000);
    expect(screen.getByRole('alert')).toBeTruthy(); // no stats at all: nobody either
  });

  it('keeps waiting past 25 s while someone is connected', async () => {
    render(() => <Starting engine={client([{ phase: 'finding', id: 'x', stats: { ...stats, peers: 2 } }])} title="T" onReady={vi.fn()} onCancel={vi.fn()} />);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(label()).toBe('Connecting to peers…');
  });
});
