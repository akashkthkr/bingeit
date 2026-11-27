import { For, Match, Switch, createResource, createSignal, onCleanup, type JSX } from 'solid-js';
import type { Catalog, TitleCard } from '../shared/catalog/catalog';
import type { Health } from '../shared/protocol';
import { subtitleMenu } from '../shared/subtitles/load';
import { PlayerScreen } from './player/PlayerScreen';
import type { VideoPlayer } from './player/video-player';
import { KeysActive, useKeys } from './remote/use-keys';
import { Browse } from './screens/Browse';
import { Detail, type PlayRequest } from './screens/Detail';
import { Search } from './screens/Search';
import { Starting } from './screens/Starting';
import type { History } from './history/history';
import type { EngineClient } from './service-client';

/** Until the engine measures the real connection: the TV downloaded at up to ~200 Mbps. */
export const DEFAULT_BANDWIDTH_BPS = 40e6;

type Entry =
  | { kind: 'browse' }
  | { kind: 'search' }
  | { kind: 'detail'; card: TitleCard }
  | { kind: 'starting'; request: PlayRequest }
  | { kind: 'playing'; request: PlayRequest; url: string }
  | { kind: 'problem'; message: string };

export interface AppProps {
  connect(): Promise<Health>;
  engine: EngineClient;
  catalog: Catalog;
  createPlayer(): VideoPlayer;
  /** Downloads a subtitle file. */
  fetchText(url: string): Promise<string>;
  history: History;
  bandwidthBps?: number;
}

