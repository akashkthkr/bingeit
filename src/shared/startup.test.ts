import { describe, expect, it, vi } from 'vitest';
import { createStartup } from './startup';

describe('createStartup', () => {
  it('reports each step with its time since launch, once, in one line', () => {
    let now = 120.4;
    const startup = createStartup(() => now, 'page');
    startup.mark('files');
    now = 2310.6;
    startup.mark('home');
    startup.mark('html', 80.2); // reached earlier
    const log = vi.fn();
    startup.report(log);
    startup.report(log);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('start (page, ms since launch): files 120, home 2311, html 80');
  });
});
