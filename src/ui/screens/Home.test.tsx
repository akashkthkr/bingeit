import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Home } from './Home';

const titles = [
  { title: 'A', magnet: 'magnet:a' },
  { title: 'B', magnet: 'magnet:b' },
];
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
afterEach(cleanup);

describe('Home', () => {
  it('moves focus with up and down, stopping at the ends, and opens the focused title with OK', () => {
    const onPick = vi.fn();
    render(() => <Home titles={titles} onPick={onPick} />);
    const items = () => screen.getAllByRole('button');
    expect(items()[0]!.classList.contains('focused')).toBe(true);
    press(38); // up at the top: stays
    press(40);
    press(40); // down at the bottom: stays
    expect(items()[1]!.classList.contains('focused')).toBe(true);
    press(65); // not a remote key
    press(13);
    expect(onPick).toHaveBeenCalledWith(titles[1]);
  });

  it('stops listening once it is gone', () => {
    const onPick = vi.fn();
    render(() => <Home titles={titles} onPick={onPick} />);
    cleanup();
    press(13);
    expect(onPick).not.toHaveBeenCalled();
  });
});
