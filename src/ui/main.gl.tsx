// Entry point of the WebGL build: the page's screens over a canvas the worker draws the browse tabs on.
import { startSurface } from '../host/main';
import { createStartup } from '../shared/startup';
import { boot } from './boot';

// Development builds time starting, step by step (shared/startup.ts).
const startup = createStartup(() => performance.now(), 'page');
startup.mark('script');
void startSurface(window, import.meta.env.BINGEIT_DEV === true, startup).then((surface) => boot(surface, startup));
