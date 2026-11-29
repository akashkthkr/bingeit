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
// The page's screens in a task of their own, after the one that read this script and took the remote over:
// in one, the page's thread was held long enough for a press made then to wait, seem lost, and act with the
// next (reported on the TV, 2026-11-28); between them, a waiting key is handled.
void startSurface(window, import.meta.env.BINGEIT_DEV === true, startup).then((surface) => setTimeout(() => boot(surface, startup), 0));