export function App(props: AppProps) {
  const [health] = createResource(() => props.connect());
  // Screens stack up; the ones below stay mounted so Back returns to where you were.
  const [stack, setStack] = createSignal<Entry[]>([{ kind: 'browse' }]);
  const push = (entry: Entry) => setStack((s) => [...s, entry]);
  const pop = () => setStack((s) => s.slice(0, -1));
  const replaceTop = (entry: Entry) => setStack((s) => [...s.slice(0, -1), entry]);
  const [watching, setWatching] = createSignal(props.history.continueWatching());
  const continueRow = () => (watching().length > 0 ? [{ title: 'Continue watching', items: watching().map((e) => e.card) }] : []);

  function remember(request: PlayRequest, positionMs: number, durationMs: number): void {
    const source = request.directUrl
      ? undefined
      : { magnet: request.magnet, fileIndex: request.fileIndex, release: request.release, height: request.height, label: request.label };
    props.history.save({ card: request.card, playKey: request.playKey, positionMs, durationMs, episodeTitle: request.episodeTitle, source });
    setWatching(props.history.continueWatching());
  }

  /** Resuming: the torrent played last time races first, and wins if it is healthy. */
  function withLastSource(request: PlayRequest): PlayRequest {
    const last = props.history.lastSource(request.playKey);
    if (!last || !request.candidates) return request;
    const hash = (magnet: string) => /btih:([0-9a-f]+)/i.exec(magnet)?.[1]?.toLowerCase();
    const others = request.candidates.filter((c) => hash(c.magnet) !== hash(last.magnet));
    const preferred = { magnet: last.magnet, bitrateBps: 0, height: last.height ?? 0, label: `Last played${last.label ? ` · ${last.label}` : ''}`, preferred: true, ...(last.fileIndex === undefined ? {} : { fileIndex: last.fileIndex }) };
    return { ...request, candidates: [preferred, ...others] };
  }

  function play(asked: PlayRequest): void {
    const request = withLastSource(asked);
    // A free copy streams straight from its site: no engine, no waiting for peers.
    if (request.directUrl) {
      push({ kind: 'playing', request, url: request.directUrl });
      return;
    }
    push({ kind: 'starting', request });
    const started = request.candidates ? props.engine.race(request.candidates) : props.engine.play(request.magnet, request.fileIndex);
    started.catch((error: Error) => replaceTop({ kind: 'problem', message: error.message }));
  }

  /** The TV stopped the engine mid-film: start it again and resume where it broke. */
  function recover(request: PlayRequest): void {
    document.body.classList.remove('playing');
    replaceTop({ kind: 'starting', request });
    props
      .connect()
      .then(() => props.engine.play(request.magnet, request.fileIndex))
      .catch((error: Error) => replaceTop({ kind: 'problem', message: error.message }));
  }

  /** What actually plays: after a race, the winning torrent, whose release picks the subtitles and is remembered. */
  function winner(request: PlayRequest, id: string, release: string | undefined, fileIndex: number): PlayRequest {
    const won = request.candidates?.find((c) => c.magnet.toLowerCase().includes(id));
    return {
      ...request,
      magnet: won?.magnet ?? request.magnet,
      release: release ?? request.release,
      fileIndex,
      ...(won ? { height: won.height, label: won.label } : {}),
    };
  }

  function stopPlaying(): void {
    document.body.classList.remove('playing');
    pop();
    void props.engine.stop(); // harmless for a free copy: nothing is downloading
  }
  onCleanup(() => document.body.classList.remove('playing'));

  function screen(entry: Entry): JSX.Element {
    switch (entry.kind) {
      case 'browse':
        return <Browse catalog={props.catalog} extraRows={continueRow} onOpen={(card) => push({ kind: 'detail', card })} onSearch={() => push({ kind: 'search' })} />;
      case 'search':
        return <Search catalog={props.catalog} onOpen={(card) => push({ kind: 'detail', card })} onBack={pop} />;
      case 'detail':
        return <Detail catalog={props.catalog} card={entry.card} bandwidthBps={props.bandwidthBps ?? DEFAULT_BANDWIDTH_BPS} onPlay={play} onBack={pop} />;
      case 'starting':
        return (
          <Starting
            engine={props.engine}
            title={entry.request.card.name}
            subtitle={entry.request.episodeTitle}
            backdrop={entry.request.card.background}
            onReady={(id, release, fileIndex) => replaceTop({ kind: 'playing', request: winner(entry.request, id, release, fileIndex), url: props.engine.streamUrl(id) })}
            onCancel={stopPlaying}
          />
        );
      case 'playing':
        // The video plane sits behind the page: let it show through.
        document.body.classList.add('playing');
        return (
          <PlayerScreen
            player={props.createPlayer()}
            url={entry.url}
            title={entry.request.title}
            onClose={stopPlaying}
            report={props.engine.log}
            subtitles={subtitleMenu(props.catalog, entry.request.subtitles, entry.request.release, props.fetchText)}
            startAt={props.history.resumeAt(entry.request.playKey)}
            onProgress={(position, duration) => remember(entry.request, position, duration)}
            status={props.engine.status}
            onSeekHint={props.engine.seekHint}
            {...(entry.request.directUrl ? {} : { onLost: () => recover(entry.request) })}
            subtitle={entry.request.episodeTitle}
            backdrop={entry.request.card.background}
          />
        );
      case 'problem':
        return <ProblemScreen message={entry.message} onBack={pop} />;
    }
  }

  return (
    <Switch>
      <Match when={health.error as Error | undefined}>
        {(error) => (
          <main class="app">
            <h1>BingeIt</h1>
            <p role="alert">{error().message}</p>
          </main>
        )}
      </Match>
      <Match when={health.loading}>
        <main class="app">
          <h1>BingeIt</h1>
          <p role="status">Starting the engine…</p>
        </main>
      </Match>
      <Match when={true}>
        <For each={stack()}>
          {(entry, i) => {
            const top = () => i() === stack().length - 1;
            return (
              <KeysActive.Provider value={top}>
                <div class="layer" classList={{ hidden: !top() }}>
                  {screen(entry)}
                </div>
              </KeysActive.Provider>
            );
          }}
        </For>
      </Match>
    </Switch>
  );
}


function ProblemScreen(props: { message: string; onBack(): void }) {
  useKeys((action) => {
    if (action === 'back' || action === 'select') props.onBack();
  });
  return (
    <main class="app">
      <h1>Something went wrong</h1>
      <p role="alert">{props.message}</p>
      <p class="hint">Press OK or Back to return.</p>
    </main>
  );
}
