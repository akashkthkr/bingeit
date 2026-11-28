// The worker's entry: it starts the app when the page hands over the canvas, and passes on the remote and
// which screen the page shows. Keys that come before the app is up wait for it.
import { batch, createSignal } from 'solid-js';
import type { AssetsMessage, FilmStatus, SheetAnswer, StackedScreen, SurfaceEvent, ToWorker } from '../shared/host-protocol';
import { TvApp } from './App';
import type { KeyHub } from './keys';
import { startApp, type Shown, type WorkerScope } from './start';

export function listen(scope: WorkerScope & { onmessage: ((event: MessageEvent<ToWorker>) => void) | null }): void {
  let keys: KeyHub | undefined;
  const waiting: Array<[number, boolean, number | undefined]> = [];
  const [shown, setShown] = createSignal<Shown>({ screen: null, keys: false });
  // The screens stacked over the tabs: each from when the page first shows it until it drops it.
  const [stacked, setStacked] = createSignal<StackedScreen[]>([]);
  // What the page has said of the film each player screen is drawn over: all of it, as last heard.
  const [films, setFilms] = createSignal<Record<string, Partial<FilmStatus>>>({});
  const [previewing, setPreviewing] = createSignal(false);
  const [stored, setStored] = createSignal<Record<string, string> | undefined>(undefined);
  // What the page last had to say over the worker's screens: a new one each time, also for the same words.
  const [said, setSaid] = createSignal<{ text: string } | undefined>(undefined);
  // One thing asked of the page at a time (the full trailer): the page answers it, or closes it.
  let answered: ((answer: SheetAnswer | undefined) => void) | undefined;
  const request = (event: SurfaceEvent) =>
    new Promise<SheetAnswer | undefined>((resolve) => {
      answered = resolve;
      scope.postMessage(event);
    });
  // The fonts and atlases, when the page sends them after the start (InitMessage.assetsFollow).
  let assetsCame!: (assets: AssetsMessage) => void;
  const assets = new Promise<AssetsMessage>((resolve) => (assetsCame = resolve));
  scope.onmessage = (event) => {
    const message = event.data;
    if (message.type === 'assets') assetsCame(message);
    else if (message.type === 'init') {
      void startApp(message, scope, TvApp, { shown, stacked, previewing, stored, said, request, film: (key) => films()[key] ?? {}, ...(message.assetsFollow ? { assets } : {}) }).then((hub) => {
        keys = hub;
        for (const [code, up, pressed] of waiting.splice(0)) hub.press(code, up, pressed);
      });
    } else if (message.type === 'show') {
      const screen = message.screen;
      batch(() => {
        if (message.storage) setStored(message.storage);
        if (screen && screen.kind !== 'tabs' && !stacked().some((s) => s.key === screen.key)) setStacked([...stacked(), screen]);
        setShown({ screen, keys: message.keys });
      });
    } else if (message.type === 'drop') {
      batch(() => {
        setStacked(stacked().filter((s) => s.key !== message.key));
        const { [message.key]: _gone, ...rest } = films();
        setFilms(rest);
      });
    } else if (message.type === 'film') setFilms({ ...films(), [message.key]: { ...films()[message.key], ...message.status } });
    else if (message.type === 'previewing') setPreviewing(message.on);
    else if (message.type === 'say') setSaid({ text: message.text });
    else if (message.type === 'answer') {
      answered?.(message.answer);
      answered = undefined;
    } else if (keys) keys.press(message.keyCode, message.up, message.pressed);
    else waiting.push([message.keyCode, message.up, message.pressed]);
  };
}

listen(self as unknown as Parameters<typeof listen>[0]);
