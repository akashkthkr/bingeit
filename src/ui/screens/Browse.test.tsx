import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Row, TitleCard } from '../../shared/catalog/catalog';
import { Browse } from './Browse';

const card = (id: string, name: string, extra: Partial<TitleCard> = {}): TitleCard => ({ id, kind: 'movie', name, poster: `p/${id}`, background: `b/${id}`, year: '2010', rating: 8.1, ...extra });
const rows: Row[] = [
  { title: 'Popular movies', items: [card('m1', 'Inception'), card('m2', 'Arrival')] },
  { title: 'Popular series', items: [card('s1', 'The Office', { kind: 'series', year: '2005-2013' })] },
];
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
const UP = 38, DOWN = 40, RIGHT = 39, OK = 13;
const tick = () => new Promise((r) => setTimeout(r, 0));
afterEach(cleanup);

describe('Browse', () => {
  it('shows the rows, starts on the first title, and previews it', async () => {
    render(() => <Browse catalog={{ rows: () => Promise.resolve(rows) }} onOpen={vi.fn()} onSearch={vi.fn()} />);
    await tick();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Popular movies', 'Popular series']);
    expect(screen.getByTestId('hero-name').textContent).toBe('Inception');
    expect(screen.getByTestId('hero-meta').textContent).toBe('2010 · ★ 8.1 · Movie');
    expect((screen.getByTestId('hero') as HTMLElement).style.backgroundImage).toBe('url("b/m1")');
  });

  it('moves through the rows with the remote and opens the focused title', async () => {
    const onOpen = vi.fn();
    render(() => <Browse catalog={{ rows: () => Promise.resolve(rows) }} onOpen={onOpen} onSearch={vi.fn()} />);
    await tick();
    press(RIGHT);
    expect(screen.getByTestId('hero-name').textContent).toBe('Arrival');
    press(DOWN);
    expect(screen.getByTestId('hero-meta').textContent).toBe('2005-2013 · ★ 8.1 · Series');
    press(OK);
    expect(onOpen).toHaveBeenCalledWith(rows[1]!.items[0]);
    expect(screen.getAllByTestId('card').filter((c) => c.classList.contains('focused'))).toHaveLength(1);
  });

  it('puts extra rows such as Continue watching above the catalogue, and keeps them current', async () => {
    const [extra, setExtra] = (await import('solid-js')).createSignal<Row[]>([]);
    render(() => <Browse catalog={{ rows: () => Promise.resolve(rows) }} extraRows={extra} onOpen={vi.fn()} onSearch={vi.fn()} />);
    await tick();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    setExtra([{ title: 'Continue watching', items: [card('c1', 'Dune')] }]);
    expect(screen.getAllByRole('heading', { level: 2 })[0]!.textContent).toBe('Continue watching');
    expect(screen.getByTestId('hero-name').textContent).toBe('Dune');
  });

  it('goes to Search from the tile above the rows', async () => {
    const onSearch = vi.fn();
    render(() => <Browse catalog={{ rows: () => Promise.resolve(rows) }} onOpen={vi.fn()} onSearch={onSearch} />);
    await tick();
    press(UP);
    expect(screen.getByRole('button', { name: 'Search' }).classList.contains('focused')).toBe(true);
    press(OK);
    expect(onSearch).toHaveBeenCalled();
  });

  it('says when nothing could be loaded, and OK tries again', async () => {
    const load = vi.fn((): Promise<Row[]> => Promise.reject(new Error("offline")));
    render(() => <Browse catalog={{ rows: load }} onOpen={vi.fn()} onSearch={vi.fn()} />);
    await tick();
    expect(screen.getByRole('alert').textContent).toContain('Could not load titles');
    load.mockImplementationOnce(() => Promise.resolve(rows));
    press(DOWN); // only OK retries
    expect(load).toHaveBeenCalledTimes(1);
    press(OK);
    await tick();
    expect(screen.getByTestId('hero-name').textContent).toBe('Inception');
  });

  it('shows placeholders while loading, and titles without art or rating', async () => {
    let resolve!: (r: Row[]) => void;
    render(() => <Browse catalog={{ rows: () => new Promise((r) => (resolve = r)) }} onOpen={vi.fn()} onSearch={vi.fn()} />);
    expect(screen.getByTestId('loading')).toBeTruthy();
    press(OK); // nothing to open yet
    resolve([{ title: 'Anime', items: [{ id: 'k1', kind: 'anime', name: 'Bare' }] }]);
    await tick();
    expect(screen.getByTestId('hero-meta').textContent).toBe('Anime');
    expect(screen.getByTestId('card').textContent).toBe('Bare');
  });
});
