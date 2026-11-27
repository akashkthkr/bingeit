import type { Catalog } from '../shared/catalog/catalog';

/** The catalogue, telling the engine's log how each call went (the TV has no developer tools). */
export function reportingCatalog(catalog: Catalog, log: (message: string) => void): Catalog {
  const wrap =
    <A extends unknown[], R>(name: string, call: (...args: A) => Promise<R>, describe: (result: R) => string) =>
    async (...args: A): Promise<R> => {
      try {
        const result = await call(...args);
        log(`catalog ${name}: ${describe(result)}`);
        return result;
      } catch (error) {
        log(`catalog ${name} failed: ${(error as Error).message}`);
        throw error;
      }
    };
  const count = (list: unknown[]) => `${list.length}`;
  return {
    rows: wrap('rows', catalog.rows, (rows) => rows.map((r) => `${r.title} ${r.items.length}`).join(', ')),
    search: wrap('search', catalog.search, count),
    list: wrap('list', catalog.list, count),
    person: wrap('person', catalog.person, count),
    detail: wrap('detail', catalog.detail, (d) => `${d.name}, ${d.episodes.length} episodes`),
    streams: wrap('streams', catalog.streams, count),
    subtitles: wrap('subtitles', catalog.subtitles, count),
    free: wrap('free', catalog.free, count),
  };
}

/** For createCatalog: one search source failing is logged, the rest still answer. */
export const sourceErrorLogger = (log: (message: string) => void) => (source: string, error: Error) => log(`catalog ${source} failed: ${error.message}`);
