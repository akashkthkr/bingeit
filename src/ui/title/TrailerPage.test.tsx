import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TitleCard } from '../../shared/catalog/catalog';
import { Trailers, createTrailerAvailability } from '../trailer/availability';
import { TRAILER_CONTROLS_HIDE_MS, TrailerPage, seekStep } from './TrailerPage';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode, cancelable: true }));
const title: TitleCard = { id: 'tt1', kind: 'movie', name: 'Dune', trailers: ['yt1'], logo: 'l/1' };
const frame = () => screen.getByTitle('Trailer') as HTMLIFrameElement;
const say = (data: Record<string, unknown>) => window.dispatchEvent(new MessageEvent('message', { data: { source: 'bingeit-trailer', ...data }, source: frame().contentWindow }));
const overlay = () => document.querySelector('.ov') as HTMLElement;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount(t: TitleCard = title) {
  const onPlay = vi.fn();
  const onBack = vi.fn();
  render(() => <TrailerPage title={t} engine="http://127.0.0.1:8642" playLabel="Play the film" onPlay={onPlay} onBack={onBack} />);
  const sent: unknown[] = [];
  vi.spyOn(frame().contentWindow as Window, 'postMessage').mockImplementation((m: unknown) => void sent.push(m));
  return { onPlay, onBack, sent };
}

describe('TrailerPage', () => {
  it('plays the full trailer with the title and the bar, hiding the controls while it plays', async () => {
    mount();
    expect(frame().getAttribute('src')).toBe('http://127.0.0.1:8642/trailer.html?v=yt1&mode=full');
    expect(document.querySelector('.ov-top img')?.getAttribute('src')).toBe('l/1');
    expect(document.querySelector('.ep-line')?.textContent).toBe('Trailer');
    say({ state: 'clean' });
    say({ state: 'time', time: 30, duration: 120, playing: true });
    expect(document.querySelector('.times')?.textContent).toBe('0:30−1:30');
    expect((document.querySelector('.played') as HTMLElement).style.width).toBe('25%');
    await vi.advanceTimersByTimeAsync(TRAILER_CONTROLS_HIDE_MS);
    expect(overlay().classList.contains('hidden')).toBe(true);
    press(OK); // the first key only shows the controls
    expect(overlay().classList.contains('hidden')).toBe(false);
  });

  it('pauses and plays with OK, showing the paused state and keeping the controls up', async () => {
    const { sent } = mount();
    say({ state: 'clean' });
    say({ state: 'time', time: 10, duration: 120, playing: true });
    press(OK);
    say({ state: 'time', time: 10, duration: 120, playing: false });
    expect(screen.getByTestId('paused')).toBeTruthy();
    await vi.advanceTimersByTimeAsync(TRAILER_CONTROLS_HIDE_MS);
    expect(overlay().classList.contains('hidden')).toBe(false);
    press(OK);
    expect(sent).toEqual([{ target: 'bingeit-trailer', cmd: 'pause' }, { target: 'bingeit-trailer', cmd: 'play' }]);
  });

  it('seeks in growing steps with a held key, landing after a rest or on OK', async () => {
    const { sent } = mount();
    say({ state: 'time', time: 60, duration: 120, playing: true });
    for (let i = 0; i < 7; i++) press(RIGHT); // five steps of 5 s, then 10 s
    expect(document.querySelector('.bubble b')?.textContent).toBe('1:45');
    await vi.advanceTimersByTimeAsync(700);
    expect(sent).toEqual([{ target: 'bingeit-trailer', cmd: 'seek', to: 105 }]);
    press(LEFT);
    press(OK);
    expect(sent.at(-1)).toEqual({ target: 'bingeit-trailer', cmd: 'seek', to: 55 });
    for (let i = 0; i < 40; i++) press(LEFT); // stops at the start
    press(OK);
    expect(sent.at(-1)).toEqual({ target: 'bingeit-trailer', cmd: 'seek', to: 0 });
    expect([seekStep(1), seekStep(10), seekStep(20)]).toEqual([5, 10, 30]);
  });

  it('hides the controls after a seek lands, and seeks even from hidden controls', async () => {
    const { sent } = mount();
    say({ state: 'time', time: 60, duration: 120, playing: true });
    press(RIGHT);
    await vi.advanceTimersByTimeAsync(TRAILER_CONTROLS_HIDE_MS);
    expect(sent).toEqual([{ target: 'bingeit-trailer', cmd: 'seek', to: 65 }]);
    expect(overlay().classList.contains('hidden')).toBe(true);
    press(LEFT); // hidden: Left still seeks, and shows the controls
    expect(document.querySelector('.bubble')).toBeTruthy();
    expect(overlay().classList.contains('hidden')).toBe(false);
  });

  it('plays the title or watches again from the controls row, and goes back', () => {
    const { onPlay, onBack, sent } = mount();
    say({ state: 'time', time: 100, duration: 120, playing: false });
    press(DOWN);
    expect(document.querySelector('.controls .btn.focused')?.textContent).toBe('Play the film');
    press(RIGHT);
    press(OK); // Watch again
    expect(sent).toEqual([{ target: 'bingeit-trailer', cmd: 'seek', to: 0 }, { target: 'bingeit-trailer', cmd: 'play' }]);
    press(DOWN);
    press(LEFT);
    press(OK);
    expect(onPlay).toHaveBeenCalled();
    press(UP); press(UP);
    press(BACK);
    expect(onBack).toHaveBeenCalled();
  });

  it('shows the name when there is no logo, and ignores other keys', () => {
    mount({ id: 'tt2', kind: 'series', name: 'Show', trailers: ['yt2'] });
    expect(document.querySelector('.ov-top .compact-name')?.textContent).toBe('Show');
    press(DOWN);
    press(10252);
    press(UP);
    press(10252);
    expect(document.querySelector('.pbar.focused')).toBeTruthy();
  });

  it('says it is loading until the trailer plays', () => {
    mount();
    expect(screen.getByTestId('trailer-state').textContent).toBe('Loading trailer…');
    say({ state: 'clean' });
    expect(screen.queryByTestId('trailer-state')).toBeNull();
  });

  it('tries the title\'s next trailer when YouTube refuses one, and says so when none will play', () => {
    const stored = new Map<string, string>();
    const trailers = createTrailerAvailability({ getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => void stored.set(k, v) });
    const onPlay = vi.fn();
    render(() => (
      <Trailers.Provider value={trailers}>
        <TrailerPage title={{ ...title, trailers: ['bad1', 'bad2'] }} engine="e" playLabel="Play the film" onPlay={onPlay} onBack={vi.fn()} />
      </Trailers.Provider>
    ));
    expect(frame().getAttribute('src')).toContain('v=bad1');
    say({ state: 'error', code: 150 });
    expect(frame().getAttribute('src')).toContain('v=bad2');
    say({ state: 'error', code: 150 });
    expect(screen.queryByTitle('Trailer')).toBeNull();
    expect(screen.getByTestId('trailer-state').textContent).toBe("This trailer can't play on the TV");
    press(DOWN);
    press(OK); // the title still plays from here
    expect(onPlay).toHaveBeenCalled();
  });
});

