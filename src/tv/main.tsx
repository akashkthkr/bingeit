// The worker's entry: it starts the app when the page hands over the canvas, and passes the remote on.
// Keys that come before the app is up wait for it.
import type { ToWorker } from '../shared/host-protocol';
import { TvApp } from './App';
import type { KeyHub } from './keys';
import { startApp, type WorkerScope } from './start';

export function listen(scope: WorkerScope & { onmessage: ((event: MessageEvent<ToWorker>) => void) | null }): void {
  let keys: KeyHub | undefined;
  const waiting: Array<[number, boolean]> = [];
  scope.onmessage = (event) => {
    const message = event.data;
    if (message.type === 'init') {
      void startApp(message, scope, TvApp).then((hub) => {
        keys = hub;
        for (const [code, up] of waiting.splice(0)) hub.press(code, up);
      });
    } else if (keys) keys.press(message.keyCode, message.up);
    else waiting.push([message.keyCode, message.up]);
  };
}

listen(self as unknown as Parameters<typeof listen>[0]);
