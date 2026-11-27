import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { LoadingPanel } from './LoadingPanel';

afterEach(cleanup);

describe('LoadingPanel', () => {
  it('shows the title, progress and the live swarm', () => {
    render(() => <LoadingPanel title="Inception" subtitle="S1 E2 · Pilot" backdrop="b.jpg" info={{ label: 'Buffering', percent: 37, peers: 6, discovered: 412, downloadBps: 4.2 * 1048576 }} />);
    expect(screen.getByRole('heading').textContent).toBe('Inception');
    expect(screen.getByText('S1 E2 · Pilot')).toBeTruthy();
    expect(screen.getByTestId('loading-label').textContent).toBe('Buffering 37%');
    expect(screen.getByTestId('loading-stats').textContent).toBe('6 peers connected · 4.2 MB/s · 412 found');
    expect((document.querySelector('.loading-fill') as HTMLElement).style.width).toBe('37%');
    expect((document.querySelector('.loading-panel') as HTMLElement).style.backgroundImage).toBe('url("b.jpg")');
  });

  it('shows an indeterminate bar before there is a percentage, and a compact overlay over video', () => {
    render(() => <LoadingPanel title="T" overlay info={{ label: 'Connecting to peers…', peers: 1, note: 'Best so far: 1080p' }} />);
    expect(screen.getByTestId('loading-note').textContent).toBe('Best so far: 1080p');
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByTestId('loading-label').textContent).toBe('Connecting to peers…');
    expect(screen.getByTestId('loading-stats').textContent).toBe('1 peer connected');
    expect(document.querySelector('.loading-fill')?.classList.contains('indeterminate')).toBe(true);
    expect(document.querySelector('.loading-panel')?.classList.contains('overlay')).toBe(true);
  });
});
