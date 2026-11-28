// The worker's entry: it starts the app when the page hands over the canvas, and passes on the remote and
// which tab the page shows. Keys that come before the app is up wait for it.
import { batch, createSignal } from 'solid-js';
import type { SheetAnswer, SheetAsk, ToWorker } from '../shared/host-protocol';
import { TvApp } from './App';
import type { KeyHub } from './keys';
import { startApp, type Shown, type WorkerScope } from './start';

export function listen(scope: WorkerScope & { onmessage: ((event: MessageEvent<ToWorker>) => void) | null }): void {
  let keys: KeyHub | undefined;
  const waiting: Array<[number, boolean]> = [];
  const [shown, setShown] = createSignal<Shown>({ tab: null, keys: false });
  const [stored, setStored] = createSignal<Record<string, string> | undefined>(undefined);
  // One sheet at a time: the page answers it, or closes it.
  let answered: ((answer: SheetAnswer | undefined) => void) | undefined;
  const ask = (sheet: SheetAsk) =>
    new Promise<SheetAnswer | undefined>((resolve) => {
      answered = resolve;
      scope.postMessage({ type: 'sheet', sheet });
    });
  scope.onmessage = (event) => {
    const message = event.data;
    if (message.type === 'init') {
      void startApp(message, scope, TvApp, { shown, stored, ask }).then((hub) => {
        keys = hub;
        for (const [code, up] of waiting.splice(0)) hub.press(code, up);
      });
    } else if (message.type === 'show') {
      batch(() => {
        if (message.storage) setStored(message.storage);
        setShown({ tab: message.tab, keys: message.keys });
      });
    } else if (message.type === 'answer') {
      answered?.(message.answer);
      answered = undefined;
    } else if (keys) keys.press(message.keyCode, message.up);
    else waiting.push([message.keyCode, message.up]);
  };
}

listen(self as unknown as Parameters<typeof listen>[0]);
