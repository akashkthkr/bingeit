// Entry point of the WebGL build: the page's screens over a canvas the worker draws the browse tabs on.
import { startSurface } from '../host/main';
import { boot } from './boot';

void startSurface(window, import.meta.env.BINGEIT_DEV === true).then(boot);
