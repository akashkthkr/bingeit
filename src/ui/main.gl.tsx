// Entry point of the WebGL build: the page's screens over a canvas the worker draws the browse tabs on.
import { startSurface } from '../host/main';
import { createStartup } from '../shared/startup';
import { boot } from './boot';

// Development builds time starting, step by step (shared/startup.ts).
const startup = createStartup(() => performance.now(), 'page', performance.timeOrigin);
// What came before this script: the page read, and each script it waited for (Samsung's webapis.js).
const loaded = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')] as PerformanceResourceTiming[];
for (const file of loaded) startup.mark(file.name.slice(file.name.lastIndexOf('/') + 1) || 'page', file.responseEnd);
// And when the launch screen the page holds was first painted; and whether Samsung's player API had loaded.
for (const paint of performance.getEntriesByType('paint')) startup.mark(paint.name, paint.startTime);
if ((window as { webapis?: { avplay?: unknown } }).webapis?.avplay) startup.mark('avplay');
const bootFrame = (window as { bootFrame?: number }).bootFrame;
if (bootFrame !== undefined) startup.mark('launch screen shown', bootFrame);
startup.mark('script');
void startSurface(window, import.meta.env.BINGEIT_DEV === true, startup).then((surface) => boot(surface, startup));
