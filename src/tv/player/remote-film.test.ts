import { createRoot, createSignal } from 'solid-js';
import { describe, expect, it } from 'vitest';
import type { FilmAsk, FilmStatus } from '../../shared/host-protocol';
import { createRemoteFilm } from './remote-film';

function mount() {
  const asked: FilmAsk[] = [];
  let clock = 0;
  const [status, setStatus] = createSignal<Partial<FilmStatus>>({});
  const { film, dispose } = createRoot((dispose) => ({ film: createRemoteFilm(status, (ask) => asked.push(ask), () => clock), dispose }));
  /** The page says more: added to what it said before, as the worker's entry does. */
  const say = (more: Partial<FilmStatus>) => setStatus({ ...status(), ...more });
  return { film, asked, say, dispose, tick: (ms: number) => (clock += ms) };
}

describe('the film as the worker knows it', () => {
  it('is a film not yet open until the page says otherwise, then what the page last said', () => {
    const { film, say, dispose } = mount();
    expect([film.started(), film.rolling(), film.playing(), film.duration(), film.position(), film.subtitle(), film.cue(), film.audio(), film.swarm()]).toEqual([false, false, false, 0, 0, 'off', undefined, [], {}]);
    say({ started: true, playing: true, duration: 600_000, position: 5_000, subtitles: ['English'], subtitle: 0, cue: 'Hello' });
    expect([film.started(), film.playing(), film.duration(), film.position(), film.subtitles(), film.subtitle(), film.cue()]).toEqual([true, true, 600_000, 5_000, ['English'], 0, 'Hello']);
    say({ cue: undefined, position: 5_000 }); // a line gone
    expect(film.cue()).toBeUndefined();
    dispose();
  });

  it('asks the page for what the interface wants, showing play, pause and a subtitle choice at once', () => {
    const { film, asked, say, dispose } = mount();
    say({ started: true, playing: true, subtitle: 0 });
    film.pause();
    expect(film.playing()).toBe(false); // before the page has said so
    film.play();
    expect(film.playing()).toBe(true);
    film.chooseSubtitle('off');
    expect(film.subtitle()).toBe('off');
    say({ subtitle: 'off' });
    film.selectAudio(2);
    film.shift(-500);
    expect(asked).toEqual([{ do: 'pause' }, { do: 'play' }, { do: 'subtitle', choice: 'off' }, { do: 'audio', index: 2 }, { do: 'shift', ms: -500 }]);
    dispose();
  });

  it('knows a seek is done when the page counts it, in the order they were asked for', async () => {
    const { film, asked, say, dispose } = mount();
    const done: number[] = [];
    void film.seek(60_000).then(() => done.push(1));
    void film.seek(90_000).then(() => done.push(2));
    expect(asked).toEqual([{ do: 'seek', ms: 60_000 }, { do: 'seek', ms: 90_000 }]);
    say({ seeks: 1, position: 60_000 });
    await Promise.resolve();
    expect([done, film.position()]).toEqual([[1], 60_000]);
    say({ seeks: 2, position: 90_000 });
    await Promise.resolve();
    expect(done).toEqual([1, 2]);
    dispose();
  });

  it('works out where the film is when the bar comes back, until the page says: only while the picture moves', () => {
    const { film, asked, say, tick, dispose } = mount();
    say({ started: true, rolling: true, playing: true, duration: 100_000, position: 10_000 });
    film.watch(false);
    tick(30_000); // the bar hidden: the page sends no positions
    expect(film.position()).toBe(10_000);
    film.watch(true);
    expect(film.position()).toBe(40_000);
    say({ position: 40_200 }); // the page's word
    expect(film.position()).toBe(40_200);
    tick(90_000);
    film.watch(true);
    expect(film.position()).toBe(100_000); // never past its end
    say({ buffering: true, position: 50_000 });
    tick(5_000);
    film.watch(true);
    expect(film.position()).toBe(50_000); // waiting, not moving
    say({ buffering: false, position: 50_000 });
    film.pause();
    tick(5_000);
    film.watch(true);
    expect(film.position()).toBe(50_000);
    expect(asked.filter((ask) => ask.do === 'watch')).toEqual([{ do: 'watch', on: false }, { do: 'watch', on: true }, { do: 'watch', on: true }, { do: 'watch', on: true }, { do: 'watch', on: true }]);
    dispose();
  });
});
