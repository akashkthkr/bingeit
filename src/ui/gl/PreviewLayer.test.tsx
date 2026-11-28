import { cleanup, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Surface } from '../../host/host';
import type { PreviewSpot, SurfaceEvent } from '../../shared/host-protocol';
import { Trailers, type TrailerAvailability } from '../trailer/availability';
import type { TrailerCommand } from '../trailer/TrailerFrame';
import { PLAYER_QUIET_MS, PreviewLayer, type WholeTrailer } from './PreviewLayer';

afterEach(cleanup);

function mount(whole?: () => WholeTrailer | undefined) {
  let say: (event: SurfaceEvent) => void = () => {};
  const previewing = vi.fn();
  const surface: Surface = { show: () => {}, hide: () => {}, drop: () => {}, answer: () => {}, film: () => {}, say: () => {}, previewing, on: (listener) => ((say = listener), () => {}) };
  const failed: string[] = [];
  const trailers: TrailerAvailability = { usable: (card) => card.trailers?.find((id) => !failed.includes(id)), markUnplayable: vi.fn((id: string) => void failed.push(id)) };
  render(() => (
    <Trailers.Provider value={trailers}>
      <PreviewLayer surface={surface} engine="http://engine" whole={whole} />
    </Trailers.Provider>
  ));
  const frame = document.querySelector('iframe') as HTMLIFrameElement;
  const sent: unknown[] = [];
  (frame.contentWindow as Window).postMessage = ((message: unknown) => void sent.push(message)) as never;
  const from = (source: unknown, data: unknown) => window.dispatchEvent(new MessageEvent('message', { data, source: source as Window }));
  const player = (data: Record<string, unknown>) => from(frame.contentWindow, { source: 'bingeit-trailer', ...data });
  const spot = screen.getByTestId('preview-spot');
  return { say, sent, player, from, frame, spot, trailers, previewing };
}

const film = (extra: Partial<PreviewSpot['card']> = {}): PreviewSpot['card'] => ({ id: '1', kind: 'movie', name: 'Dune', trailers: ['yt1', 'yt2'], ...extra });
const load = (id: string) => ({ target: 'bingeit-trailer', cmd: 'load', id });

