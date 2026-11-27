/** @jsxImportSource @solidtv/solid */
// The app on the WebGL screens. During the migration (docs/tv-rendering.md) it grows screen by screen.
import { createCatalog } from '../shared/catalog/catalog';
import { jsonFetcher } from '../ui/service-client';
import { Home } from './home/Home';
import type { AppDeps } from './start';

export function TvApp(deps: AppDeps) {
  const catalog = createCatalog(jsonFetcher(deps.fetch));
  return <Home catalog={catalog} />;
}
