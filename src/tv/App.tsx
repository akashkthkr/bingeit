/** @jsxImportSource @solidtv/solid */
// The app on the WebGL screens. During the migration (docs/tv-rendering.md) it grows screen by screen.
import { createCatalog } from '../shared/catalog/catalog';
import { rememberLists } from '../shared/catalog/remember';
import { createHistory } from '../ui/history/history';
import { createLibrary } from '../ui/library/library';
import { reportingCatalog, sourceErrorLogger } from '../ui/reporting';
import { jsonFetcher } from '../ui/service-client';
import { Home } from './home/Home';
import type { AppDeps } from './start';

export function TvApp(deps: AppDeps) {
  const catalog = rememberLists(reportingCatalog(createCatalog(jsonFetcher(deps.fetch), sourceErrorLogger(deps.engine.log)), deps.engine.log));
  const history = createHistory(deps.storage);
  const library = createLibrary(deps.storage);
  // The title page comes with phase 3; until then OK says which title it would open.
  return <Home catalog={catalog} history={history} library={library} image={deps.image} prepare={deps.prepare} onOpen={(card) => deps.engine.log(`open ${card.id}`)} />;
}
