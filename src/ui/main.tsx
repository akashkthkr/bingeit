// Entry point of the screens, which run in the TV's web engine.
import { render } from 'solid-js/web';
import { createCatalog } from '../shared/catalog/catalog';
import { App } from './App';
import { choosePlayer, type AvPlayApi } from './player/video-player';
import { registerMediaKeys, type TizenInput } from './remote/keys';
import { browserDeps, connect, engineClient, jsonFetcher, type TizenApi } from './service-client';
import './styles.css';

const tv = globalThis as { tizen?: TizenApi & TizenInput; webapis?: { avplay?: AvPlayApi } };
const deps = browserDeps(tv.tizen);
registerMediaKeys(tv.tizen);

const engine = engineClient(deps);
const catalog = createCatalog(jsonFetcher(deps.fetch));
const createPlayer = choosePlayer.bind(null, tv.webapis, document);
const start = () => connect(deps);

render(() => <App connect={start} engine={engine} catalog={catalog} createPlayer={createPlayer} />, document.getElementById('root') as HTMLElement);
