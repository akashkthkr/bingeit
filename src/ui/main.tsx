// Entry point of the screens, which run in the TV's web engine.
import { render } from 'solid-js/web';
import { App } from './App';
import { browserDeps, connect, type TizenApi } from './service-client';
import './styles.css';

const tizen = (globalThis as { tizen?: TizenApi }).tizen;

render(() => <App connect={() => connect(browserDeps(tizen))} />, document.getElementById('root') as HTMLElement);
