// @vitest-environment jsdom
import { render, screen } from '@solidjs/testing-library';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('shows that the engine is starting, then that it is ready', async () => {
    let resolve!: (h: { app: 'bingeit'; version: string; runtime: string; uptimeSeconds: number }) => void;
    render(() => <App connect={() => new Promise((r) => (resolve = r))} />);
    expect(screen.getByRole('status').textContent).toBe('Starting the engine…');
    resolve({ app: 'bingeit', version: '1.0.0', runtime: 'node v12.16.3', uptimeSeconds: 1 });
    expect((await screen.findByText(/Engine ready/)).textContent).toBe('Engine ready (node v12.16.3, version 1.0.0)');
  });

  it('shows the failure when the engine does not start', async () => {
    render(() => <App connect={() => Promise.reject(new Error('The BingeIt engine did not start'))} />);
    expect((await screen.findByRole('alert')).textContent).toBe('The BingeIt engine did not start');
  });
});
