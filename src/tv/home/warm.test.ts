import { describe, expect, it, vi } from 'vitest';
import { warmHome } from './warm';

type List = (kind: string, id: string, options?: { genre?: string }) => Promise<never[]>;
const asked = (list: ReturnType<typeof vi.fn<List>>) => list.mock.calls.map(([kind, id, options]) => `${kind}/${id}${options?.genre ? `/${options.genre}` : ''}`);

describe('warmHome', () => {
  it("asks for the lists of Home's first screen and the next row, as Home would (from what is watched), and lets a failure go", async () => {
    const list = vi.fn<List>((_kind, _id, options) => (options?.genre ? Promise.reject(new Error('down')) : Promise.resolve([])));
    const watched = { card: { id: 'tt9', kind: 'movie', name: 'Heat', genres: ['Crime'] }, playKey: 'tt9', positionMs: 600_000, durationMs: 6_000_000, savedAt: 1 };
    const warmed = warmHome({ list }, { 'bingeit.history': JSON.stringify([watched]) });
    await new Promise((r) => setTimeout(r, 0));
    // Continue watching (its titles are at hand), the Top 10 films, and films for one who watches Crime.
    expect(asked(list)).toEqual(['movie/top', 'movie/top/Crime']);
    expect([...warmed.keys()]).toEqual(['top10-films']); // the one that came, by its row
  });

  it("asks for the first three rows' lists on a TV that has watched nothing yet, and gives each row's titles as the row makes them", async () => {
    const films = Array.from({ length: 12 }, (_, k) => ({ id: `tt${k}`, kind: 'movie' as const, name: `Film ${k}` }));
    const list = vi.fn<List>(() => Promise.resolve(films as never[]));
    const warmed = warmHome({ list }, {});
    expect(asked(list)).toEqual(['movie/top', 'movie/top/Drama', 'series/top']);
    await Promise.resolve();
    await Promise.resolve();
    expect([warmed.get('top10-films')?.length, warmed.get('trending-tv')?.length]).toEqual([10, 12]); // a Top 10's first ten
  });
});