describe('PreviewLayer', () => {
  it('loads one player at the start and keeps it; a preview only changes its video, over the tile it belongs to', () => {
    const { say, sent, player, frame, spot } = mount();
    expect(frame.getAttribute('src')).toBe('http://engine/trailer.html?mode=kept');
    expect(spot.style.display).toBe('none');
    say({ type: 'preview', spot: { card: film(), x: 120, y: 500 } }); // before the player is up: it waits
    expect(sent).toEqual([]);
    player({ state: 'ready' });
    expect(sent).toEqual([load('yt1')]);
    expect([spot.style.display, spot.style.left, spot.style.top]).toEqual(['block', expect.stringContaining('120'), expect.stringContaining('500')]);
    expect(spot.querySelector('.yt')?.classList.contains('on')).toBe(false); // not until it plays
    player({ id: 'yt1', state: 'clean' });
    expect(spot.querySelector('.yt')?.classList.contains('on')).toBe(true);
    expect(spot.querySelector('.wide-top')?.classList.contains('on')).toBe(true); // the tile's shade and name, over the video
    expect(spot.querySelector('.wide-name')?.textContent).toBe('Dune');
    say({ type: 'preview', spot: { card: film({ id: '2', name: 'Arrival', logo: 'l/2', trailers: ['yt9'] }), x: 230, y: 500, progress: { label: '90 min left', fraction: 0.25 } } });
    expect(sent[sent.length - 1]).toEqual(load('yt9'));
    expect(document.querySelectorAll('iframe')).toHaveLength(1); // the same player
    expect(spot.querySelector('.yt')?.classList.contains('on')).toBe(false);
    expect(spot.querySelector('.wide-logo')?.getAttribute('src')).toBe('l/2');
    expect(spot.classList.contains('cwatch')).toBe(true);
    expect(spot.querySelector('.cw')?.textContent).toBe('90 min left');
    expect((spot.querySelector('.cw i') as HTMLElement).style.width).toBe('25%');
    say({ type: 'preview' }); // focus moved on
    expect(sent[sent.length - 1]).toEqual({ target: 'bingeit-trailer', cmd: 'pause' });
    expect(spot.style.display).toBe('none');
    say({ type: 'ready' }); // not about previews
    expect(spot.style.display).toBe('none');
    // Back on the title whose preview it holds, paused: it plays on, without loading anew.
    say({ type: 'preview', spot: { card: film({ id: '2', name: 'Arrival', logo: 'l/2', trailers: ['yt9'] }), x: 230, y: 500 } });
    expect(sent[sent.length - 1]).toEqual({ target: 'bingeit-trailer', cmd: 'play' });
  });

  it('heeds only its own player about the video it wants, and tries a title\'s next trailer when one is refused', () => {
    const { say, sent, player, from, spot, trailers } = mount();
    player({ state: 'ready' });
    say({ type: 'preview', spot: { card: film(), x: 0, y: 0 } });
    from(window, { source: 'bingeit-trailer', id: 'yt1', state: 'clean' }); // another frame
    from(document.querySelector('iframe')?.contentWindow, { source: 'other', id: 'yt1', state: 'clean' });
    from(document.querySelector('iframe')?.contentWindow, null);
    player({ id: 'old', state: 'clean' }); // the last video's
    player({ id: 'yt1', state: 'time' });
    expect(spot.querySelector('.yt')?.classList.contains('on')).toBe(false);
    player({ id: 'yt1', state: 'clean' });
    player({ id: 'yt1', state: 'hidden' }); // near its end, or buffering
    expect(spot.querySelector('.yt')?.classList.contains('on')).toBe(false);
    player({ id: 'yt1', state: 'error' });
    expect(trailers.markUnplayable).toHaveBeenCalledWith('yt1');
    say({ type: 'preview', spot: { card: film(), x: 0, y: 0 } }); // the same title again: its next trailer
    expect(sent[sent.length - 1]).toEqual(load('yt2'));
    say({ type: 'preview', spot: { card: film({ trailers: [] }), x: 0, y: 0 } }); // a title without one
    expect(spot.style.display).toBe('none');
  });

  it('plays a title page\'s trailer over the whole screen, under the canvas, and tells the worker while it plays', () => {
    const { say, player, spot, previewing } = mount();
    player({ state: 'ready' });
    say({ type: 'preview', spot: { card: film(), x: 0, y: 0, backdrop: true } });
    expect(spot.classList.contains('under')).toBe(true);
    expect(spot.querySelector('.wide-top')).toBeNull(); // the page's own text and shades are the worker's, over the video
    expect(previewing).not.toHaveBeenCalled();
    player({ id: 'yt1', state: 'clean' });
    expect(previewing).toHaveBeenLastCalledWith(true);
    say({ type: 'preview' });
    expect(previewing).toHaveBeenLastCalledWith(false);
    expect(spot.classList.contains('under')).toBe(false);
  });

  it('lends its player to the full trailer: played whole under the canvas, heard and commanded by the trailer\'s host', () => {
    const [whole, setWhole] = createSignal<WholeTrailer | undefined>(undefined);
    const { say, sent, player, spot, trailers, previewing } = mount(whole);
    player({ state: 'ready' });
    say({ type: 'preview', spot: { card: film(), x: 0, y: 0, backdrop: true } });
    player({ id: 'yt1', state: 'clean' }); // the title page's trailer, behind its info
    const heard = vi.fn();
    let send: (command: TrailerCommand) => void = () => {};
    setWhole({ id: 'yt1', heard, control: (to) => (send = to) });
    // The same video, loaded anew: the full trailer plays from its start, and to its end.
    expect(sent.at(-1)).toEqual({ ...load('yt1'), whole: true });
    expect(spot.querySelector('.yt')?.classList.contains('on')).toBe(false);
    say({ type: 'preview' }); // the worker's trailer screen has no preview of its own: the trailer stays
    expect([spot.classList.contains('under'), spot.style.display, spot.style.left]).toEqual([true, 'block', 'calc(0 * var(--u))']);
    expect(sent.at(-1)).toEqual({ ...load('yt1'), whole: true });
    // Its host hears everything the player says of it, also where it is.
    player({ id: 'yt1', state: 'time', time: 3, duration: 120, playing: true });
    player({ id: 'yt1', state: 'clean' });
    expect(spot.querySelector('.yt')?.classList.contains('on')).toBe(true);
    expect(previewing).toHaveBeenLastCalledWith(true);
    player({ id: 'yt1', state: 'hidden' }); // paused: YouTube's own pause screen is not shown
    expect(spot.querySelector('.yt')?.classList.contains('on')).toBe(false);
    player({ id: 'yt1', state: 'ended' });
    player({ id: 'old', state: 'clean' }); // the last video's
    expect(heard.mock.calls.map(([report]) => report)).toEqual([{ state: 'time', time: 3, duration: 120 }, { state: 'clean' }, { state: 'hidden' }, { state: 'ended' }]);
    send({ cmd: 'seek', to: 30 });
    expect(sent.at(-1)).toEqual({ target: 'bingeit-trailer', cmd: 'seek', to: 30 });
    player({ id: 'yt1', state: 'error' }); // refused: remembered, for its host to try the title's next
    expect(trailers.markUnplayable).toHaveBeenCalledWith('yt1');
    expect(heard).toHaveBeenCalledTimes(4);
    // The trailer closes: nothing to play until a screen says where its preview goes.
    setWhole(undefined);
    expect(sent.at(-1)).toEqual({ target: 'bingeit-trailer', cmd: 'pause' });
    expect(spot.style.display).toBe('none');
    say({ type: 'preview', spot: { card: film(), x: 0, y: 0, backdrop: true } });
    expect(sent.at(-1)).toEqual(load('yt2')); // a preview again (of the title's next trailer): it loops
  });

  it('loads its player only once the app is up and the remote has been still a while', () => {
    vi.useFakeTimers();
    const [up, setUp] = createSignal(false);
    const surface: Surface = { show: () => {}, hide: () => {}, drop: () => {}, answer: () => {}, film: () => {}, say: () => {}, previewing: vi.fn(), on: () => () => {} };
    const trailers: TrailerAvailability = { usable: () => undefined, markUnplayable: vi.fn() };
    const { unmount } = render(() => (
      <Trailers.Provider value={trailers}>
        <PreviewLayer surface={surface} engine="http://engine" after={up} />
      </Trailers.Provider>
    ));
    const frames = () => document.querySelectorAll('iframe').length;
    window.dispatchEvent(new MessageEvent('message', { data: { source: 'bingeit-trailer', state: 'ready' } })); // nothing to hear it yet
    vi.advanceTimersByTime(PLAYER_QUIET_MS * 2);
    expect(frames()).toBe(0); // the app is not up
    setUp(true);
    vi.advanceTimersByTime(PLAYER_QUIET_MS - 100);
    window.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 39 })); // the remote moves: wait again
    vi.advanceTimersByTime(PLAYER_QUIET_MS - 100);
    expect(frames()).toBe(0);
    vi.advanceTimersByTime(100);
    expect(frames()).toBe(1);
    window.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 39 })); // loaded: keys no longer matter
    vi.advanceTimersByTime(PLAYER_QUIET_MS);
    expect(frames()).toBe(1);
    unmount();
    vi.useRealTimers();
  });
});
