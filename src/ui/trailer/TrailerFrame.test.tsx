import { cleanup, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Trailers } from './availability';
import { TrailerFrame, type TrailerCommand } from './TrailerFrame';

afterEach(cleanup);
const frame = () => screen.getByTitle('Trailer') as HTMLIFrameElement;
const say = (data: unknown, source: MessageEventSource | null = frame().contentWindow) => window.dispatchEvent(new MessageEvent('message', { data, source }));

describe('TrailerFrame', () => {
  it('loads the engine\'s trailer page for the id, hidden until the page says it is clean', () => {
    const onStatus = vi.fn();
    render(() => <TrailerFrame id="a b" mode="preview" engine="http://127.0.0.1:8642" onStatus={onStatus} />);
    expect(frame().getAttribute('src')).toBe('http://127.0.0.1:8642/trailer.html?v=a%20b&mode=preview');
    const box = screen.getByTestId('trailer');
    expect(box.classList.contains('on')).toBe(false);
    say({ source: 'bingeit-trailer', state: 'clean' });
    expect(box.classList.contains('on')).toBe(true);
    say({ source: 'bingeit-trailer', state: 'hidden' });
    expect(box.classList.contains('on')).toBe(false);
    say({ source: 'bingeit-trailer', state: 'time', time: 3, duration: 120, playing: true });
    say({ source: 'bingeit-trailer', state: 'time' });
    say({ source: 'bingeit-trailer', state: 'ended' });
    expect(onStatus.mock.calls.map((c) => c[0])).toEqual([
      { clean: true, time: 0, duration: 0, playing: false, ended: false, failed: false },
      { clean: false, time: 0, duration: 0, playing: false, ended: false, failed: false },
      { clean: false, time: 3, duration: 120, playing: true, ended: false, failed: false },
      { clean: false, time: 0, duration: 0, playing: false, ended: false, failed: false },
      { clean: false, time: 0, duration: 0, playing: false, ended: true, failed: false },
    ]);
  });

  it('ignores messages from anywhere else', () => {
    const onStatus = vi.fn();
    render(() => <TrailerFrame id="x" mode="full" engine="e" class="full" onStatus={onStatus} />);
    say({ source: 'bingeit-trailer', state: 'clean' }, window);
    say({ source: 'other', state: 'clean' });
    say(null);
    expect(onStatus).not.toHaveBeenCalled();
    expect(screen.getByTestId('trailer').classList.contains('full')).toBe(true);
  });

  it('sends play, pause and seek to the page', () => {
    let send: ((c: TrailerCommand) => void) | undefined;
    render(() => <TrailerFrame id="x" mode="full" engine="e" control={(s) => (send = s)} />);
    const post = vi.spyOn(frame().contentWindow as Window, 'postMessage');
    send?.({ cmd: 'seek', to: 30 });
    expect(post).toHaveBeenCalledWith({ target: 'bingeit-trailer', cmd: 'seek', to: 30 }, '*');
    cleanup(); // the trailer closed: a late command goes nowhere
    expect(() => send?.({ cmd: 'pause' })).not.toThrow();
  });

  it('stays quiet without a status listener', () => {
    render(() => <TrailerFrame id="x" mode="preview" engine="e" />);
    say({ source: 'bingeit-trailer', state: 'clean' });
    expect(screen.getByTestId('trailer').classList.contains('on')).toBe(true);
  });
});

describe('TrailerFrame when YouTube refuses', () => {
  it('marks the trailer unplayable on this TV and says so', () => {
    const markUnplayable = vi.fn();
    const onStatus = vi.fn();
    render(() => (
      <Trailers.Provider value={{ usable: () => 'yt9', markUnplayable }}>
        <TrailerFrame id="yt9" mode="full" engine="e" onStatus={onStatus} />
      </Trailers.Provider>
    ));
    say({ source: 'bingeit-trailer', state: 'error', code: 150 });
    expect(markUnplayable).toHaveBeenCalledWith('yt9');
    expect(onStatus).toHaveBeenLastCalledWith(expect.objectContaining({ failed: true }));
  });
});

describe('TrailerFrame activity', () => {
  it('pauses when it stops being active and plays when it is again', () => {
    const [active, setActive] = createSignal(true);
    render(() => <TrailerFrame id="yt1" mode="preview" engine="e" active={active} />);
    const sent: unknown[] = [];
    vi.spyOn(frame().contentWindow as Window, 'postMessage').mockImplementation((m: unknown) => void sent.push(m));
    setActive(false);
    setActive(true);
    expect(sent).toEqual([{ target: 'bingeit-trailer', cmd: 'pause' }, { target: 'bingeit-trailer', cmd: 'play' }]);
  });
});
